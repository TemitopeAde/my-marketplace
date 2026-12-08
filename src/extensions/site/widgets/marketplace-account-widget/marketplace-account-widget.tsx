import { location } from '@wix/site-location';
import ui from '../../../../lib/marketplace-ui.module.css';
import {
  PAGES, type ListingSummary, api, browserAlertsEnabled, browserAlertsSupported, enableBrowserAlerts, errorMessage, escapeHtml, formatPrice, go, listingImage, listingUrl, promptSignIn,
  queryParam, sellerUrl, timeAgo, watchUnread, ApiClientError,
} from '../../../../lib/site-client';
import { bindTiles, listingTile, statusPill } from '../../../../lib/listing-tile';

type Tab = 'inbox' | 'selling' | 'saved' | 'notifications';
type ConversationRow = {
  _id: string; listingId: string; listingTitle?: string; listingImage?: string; role: 'BUYER' | 'SELLER';
  otherName?: string; sellerId: string; lastMessage?: string; lastMessageAt?: string; lastSenderId?: string; unread: number;
};
type MessageRow = { _id: string; senderId: string; message: string; createdAt: string; readAt?: string | null };
type MyListing = ListingSummary & { views?: number; favoriteCount?: number; messageCount?: number; rejectionReason?: string; _createdDate?: string };

const TABS: [Tab, string][] = [['inbox', '💬 Inbox'], ['selling', '🏷️ Selling'], ['saved', '♥ Saved'], ['notifications', '🔔 Updates']];
const REPLIES = ['Yes, it is still available.', 'Sorry, it has been sold.', 'When would you like to pick it up?', 'Thanks for your interest!'];
const MESSAGE_POLL_MS = 5000, INBOX_POLL_MS = 20000;

/** A member's marketplace hub: conversations with buyers and sellers, their listings, and saved items. */
class MarketplaceAccountWidget extends HTMLElement {
  private tab: Tab = 'inbox';
  private activeConversation = '';
  private memberId = '';
  private conversations: ConversationRow[] = [];
  private lastMessageId = '';
  private inboxTimer = 0;
  private messageTimer = 0;
  private stopWatching: (() => void) | null = null;

  connectedCallback() {
    void this.start();
    void location.onChange(() => { if (this.isConnected) void this.start(); });
  }

  disconnectedCallback() { this.stopPolling(); this.stopWatching?.(); }

  private $(selector: string) { return this.querySelector<HTMLElement>(selector); }
  private stopPolling() { window.clearInterval(this.inboxTimer); window.clearInterval(this.messageTimer); this.inboxTimer = this.messageTimer = 0; }

  private setStatus(message: string, tone: 'error' | 'success' | '' = '') {
    const status = this.$('[data-status]');
    if (status) { status.textContent = message; status.dataset.tone = tone; }
  }

  async start() {
    this.stopPolling();
    const tab = await queryParam('tab');
    this.tab = TABS.some(([id]) => id === tab) ? tab as Tab : 'inbox';
    this.activeConversation = await queryParam('c');
    this.innerHTML = `<section class="${ui.root}">
      <div class="${ui.spread}"><h1 class="${ui.title}">Your Marketplace</h1>
        <div class="${ui.row}"><button type="button" class="${ui.btn}" data-browse>Browse</button><button type="button" class="${ui.btn} ${ui.primary}" data-sell>+ Create new listing</button></div></div>
      <div class="${ui.tabs}" role="tablist">${TABS.map(([id, label]) => `<button type="button" role="tab" class="${ui.tab}" data-tab="${id}" aria-selected="${id === this.tab}">${label}<span data-tab-count="${id}"></span></button>`).join('')}</div>
      <p class="${ui.status}" data-status role="status" aria-live="polite"></p>
      <div data-panel><div class="${ui.state}">Loading…</div></div>
    </section>`;
    this.$('[data-browse]')?.addEventListener('click', () => go(PAGES.browse));
    this.$('[data-sell]')?.addEventListener('click', () => go(PAGES.sell));
    this.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((button) => button.addEventListener('click', () => {
      this.tab = button.dataset.tab as Tab; this.activeConversation = '';
      this.querySelectorAll('[data-tab]').forEach((other) => other.setAttribute('aria-selected', String(other === button)));
      void this.showTab();
    }));
    this.stopWatching?.();
    this.stopWatching = watchUnread((unread) => {
      const count = this.$('[data-tab-count="inbox"]');
      if (count) count.textContent = unread ? ` (${unread})` : '';
    });
    await this.showTab();
  }

  private async showTab() {
    this.stopPolling();
    this.setStatus('');
    try {
      if (this.tab === 'inbox') await this.showInbox();
      else if (this.tab === 'selling') await this.showSelling();
      else if (this.tab === 'notifications') await this.showNotifications();
      else await this.showSaved();
    } catch (error) {
      const panel = this.$('[data-panel]');
      if (!panel) return;
      if (error instanceof ApiClientError && error.needsSignIn) {
        panel.innerHTML = `<div class="${ui.card} ${ui.state}"><p>Sign in to see your messages, listings and saved items.</p><p style="margin-top:12px"><button type="button" class="${ui.btn} ${ui.primary}" data-signin>Sign in</button></p></div>`;
        this.$('[data-signin]')?.addEventListener('click', async () => { if (await promptSignIn()) void this.showTab(); });
      } else panel.innerHTML = `<div class="${ui.card} ${ui.state}" role="alert">${escapeHtml(errorMessage(error))}</div>`;
    }
  }

  // ───────────────────────────── Inbox ─────────────────────────────

  private async loadConversations() {
    const data = await api<{ conversations: ConversationRow[]; unreadTotal: number; memberId: string }>('/api/conversations');
    this.conversations = data.conversations; this.memberId = data.memberId;
    const count = this.$('[data-tab-count="inbox"]');
    if (count) count.textContent = data.unreadTotal ? ` (${data.unreadTotal})` : '';
  }

  private async showInbox() {
    await this.loadConversations();
    const panel = this.$('[data-panel]');
    if (!panel) return;
    if (!this.conversations.length) {
      panel.innerHTML = `<div class="${ui.card} ${ui.state}">No messages yet. When you message a seller, or a buyer messages you, the conversation shows up here.</div>`;
      return;
    }
    if (this.activeConversation && !this.conversations.some((item) => item._id === this.activeConversation)) this.activeConversation = '';
    panel.innerHTML = this.alertsPrompt() + `<div class="${ui.card} ${ui.inbox}" data-inbox data-open="${Boolean(this.activeConversation)}">
      <div class="${ui.threadList}" data-thread-list></div>
      <div class="${ui.thread}" data-thread><div class="${ui.state}">Select a conversation.</div></div>
    </div>`;
    this.$('[data-enable-alerts]')?.addEventListener('click', async () => {
      const enabled = await enableBrowserAlerts();
      this.$('[data-alerts-prompt]')?.remove();
      this.setStatus(enabled ? 'Alerts are on. You’ll be notified of new messages while the site is open.' : 'Alerts are blocked. You can allow notifications in your browser settings.', enabled ? 'success' : 'error');
    });
    this.renderConversationList();
    if (this.activeConversation) await this.openConversation(this.activeConversation);
    this.inboxTimer = window.setInterval(() => void this.refreshConversationList(), INBOX_POLL_MS);
  }

  private alertsPrompt(): string {
    if (!browserAlertsSupported() || browserAlertsEnabled() || Notification.permission === 'denied') return '';
    return `<div class="${ui.card} ${ui.pad} ${ui.spread}" data-alerts-prompt style="margin-bottom:12px"><span>🔔 Get notified when someone messages you.</span><button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-enable-alerts>Turn on alerts</button></div>`;
  }

  private renderConversationList() {
    const list = this.$('[data-thread-list]');
    if (!list) return;
    list.innerHTML = this.conversations.map((item) => {
      const mine = item.lastSenderId === this.memberId;
      const preview = item.lastMessage ? `${mine ? 'You: ' : ''}${item.lastMessage}` : 'No messages yet';
      return `<button type="button" class="${ui.threadItem} ${item.unread ? ui.unread : ''}" data-conversation="${escapeHtml(item._id)}" aria-current="${item._id === this.activeConversation}">
        <img class="${ui.threadThumb}" src="${escapeHtml(item.listingImage ?? '')}" alt=""/>
        <span class="${ui.threadText}">
          <strong>${escapeHtml(item.otherName ?? 'Member')} · ${escapeHtml(item.listingTitle ?? 'Listing')}</strong>
          <span class="${ui.threadPreview}">${escapeHtml(preview)}</span>
          <span class="${ui.muted}">${item.role === 'SELLER' ? 'Selling' : 'Buying'} · ${escapeHtml(timeAgo(item.lastMessageAt))}</span>
        </span>
        ${item.unread ? `<span class="${ui.dot}" aria-label="${item.unread} unread"></span>` : ''}
      </button>`;
    }).join('');
    list.querySelectorAll<HTMLButtonElement>('[data-conversation]').forEach((button) => button.addEventListener('click', () => void this.openConversation(button.dataset.conversation ?? '')));
  }

  private async refreshConversationList() {
    try { await this.loadConversations(); this.renderConversationList(); } catch { /* next poll will retry */ }
  }

  private async openConversation(conversationId: string) {
    this.activeConversation = conversationId;
    this.lastMessageId = '';
    window.clearInterval(this.messageTimer);
    const conversation = this.conversations.find((item) => item._id === conversationId);
    const thread = this.$('[data-thread]'), inbox = this.$('[data-inbox]');
    if (!conversation || !thread) return;
    inbox?.setAttribute('data-open', 'true');
    this.querySelectorAll('[data-conversation]').forEach((item) => item.setAttribute('aria-current', String((item as HTMLElement).dataset.conversation === conversationId)));

    const isBuyer = conversation.role === 'BUYER';
    thread.innerHTML = `
      <div class="${ui.threadHeader}">
        <button type="button" class="${ui.btn} ${ui.small}" data-back-list aria-label="Back to conversations">←</button>
        <img class="${ui.threadThumb}" src="${escapeHtml(conversation.listingImage ?? '')}" alt=""/>
        <div class="${ui.threadText}"><strong>${escapeHtml(conversation.listingTitle ?? 'Listing')}</strong><span class="${ui.muted}">${isBuyer ? 'Seller' : 'Buyer'}: ${escapeHtml(conversation.otherName ?? 'Member')}</span></div>
        <a class="${ui.btn} ${ui.small}" href="${escapeHtml(listingUrl(conversation.listingId))}" data-nav>View listing</a>
        ${isBuyer ? `<a class="${ui.btn} ${ui.small}" href="${escapeHtml(sellerUrl(conversation.sellerId))}" data-nav>Rate seller</a>` : ''}
      </div>
      <div class="${ui.messages}" data-messages aria-live="polite"><div class="${ui.state}">Loading messages…</div></div>
      ${isBuyer ? '' : `<div class="${ui.quickReplies}">${REPLIES.map((text) => `<button type="button" class="${ui.chip}" data-reply="${escapeHtml(text)}">${escapeHtml(text)}</button>`).join('')}</div>`}
      <form class="${ui.composer}" data-composer>
        <input class="${ui.input}" name="message" maxlength="2000" autocomplete="off" placeholder="Type a message…" aria-label="Message"/>
        <button type="submit" class="${ui.btn} ${ui.primary}">Send</button>
      </form>`;

    thread.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); go(link.getAttribute('href') ?? PAGES.browse); }));
    this.$('[data-back-list]')?.addEventListener('click', () => { inbox?.setAttribute('data-open', 'false'); this.activeConversation = ''; window.clearInterval(this.messageTimer); });
    const form = this.$('[data-composer]') as HTMLFormElement, input = form.elements.namedItem('message') as HTMLInputElement;
    thread.querySelectorAll<HTMLButtonElement>('[data-reply]').forEach((chip) => chip.addEventListener('click', () => { input.value = chip.dataset.reply ?? ''; input.focus(); }));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      const button = form.querySelector('button') as HTMLButtonElement;
      button.disabled = true;
      try {
        await api('/api/messages', { method: 'POST', body: { conversationId, message: text } });
        input.value = '';
        await this.loadMessages(conversationId);
      } catch (error) { this.setStatus(errorMessage(error, 'Unable to send your message.'), 'error'); }
      finally { button.disabled = false; input.focus(); }
    });

    await this.loadMessages(conversationId);
    conversation.unread = 0;
    this.renderConversationList();
    this.messageTimer = window.setInterval(() => void this.loadMessages(conversationId), MESSAGE_POLL_MS);
  }

  private async loadMessages(conversationId: string) {
    if (conversationId !== this.activeConversation) return;
    try {
      const data = await api<{ messages: MessageRow[] }>(`/api/messages?conversationId=${encodeURIComponent(conversationId)}`);
      const box = this.$('[data-messages]');
      const latest = data.messages.at(-1);
      if (!box || conversationId !== this.activeConversation) return;
      const latestKey = `${latest?._id ?? ''}:${latest?.readAt ?? ''}`;
      if (latestKey === this.lastMessageId && box.dataset.loaded) return;
      this.lastMessageId = latestKey; box.dataset.loaded = 'true';
      if (!data.messages.length) { box.innerHTML = `<div class="${ui.state}">Say hello 👋</div>`; return; }
      const lastMine = [...data.messages].reverse().find((message) => message.senderId === this.memberId);
      box.innerHTML = data.messages.map((message) => `<div class="${ui.bubble} ${message.senderId === this.memberId ? ui.mine : ''}" title="${escapeHtml(new Date(message.createdAt).toLocaleString())}">${escapeHtml(message.message)}</div>`).join('')
        + (lastMine && lastMine === latest ? `<span class="${ui.bubbleMeta}">${lastMine.readAt ? 'Seen' : 'Sent'} · ${escapeHtml(timeAgo(lastMine.createdAt))}</span>` : '');
      box.scrollTop = box.scrollHeight;
    } catch { /* keep the current messages; the next poll will retry */ }
  }

  // ──────────────────────────── Selling ────────────────────────────

  private async showSelling() {
    const data = await api<{ listings: MyListing[] }>('/api/listings?mine=1&limit=50');
    const panel = this.$('[data-panel]');
    if (!panel) return;
    const listings = data.listings;
    const sum = (key: 'views' | 'favoriteCount' | 'messageCount') => listings.reduce((total, item) => total + (item[key] ?? 0), 0);
    const active = listings.filter((item) => item.status === 'ACTIVE').length, sold = listings.filter((item) => item.status === 'SOLD').length;
    panel.innerHTML = `
      <div class="${ui.statsRow}">
        ${[['Active', active], ['Sold', sold], ['Listing views', sum('views')], ['Saves', sum('favoriteCount')], ['Chats', sum('messageCount')]].map(([label, value]) => `<div class="${ui.card} ${ui.stat}"><span class="${ui.muted}">${label}</span><strong>${value}</strong></div>`).join('')}
      </div>
      ${listings.length ? `<div class="${ui.card}">${listings.map((item) => this.manageRow(item)).join('')}</div>` : `<div class="${ui.card} ${ui.state}">You haven't listed anything yet. <p style="margin-top:12px"><button type="button" class="${ui.btn} ${ui.primary}" data-first-listing>Create your first listing</button></p></div>`}`;
    this.$('[data-first-listing]')?.addEventListener('click', () => go(PAGES.sell));
    panel.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); go(link.getAttribute('href') ?? PAGES.browse); }));
    panel.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((button) => button.addEventListener('click', () => void this.listingAction(button)));
  }

  private manageRow(item: MyListing): string {
    const id = escapeHtml(item._id), live = item.status === 'ACTIVE';
    const actions = [
      live && !item.salePending ? `<button type="button" class="${ui.btn} ${ui.small}" data-action="MARK_SALE_PENDING" data-id="${id}">Mark pending</button>` : '',
      live ? `<button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-action="MARK_SOLD" data-id="${id}">Mark sold</button>` : '',
      item.status === 'SOLD' || item.status === 'ARCHIVED' || item.salePending ? `<button type="button" class="${ui.btn} ${ui.small}" data-action="MARK_AVAILABLE" data-id="${id}">${item.status === 'ARCHIVED' ? 'Relist' : 'Mark available'}</button>` : '',
      `<a class="${ui.btn} ${ui.small}" href="${PAGES.sell}?edit=${encodeURIComponent(item._id)}" data-nav>Edit</a>`,
      item.status !== 'ARCHIVED' && item.status !== 'PENDING' ? `<button type="button" class="${ui.btn} ${ui.small}" data-action="ARCHIVE" data-id="${id}">Hide</button>` : '',
      `<button type="button" class="${ui.btn} ${ui.small} ${ui.danger}" data-action="DELETE" data-id="${id}">Delete</button>`,
    ].join('');
    const note = item.status === 'REJECTED' && item.rejectionReason ? `<span class="${ui.muted}">Reason: ${escapeHtml(item.rejectionReason)}</span><br/>` : '';
    return `<div class="${ui.manageRow}">
      <img src="${escapeHtml(listingImage(item))}" alt=""/>
      <div>
        <a href="${escapeHtml(listingUrl(item._id))}" data-nav style="color:inherit;font-weight:700;text-decoration:none">${escapeHtml(item.title ?? 'Untitled')}</a>
        <div>${escapeHtml(formatPrice(item.price, item.currency))} ${statusPill(item) || `<span class="${ui.pill} ${ui.pillActive}">Active</span>`}</div>
        ${note}<span class="${ui.muted}">Listed ${escapeHtml(timeAgo(item._createdDate))} · 👁 ${item.views ?? 0} · ♥ ${item.favoriteCount ?? 0} · 💬 ${item.messageCount ?? 0}</span>
      </div>
      <div class="${ui.manageActions}">${actions}</div>
    </div>`;
  }

  private async listingAction(button: HTMLButtonElement) {
    const id = button.dataset.id ?? '', action = button.dataset.action ?? '';
    if (action === 'DELETE' && !window.confirm('Delete this listing permanently? Buyers will no longer be able to see it.')) return;
    button.disabled = true;
    try {
      if (action === 'DELETE') await api(`/api/listings/${encodeURIComponent(id)}`, { method: 'DELETE' });
      else await api(`/api/listings/${encodeURIComponent(id)}`, { method: 'PATCH', body: { action } });
      await this.showSelling();
      this.setStatus(action === 'DELETE' ? 'Listing deleted.' : 'Listing updated.', 'success');
    } catch (error) { this.setStatus(errorMessage(error, 'Unable to update the listing.'), 'error'); button.disabled = false; }
  }

  // ───────────────────────────── Saved ─────────────────────────────

  private async showSaved() {
    const data = await api<{ listings: ListingSummary[] }>('/api/favorites?expand=1');
    const panel = this.$('[data-panel]');
    if (!panel) return;
    if (!data.listings.length) { panel.innerHTML = `<div class="${ui.card} ${ui.state}">Nothing saved yet. Tap ♡ on any listing to keep it here.</div>`; return; }
    const saved = new Set(data.listings.map((item) => item._id));
    panel.innerHTML = `<div class="${ui.grid}" data-saved-grid>${data.listings.map((item) => listingTile(item, { saved: true })).join('')}</div>`;
    const grid = this.$('[data-saved-grid]') as HTMLElement;
    bindTiles(grid, saved, (message) => this.setStatus(message, 'error'), (id) => {
      grid.querySelector(`[data-heart="${CSS.escape(id)}"]`)?.closest(`.${ui.tile}`)?.remove();
      if (!grid.children.length) void this.showSaved();
    });
  }

  private async showNotifications() {
    const data = await api<{ notifications: Array<{ _id: string; title?: string; message?: string; createdAt?: string; read?: boolean }>; unread: number }>('/api/notifications');
    const panel = this.$('[data-panel]');
    const count = this.$('[data-tab-count="notifications"]');
    if (count) count.textContent = data.unread ? ` (${data.unread})` : '';
    if (!panel) return;
    if (!data.notifications.length) { panel.innerHTML = `<div class="${ui.card} ${ui.state}">No updates yet. Listing decisions will appear here.</div>`; return; }
    panel.innerHTML = `<div class="${ui.card}">${data.notifications.map((item) => `<article class="${ui.manageRow}" style="opacity:${item.read ? '.72' : '1'}"><div><strong>${escapeHtml(item.title ?? 'Marketplace update')}</strong><p>${escapeHtml(item.message ?? '')}</p><span class="${ui.muted}">${escapeHtml(timeAgo(item.createdAt))}</span></div></article>`).join('')}</div>`;
    if (data.unread) {
      try { await api('/api/notifications', { method: 'PATCH' }); if (count) count.textContent = ''; } catch { /* keep the updates visible; they can be marked read next time */ }
    }
  }
}

export default MarketplaceAccountWidget;
