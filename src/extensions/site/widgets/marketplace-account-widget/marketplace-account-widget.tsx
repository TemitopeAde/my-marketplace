import { location } from '@wix/site-location';
import { subscriber } from '@wix/realtime';
import ui from '../../../../lib/marketplace-ui.module.css';
import { confirmDialog } from '../../../../lib/confirm-dialog';
import { applyWidgetEditorSettings, EDITOR_ATTRIBUTES, EDITOR_COPY_ATTRIBUTES } from '../../../../lib/widget-editor-settings';
import {
  PAGES, type ListingSummary, api, browserAlertsEnabled, browserAlertsSupported, enableBrowserAlerts, errorMessage, escapeHtml, formatPrice, go, listingImage, listingUrl, promptSignIn,
  openCheckout, pageUrl, queryParam, sellerUrl, timeAgo, watchUnread, ApiClientError,
} from '../../../../lib/site-client';
import { bindTiles, emptyState, listingTile, statusPill } from '../../../../lib/listing-tile';
import { icon, type IconName } from '../../../../lib/icons';
import { InfiniteLoader, supportsInfiniteScroll } from '../../../../lib/infinite-scroll';
import { clickRate, formatDate, formatNumber, t, th, type MessageKey } from '../../../../lib/i18n';
import { loadSiteLanguage } from '../../../../lib/i18n/site';
import { isSellerUpdateKind, sellerUpdateText } from '../../../../lib/seller-notifications';
import { CHECKOUT_PARAM, ORDER_PARAM, fromMinorUnits, toMinorUnits, type CartItemView, type CartResponse, type OrderView, type ShippingAddress } from '../../../../lib/commerce';
import { orderQuantity, stockQuantity } from '../../../../lib/inventory';
import type { SellerAccess } from '../../../../lib/vendor';
import { countryName, openStripeDashboard, payoutPill, testModePill } from '../../../../lib/payouts-ui';
import { PROMOTION_ID_PARAM, PROMOTION_PARAM, isPromoted, type PromotionOffer } from '../../../../lib/promotions';
import type { OfferEvent } from '../../../../lib/offers';
import { bindOrderProgress, orderProgress } from '../../../../lib/account/order-progress';
import { mountOfferBar } from '../../../../lib/account/offer-bar';
import { bindSellerTools, sellerToolsHtml } from '../../../../lib/account/seller-tools';
import { showSavedSearches } from '../../../../lib/account/saved-searches-ui';

type Tab = 'inbox' | 'selling' | 'cart' | 'orders' | 'saved' | 'notifications';
type Me = { signedIn: boolean; cartCount?: number; seller?: SellerAccess; marketplace?: { checkout?: boolean; defaultCurrency?: string } };
type ConversationRow = {
  _id: string; listingId: string; listingTitle?: string; listingImage?: string; role: 'BUYER' | 'SELLER';
  otherName?: string; sellerId: string; lastMessage?: string; lastMessageAt?: string; lastSenderId?: string; unread: number;
};
type MessageRow = { _id: string; senderId: string; message: string; createdAt: string; readAt?: string | null; offerEvent?: OfferEvent; amount?: number; currency?: string };
type MyListing = ListingSummary & { views?: number; impressions?: number; clicks?: number; favoriteCount?: number; messageCount?: number; rejectionReason?: string; _createdDate?: string; promotedUntil?: string | null };

const TABS: [Tab, MessageKey, IconName][] = [
  ['inbox', 'common.inbox', 'inbox'], ['selling', 'account.tab.selling', 'tag'], ['cart', 'account.tab.cart', 'cart'], ['orders', 'account.tab.orders', 'receipt'],
  ['saved', 'account.tab.saved', 'heart'], ['notifications', 'account.tab.updates', 'bell'],
];
/** Tabs that only exist when the marketplace takes payments. */
const CHECKOUT_TABS: Tab[] = ['cart', 'orders'];

/** A shipping address as lines, the country in the marketplace language. */
function addressLines(address: ShippingAddress): string[] {
  return [address.name, address.line1, address.line2, [address.postalCode, address.city].filter(Boolean).join(' '), address.state, address.country ? countryName(address.country) : '', address.phone]
    .map((line) => line?.trim()).filter(Boolean);
}
const REPLIES = ['account.reply.available', 'account.reply.sold', 'account.reply.pickup', 'account.reply.thanks'] as const;
const INBOX_POLL_MS = 20000;
const SELLING_PAGE_SIZE = 25;

type SellingStats = { active: number; sold: number; views: number; saves: number; chats: number; impressions: number; clicks: number };
type DailyStat = { date: string; impressions: number; clicks: number };
type SellingStatsResponse = { stats: SellingStats; daily: DailyStat[] };

function sellingStatCards(stats: SellingStats | null): string {
  const value = (key: keyof SellingStats) => (stats ? formatNumber(stats[key]) : '—');
  const cards: [MessageKey, string, MessageKey?][] = [
    ['stats.active', value('active')], ['stats.sold', value('sold')],
    ['stats.impressions', value('impressions'), 'stats.impressionsHint'],
    ['stats.clicks', value('clicks'), 'stats.clicksHint'],
    ['stats.clickRate', stats ? clickRate(stats.clicks, stats.impressions) : '—', 'stats.clickRateHint'],
    ['stats.listingViews', value('views')], ['stats.savesLabel', value('saves')], ['stats.chatsLabel', value('chats')],
  ];
  return cards.map(([label, stat, hint]) => `<div class="${ui.card} ${ui.stat}"${hint ? ` title="${th(hint)}"` : ''}><span class="${ui.muted}">${th(label)}</span><strong>${stat}</strong></div>`).join('');
}

/** Last 30 days of impressions (bars) and clicks (dark overlay), with a text summary for screen readers. */
function sellingTrend(daily: DailyStat[]): string {
  if (!daily.length) return '';
  const peak = Math.max(1, ...daily.map((day) => day.impressions));
  const impressions = daily.reduce((sum, day) => sum + day.impressions, 0), clicks = daily.reduce((sum, day) => sum + day.clicks, 0);
  const bars = daily.map((day) => {
    const label = t('trend.day', { date: formatDate(`${day.date}T00:00:00Z`, { month: 'short', day: 'numeric', timeZone: 'UTC' }), impressions: t('trend.impressions', { count: day.impressions }), clicks: t('trend.clicks', { count: day.clicks }) });
    return `<span title="${escapeHtml(label)}" style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;height:100%">
      <span style="display:block;height:${Math.max(day.impressions ? 4 : 1, (day.impressions / peak) * 100)}%;background:color-mix(in srgb, var(--mp-accent) 22%, var(--mp-surface));border-radius:4px 4px 1px 1px;position:relative">
        <span style="position:absolute;bottom:0;inset-inline:0;height:${day.impressions ? Math.min(100, (day.clicks / day.impressions) * 100) : 0}%;background:var(--mp-accent);border-radius:4px 4px 1px 1px"></span>
      </span></span>`;
  }).join('');
  return `<div class="${ui.card} ${ui.pad}" style="margin-bottom:16px" data-selling-trend>
    <div class="${ui.spread}"><strong style="display:flex;align-items:center;gap:8px">${icon('chart')} ${th('trend.title')}</strong><span class="${ui.muted}">${th('trend.summary', { impressions: t('trend.impressions', { count: impressions }), clicks: t('trend.clicks', { count: clicks }), rate: clickRate(clicks, impressions) })}</span></div>
    <div role="img" aria-label="${th('trend.chartLabel', { impressions: t('trend.impressions', { count: impressions }), clicks: t('trend.clicks', { count: clicks }) })}" class="${ui.chart}">${bars}</div>
  </div>`;
}
type MyListingsPage = { listings: MyListing[]; hasMore: boolean; nextOffset: number };

/** A member's marketplace hub: conversations with buyers and sellers, their listings, and saved items. */
class MarketplaceAccountWidget extends HTMLElement {
  static get observedAttributes() { return [...EDITOR_ATTRIBUTES, ...EDITOR_COPY_ATTRIBUTES]; }
  attributeChangedCallback() { applyWidgetEditorSettings(this); }

  private tab: Tab = 'inbox';
  private activeConversation = '';
  private memberId = '';
  private conversations: ConversationRow[] = [];
  private lastMessageId = '';
  private inboxTimer = 0;
  private messageSubscriptionId: string | null = null;
  private stopWatching: (() => void) | null = null;
  /** Selling tab: loads more of the member's listings as they scroll. */
  private sellingLoader: InfiniteLoader | null = null;
  private sellingOffset = 0;
  private sellingRequest = 0;
  private me: Me = { signedIn: false };
  /** Set when Stripe Checkout sent the buyer back: the order to settle, or that they cancelled. */
  private checkoutReturn: { result: string; orderId: string } | null = null;
  /** Set when a seller is back from paying for a promotion. */
  private promotionReturn: { result: string; promotionId: string } | null = null;
  /** Whether sellers can promote listings, and for how much. */
  private promotion: PromotionOffer | null = null;

  connectedCallback() {
    void this.start();
    void location.onChange(() => { if (this.isConnected) void this.start(); });
  }

  disconnectedCallback() { this.stopPolling(); this.stopMessageSubscription(); this.stopWatching?.(); this.sellingLoader?.stop(); }

  private $(selector: string) { return this.querySelector<HTMLElement>(selector); }
  private stopPolling() { window.clearInterval(this.inboxTimer); this.inboxTimer = 0; }

  private stopMessageSubscription() {
    if (!this.messageSubscriptionId) return;
    subscriber.unsubscribe({ subscriptionId: this.messageSubscriptionId });
    this.messageSubscriptionId = null;
  }

  private setStatus(message: string, tone: 'error' | 'success' | '' = '') {
    const status = this.$('[data-status]');
    if (status) { status.textContent = message; status.dataset.tone = tone; }
  }

  async start() {
    this.stopPolling();
    await loadSiteLanguage();
    const [tab, conversation, checkout, orderId, promotion, promotionId, me] = await Promise.all([
      queryParam('tab'), queryParam('c'), queryParam(CHECKOUT_PARAM), queryParam(ORDER_PARAM), queryParam(PROMOTION_PARAM), queryParam(PROMOTION_ID_PARAM),
      api<Me>('/api/me').catch((): Me => ({ signedIn: false })),
    ]);
    this.me = me;
    const tabs = TABS.filter(([id]) => me.marketplace?.checkout || !CHECKOUT_TABS.includes(id));
    this.tab = tabs.some(([id]) => id === tab) ? tab as Tab : 'inbox';
    this.activeConversation = conversation;
    this.checkoutReturn = checkout ? { result: checkout, orderId } : null;
    this.promotionReturn = promotion ? { result: promotion, promotionId } : null;
    this.innerHTML = `<section class="${ui.mpRoot}" data-widget-root><div class="${ui.inner}">
      <div class="${ui.pageHead}">
        <div class="${ui.stackSm}"><span class="${ui.eyebrow}">${icon('user')} ${th('account.eyebrow')}</span><h1 class="${ui.title}" data-editor-text="heading">${th('account.heading')}</h1></div>
        <div class="${ui.row}" data-editor-section="actions"><button type="button" class="${ui.btn}" data-browse>${icon('store')}<span data-editor-text="browse">${th('common.browse')}</span></button><button type="button" class="${ui.btn} ${ui.primary}" data-sell>${icon('plus')}<span data-editor-text="create-listing">${th('common.createListing')}</span></button></div>
      </div>
      <div class="${ui.tabs}" role="tablist">${tabs.map(([id, label, iconName]) => `<button type="button" role="tab" class="${ui.tab}" data-tab="${id}" aria-selected="${id === this.tab}">${icon(iconName)}${th(label)}<span class="${ui.tabCount}" data-tab-count="${id}"></span></button>`).join('')}</div>
      <p class="${ui.status}" data-status role="status" aria-live="polite" style="margin-bottom:10px"></p>
      <div data-panel><div class="${ui.card} ${ui.pad} ${ui.stack}" aria-busy="true"><div class="${ui.skeleton}" style="height:18px;width:35%"></div><div class="${ui.skeleton}" style="height:64px"></div><div class="${ui.skeleton}" style="height:64px"></div></div></div>
    </div></section>`;
    applyWidgetEditorSettings(this);
    this.$('[data-browse]')?.addEventListener('click', () => go(PAGES.browse));
    this.$('[data-sell]')?.addEventListener('click', () => go(PAGES.sell));
    this.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((button) => button.addEventListener('click', () => {
      this.tab = button.dataset.tab as Tab; this.activeConversation = '';
      this.querySelectorAll('[data-tab]').forEach((other) => other.setAttribute('aria-selected', String(other === button)));
      void this.showTab();
    }));
    this.setCartCount(me.cartCount ?? 0);
    this.stopWatching?.();
    this.stopWatching = watchUnread((unread) => {
      const count = this.$('[data-tab-count="inbox"]');
      if (count) count.textContent = unread ? formatNumber(unread) : '';
    });
    await this.showTab();
  }

  private async showTab() {
    this.stopPolling();
    this.sellingLoader?.stop();
    this.sellingRequest++;
    this.setStatus('');
    try {
      if (this.tab === 'inbox') await this.showInbox();
      else if (this.tab === 'selling') await this.showSelling();
      else if (this.tab === 'notifications') await this.showNotifications();
      else if (this.tab === 'cart') await this.showCart();
      else if (this.tab === 'orders') await this.showOrders();
      else await this.showSaved();
    } catch (error) {
      const panel = this.$('[data-panel]');
      if (!panel) return;
      if (error instanceof ApiClientError && error.needsSignIn) {
        panel.innerHTML = `<div class="${ui.card}">${emptyState(t('account.signInTitle'), th('account.signInMessage'), 'user', `<button type="button" class="${ui.btn} ${ui.primary}" data-signin>${th('common.signIn')}</button>`)}</div>`;
        this.$('[data-signin]')?.addEventListener('click', async () => { if (await promptSignIn()) void this.showTab(); });
      } else panel.innerHTML = `<div class="${ui.card}" role="alert">${emptyState(t('error.somethingWrongTitle'), escapeHtml(errorMessage(error)), 'x')}</div>`;
    }
  }

  // ───────────────────────────── Inbox ─────────────────────────────

  private async loadConversations() {
    const data = await api<{ conversations: ConversationRow[]; unreadTotal: number; memberId: string }>('/api/conversations');
    this.conversations = data.conversations; this.memberId = data.memberId;
    const count = this.$('[data-tab-count="inbox"]');
    if (count) count.textContent = data.unreadTotal ? formatNumber(data.unreadTotal) : '';
  }

  private async showInbox() {
    await this.loadConversations();
    const panel = this.$('[data-panel]');
    if (!panel) return;
    if (!this.conversations.length) {
      panel.innerHTML = `<div class="${ui.card}">${emptyState(t('inbox.emptyTitle'), th('inbox.emptyMessage'), 'message')}</div>`;
      return;
    }
    if (this.activeConversation && !this.conversations.some((item) => item._id === this.activeConversation)) this.activeConversation = '';
    panel.innerHTML = this.alertsPrompt() + `<div class="${ui.card} ${ui.inbox}" data-inbox data-open="${Boolean(this.activeConversation)}">
      <div class="${ui.threadList}" data-thread-list></div>
      <div class="${ui.thread}" data-thread>${emptyState(t('inbox.selectTitle'), th('inbox.selectMessage'), 'message')}</div>
    </div>`;
    this.$('[data-enable-alerts]')?.addEventListener('click', async () => {
      const enabled = await enableBrowserAlerts();
      this.$('[data-alerts-prompt]')?.remove();
      this.setStatus(t(enabled ? 'inbox.alertsOn' : 'inbox.alertsBlocked'), enabled ? 'success' : 'error');
    });
    this.renderConversationList();
    if (this.activeConversation) await this.openConversation(this.activeConversation);
    this.inboxTimer = window.setInterval(() => void this.refreshConversationList(), INBOX_POLL_MS);
  }

  private alertsPrompt(): string {
    if (!browserAlertsSupported() || browserAlertsEnabled() || Notification.permission === 'denied') return '';
    return `<div class="${ui.card} ${ui.banner}" data-alerts-prompt><span><span class="${ui.noticeIcon}">${icon('bell')}</span>${th('inbox.alertsPrompt')}</span><button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-enable-alerts>${th('inbox.turnOnAlerts')}</button></div>`;
  }

  private renderConversationList() {
    const list = this.$('[data-thread-list]');
    if (!list) return;
    list.innerHTML = this.conversations.map((item) => {
      const mine = item.lastSenderId === this.memberId;
      const preview = item.lastMessage ? (mine ? t('inbox.youPrefix', { message: item.lastMessage }) : item.lastMessage) : t('inbox.emptyTitle');
      return `<button type="button" class="${ui.threadItem} ${item.unread ? ui.unread : ''}" data-conversation="${escapeHtml(item._id)}" aria-current="${item._id === this.activeConversation}">
        <img class="${ui.threadThumb}" src="${escapeHtml(item.listingImage ?? '')}" alt=""/>
        <span class="${ui.threadText}">
          <strong>${escapeHtml(item.otherName || t('common.member'))} · ${escapeHtml(item.listingTitle || t('common.listing'))}</strong>
          <span class="${ui.threadPreview}">${escapeHtml(preview)}</span>
          <span class="${ui.threadMeta}">${th(item.role === 'SELLER' ? 'inbox.selling' : 'inbox.buying')} · ${escapeHtml(timeAgo(item.lastMessageAt))}</span>
        </span>
        ${item.unread ? `<span class="${ui.dot}" aria-label="${th('inbox.unreadCount', { count: item.unread })}"></span>` : ''}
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
    this.stopMessageSubscription();
    const conversation = this.conversations.find((item) => item._id === conversationId);
    const thread = this.$('[data-thread]'), inbox = this.$('[data-inbox]');
    if (!conversation || !thread) return;
    inbox?.setAttribute('data-open', 'true');
    this.querySelectorAll('[data-conversation]').forEach((item) => item.setAttribute('aria-current', String((item as HTMLElement).dataset.conversation === conversationId)));

    const isBuyer = conversation.role === 'BUYER';
    thread.innerHTML = `
      <div class="${ui.threadHeader}">
        <button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-back-list aria-label="${th('inbox.backToList')}">${icon('back')}</button>
        <img class="${ui.threadThumb}" src="${escapeHtml(conversation.listingImage ?? '')}" alt=""/>
        <div class="${ui.threadText}"><strong>${escapeHtml(conversation.listingTitle || t('common.listing'))}</strong><span class="${ui.muted}">${th(isBuyer ? 'inbox.sellerName' : 'inbox.buyerName', { name: conversation.otherName || t('common.member') })}</span></div>
        <a class="${ui.btn} ${ui.small}" href="${escapeHtml(listingUrl(conversation.listingId))}" data-nav>${icon('eye')}${th('inbox.viewListing')}</a>
        ${isBuyer ? `<a class="${ui.btn} ${ui.small}" href="${escapeHtml(sellerUrl(conversation.sellerId))}" data-nav>${icon('star')}${th('inbox.rateSeller')}</a>` : ''}
      </div>
      <div data-offer-bar hidden style="padding:8px 12px 0"></div>
      <div class="${ui.messages}" data-messages aria-live="polite"><div class="${ui.state}">${th('inbox.loadingMessages')}</div></div>
      ${isBuyer ? '' : `<div class="${ui.quickReplies}">${REPLIES.map((key) => `<button type="button" class="${ui.chip}" data-reply="${th(key)}">${th(key)}</button>`).join('')}</div>`}
      <form class="${ui.composer}" data-composer>
        <input class="${ui.input}" name="message" maxlength="2000" autocomplete="off" placeholder="${th('inbox.typeMessage')}" aria-label="${th('inbox.message')}"/>
        <button type="submit" class="${ui.btn} ${ui.primary}">${icon('send')}${th('common.send')}</button>
      </form>`;

    thread.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); go(link.getAttribute('href') ?? PAGES.browse); }));
    this.$('[data-back-list]')?.addEventListener('click', () => { inbox?.setAttribute('data-open', 'false'); this.activeConversation = ''; this.stopMessageSubscription(); });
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
      } catch (error) { this.setStatus(errorMessage(error, t('inbox.sendFailed')), 'error'); }
      finally { button.disabled = false; input.focus(); }
    });

    // Subscribe before loading the initial history so messages sent during the load are not missed.
    this.messageSubscriptionId = subscriber.subscribe(
      { name: 'marketplace-messages', resourceId: conversationId },
      () => { void this.loadMessages(conversationId); },
      { onSubscriptionError: () => { /* the existing API load remains the source of truth */ } },
    );
    await this.loadMessages(conversationId);
    conversation.unread = 0;
    this.renderConversationList();
    // Price offers on this listing, when the marketplace takes payments.
    const offerBar = this.$('[data-offer-bar]');
    if (offerBar && this.me.marketplace?.checkout) {
      void mountOfferBar(offerBar, {
        query: { conversationId }, listingId: conversation.listingId, currency: this.me.marketplace.defaultCurrency ?? '',
        canOffer: isBuyer, otherName: conversation.otherName ?? '',
        setStatus: (message, tone) => this.setStatus(message, tone),
        onChange: (_offer, cart) => { this.lastMessageId = ''; void this.loadMessages(conversationId); if (cart) this.setCartCount(cart.items.reduce((total, item) => total + item.quantity, 0)); },
      });
    }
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
      if (!data.messages.length) { box.innerHTML = `<div class="${ui.state}">${th('inbox.sayHello')} 👋</div>`; return; }
      const lastMine = [...data.messages].reverse().find((message) => message.senderId === this.memberId);
      // Offer moves read in the viewer's language from their event and amount.
      const text = (message: MessageRow) => (message.offerEvent
        ? `${icon('tag')} ${th(`offer.event.${message.offerEvent}`, { amount: formatPrice(message.amount, message.currency) })}`
        : escapeHtml(message.message));
      box.innerHTML = data.messages.map((message) => `<div class="${ui.bubble} ${message.senderId === this.memberId ? ui.mine : ''}" ${message.offerEvent ? 'data-offer-message style="font-weight:600"' : ''} title="${escapeHtml(formatDate(message.createdAt, { dateStyle: 'medium', timeStyle: 'short' }))}">${text(message)}</div>`).join('')
        + (lastMine && lastMine === latest ? `<span class="${ui.bubbleMeta}">${th(lastMine.readAt ? 'inbox.seen' : 'inbox.sent')} · ${escapeHtml(timeAgo(lastMine.createdAt))}</span>` : '');
      box.scrollTop = box.scrollHeight;
    } catch { /* keep the current messages; the next poll will retry */ }
  }

  // ──────────────────────────── Selling ────────────────────────────

  private async showSelling() {
    const request = ++this.sellingRequest;
    this.sellingOffset = 0;
    // Back from paying for a promotion: settle it now rather than wait for Stripe's webhook.
    const promotionReturn = this.promotionReturn;
    this.promotionReturn = null;
    const sync = promotionReturn?.result === 'success' && promotionReturn.promotionId ? `?sync=${encodeURIComponent(promotionReturn.promotionId)}` : '';
    // Totals cover every listing; the list itself arrives a page at a time.
    const [statsData, first, promotion] = await Promise.all([
      api<SellingStatsResponse>('/api/listings/stats').catch(() => null),
      this.fetchMyListings(),
      this.me.marketplace?.checkout ? api<PromotionOffer & { paid?: boolean }>(`/api/promotions${sync}`).catch(() => null) : Promise.resolve(null),
    ]);
    this.promotion = promotion?.enabled ? promotion : null;
    if (promotionReturn) this.setStatus(t(promotionReturn.result !== 'success' ? 'promo.cancelled' : promotion?.paid ? 'promo.thanks' : 'promo.processing'), promotion?.paid ? 'success' : '');
    const panel = this.$('[data-panel]');
    if (!panel || request !== this.sellingRequest) return;
    const tools = this.me.seller?.approved ? sellerToolsHtml({ discounts: Boolean(this.me.marketplace?.checkout) }) : '';
    panel.innerHTML = `${this.payoutsCard()}
      ${tools}
      <div class="${ui.statsRow}" data-selling-stats>${sellingStatCards(statsData?.stats ?? null)}</div>
      ${sellingTrend(statsData?.daily ?? [])}
      ${first.listings.length ? `<div class="${ui.card}" data-selling-list></div>
        <div data-selling-sentinel aria-hidden="true"></div>
        <div class="${ui.state}" data-selling-more-wrap hidden><button type="button" class="${ui.btn}" data-selling-more>${th('common.loadMore')}</button></div>` : `<div class="${ui.card}">${emptyState(t('selling.emptyTitle'), th('selling.emptyMessage'), 'tag', `<button type="button" class="${ui.btn} ${ui.primary}" data-first-listing>${icon('plus')}${th('selling.firstListing')}</button>`)}</div>`}`;
    this.$('[data-first-listing]')?.addEventListener('click', () => go(PAGES.sell));
    this.$('[data-payouts-setup]')?.addEventListener('click', () => go(`${PAGES.sell}?payouts=1`));
    this.$('[data-stripe-dashboard]')?.addEventListener('click', () => openStripeDashboard().catch((error) => this.setStatus(errorMessage(error), 'error')));
    bindSellerTools(panel, (message, tone) => this.setStatus(message, tone), () => void this.showSelling());
    if (!first.listings.length) return;
    this.appendMyListings(first);
    this.sellingLoader?.stop();
    this.sellingLoader = new InfiniteLoader(this.$('[data-selling-sentinel]') as HTMLElement, () => this.loadMoreMyListings(request));
    this.sellingLoader.start(first.hasMore);
    this.$('[data-selling-more]')?.addEventListener('click', () => void this.sellingLoader?.next());
  }

  /** The seller's Stripe payout status, when the marketplace takes payments and they may sell. */
  private payoutsCard(): string {
    const seller = this.me.seller, payouts = seller?.payouts;
    if (!payouts?.configured || !seller?.approved) return '';
    const setup = payouts.status === 'ACTIVE' ? '' : `<button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-payouts-setup>${th(payouts.status === 'NOT_STARTED' ? 'payouts.setUp' : payouts.status === 'IN_REVIEW' ? 'payouts.check' : 'payouts.finish')}</button>`;
    const dashboard = payouts.canOpenDashboard ? `<button type="button" class="${ui.btn} ${ui.small}" data-stripe-dashboard>${th('payouts.dashboard')}</button>` : '';
    return `<div class="${ui.card} ${ui.pad} ${ui.spread}" style="margin-bottom:16px" data-payouts-card>
      <div class="${ui.stackSm}" style="flex:1;min-width:220px">
        <div class="${ui.row}"><strong style="display:flex;align-items:center;gap:8px">${icon('wallet')} ${th('payouts.eyebrow')}</strong>${payoutPill(payouts.status)}${testModePill(payouts.livemode)}</div>
        <span class="${ui.muted}">${th(`payouts.message.${payouts.status}`)}</span>
      </div>
      <div class="${ui.row}">${setup}${dashboard}</div>
    </div>`;
  }

  private fetchMyListings() {
    const params = new URLSearchParams({ mine: '1', limit: String(SELLING_PAGE_SIZE), offset: String(this.sellingOffset) });
    return api<MyListingsPage>(`/api/listings?${params}`);
  }

  /** Next page for infinite scrolling; null when the tab was re-rendered meanwhile. */
  private async loadMoreMyListings(request: number): Promise<boolean | null> {
    try {
      const page = await this.fetchMyListings();
      if (request !== this.sellingRequest) return null;
      this.appendMyListings(page);
      return page.hasMore;
    } catch (error) {
      if (request !== this.sellingRequest) return null;
      this.setStatus(errorMessage(error, t('error.loadMoreListings')), 'error');
      const wrap = this.$('[data-selling-more-wrap]');
      if (wrap) wrap.hidden = false; // Let the member retry.
      throw error;
    }
  }

  /** Appends rows and wires only the new ones, so earlier rows never get duplicate handlers. */
  private appendMyListings(page: MyListingsPage) {
    const list = this.$('[data-selling-list]');
    if (!list) return;
    list.append(this.wireRows(page.listings.map((item) => this.manageRow(item)).join('')));
    this.sellingOffset = page.nextOffset;
    const wrap = this.$('[data-selling-more-wrap]');
    if (wrap) wrap.hidden = !page.hasMore || supportsInfiniteScroll();
  }

  /** Turns row markup into wired DOM nodes. */
  private wireRows(html: string): DocumentFragment {
    const template = document.createElement('template');
    template.innerHTML = html;
    template.content.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); go(link.getAttribute('href') ?? PAGES.browse); }));
    template.content.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((button) => button.addEventListener('click', () => void this.listingAction(button)));
    return template.content;
  }

  private async refreshSellingStats() {
    try {
      const { stats } = await api<SellingStatsResponse>('/api/listings/stats');
      const row = this.$('[data-selling-stats]');
      if (row) row.innerHTML = sellingStatCards(stats);
    } catch { /* keep the previous totals */ }
  }

  private manageRow(item: MyListing): string {
    const id = escapeHtml(item._id), live = item.status === 'ACTIVE';
    const actions = [
      live && !item.salePending ? `<button type="button" class="${ui.btn} ${ui.small}" data-action="MARK_SALE_PENDING" data-id="${id}">${th('selling.markPending')}</button>` : '',
      live ? `<button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-action="MARK_SOLD" data-id="${id}">${th('selling.markSold')}</button>` : '',
      item.status === 'SOLD' || item.status === 'ARCHIVED' || item.salePending ? `<button type="button" class="${ui.btn} ${ui.small}" data-action="MARK_AVAILABLE" data-id="${id}">${th(item.status === 'ARCHIVED' ? 'selling.relist' : 'selling.markAvailable')}</button>` : '',
      `<a class="${ui.btn} ${ui.small}" href="${PAGES.sell}?edit=${encodeURIComponent(item._id)}" data-nav>${icon('edit')}${th('common.edit')}</a>`,
      item.status !== 'ARCHIVED' && item.status !== 'PENDING' ? `<button type="button" class="${ui.btn} ${ui.small}" data-action="ARCHIVE" data-id="${id}">${th('selling.hide')}</button>` : '',
      live && this.promotion ? `<button type="button" class="${ui.btn} ${ui.small}" data-action="PROMOTE" data-id="${id}">${icon('sparkle')}${th(isPromoted(item) ? 'promo.extend' : 'promo.promote')}</button>` : '',
      `<button type="button" class="${ui.btn} ${ui.small} ${ui.danger}" data-action="DELETE" data-id="${id}" aria-label="${th('selling.deleteListing')}">${icon('trash')}</button>`,
    ].join('');
    const note = item.status === 'REJECTED' && item.rejectionReason ? `<span class="${ui.muted}" style="color:var(--mp-danger)">${th('selling.reason', { reason: item.rejectionReason })}</span>` : '';
    return `<div class="${ui.manageRow}">
      <img src="${escapeHtml(listingImage(item))}" alt=""/>
      <div class="${ui.manageInfo}">
        <a class="${ui.manageTitle}" href="${escapeHtml(listingUrl(item))}" data-nav>${escapeHtml(item.title ?? t('listing.untitled'))}</a>
        <div class="${ui.row}"><strong>${escapeHtml(formatPrice(item.price, item.currency))}</strong> ${statusPill(item) || `<span class="${ui.pill} ${ui.pillActive}">${th('pill.active')}</span>`}${isPromoted(item) ? `<span class="${ui.pill} ${ui.pillPending}">${icon('sparkle')} ${th('promo.until', { date: formatDate(item.promotedUntil ?? '', { dateStyle: 'medium' }) })}</span>` : ''}</div>
        <span class="${ui.muted}">${th('inventory.stockCount', { count: stockQuantity(item) })}</span>
        ${note}
        <div class="${ui.metaLine}" style="font-size:.8em"><span>${icon('clock')}${escapeHtml(timeAgo(item._createdDate))}</span><span title="${th('stats.impressions')}">${icon('chart')}${formatNumber(item.impressions ?? 0)}</span><span title="${th('selling.clicksTitle', { rate: clickRate(item.clicks ?? 0, item.impressions ?? 0) })}">${icon('next')}${th('trend.clicks', { count: item.clicks ?? 0 })}</span><span title="${th('stats.listingViews')}">${icon('eye')}${formatNumber(item.views ?? 0)}</span><span title="${th('stats.savesLabel')}">${icon('heart')}${formatNumber(item.favoriteCount ?? 0)}</span><span title="${th('stats.chatsLabel')}">${icon('message')}${formatNumber(item.messageCount ?? 0)}</span></div>
      </div>
      <div class="${ui.manageActions}">${actions}</div>
    </div>`;
  }

  private async listingAction(button: HTMLButtonElement) {
    const id = button.dataset.id ?? '', action = button.dataset.action ?? '';
    if (action === 'PROMOTE') return this.promote(button, id);
    if (action === 'DELETE') {
      const title = button.closest(`.${ui.manageRow}`)?.querySelector('a[data-nav]')?.textContent?.trim() || t('selling.thisListing');
      const confirmed = await confirmDialog(this.querySelector('[data-widget-root]') ?? this, {
        title: t('selling.deleteTitle'),
        message: t('selling.deleteMessage', { title }),
        confirmLabel: t('selling.deleteListing'),
      });
      if (!confirmed) return;
    }
    button.disabled = true;
    try {
      // Update just this row, so a member deep in a long list keeps their place.
      const row = button.closest(`.${ui.manageRow}`);
      if (action === 'DELETE') {
        await api(`/api/listings/${encodeURIComponent(id)}`, { method: 'DELETE' });
        row?.remove();
        this.sellingOffset = Math.max(0, this.sellingOffset - 1);
      } else {
        const { listing } = await api<{ listing: MyListing }>(`/api/listings/${encodeURIComponent(id)}`, { method: 'PATCH', body: { action } });
        if (row) row.replaceWith(this.wireRows(this.manageRow(listing)));
      }
      void this.refreshSellingStats();
      this.setStatus(t(action === 'DELETE' ? 'selling.deleted' : 'selling.updated'), 'success');
    } catch (error) { this.setStatus(errorMessage(error, t('error.updateListing')), 'error'); button.disabled = false; }
  }

  /** Pays for a promotion of one listing with Stripe Checkout. */
  private async promote(button: HTMLButtonElement, listingId: string) {
    const offer = this.promotion;
    if (!offer) return;
    const title = button.closest(`.${ui.manageRow}`)?.querySelector('a[data-nav]')?.textContent?.trim() || t('selling.thisListing');
    const confirmed = await confirmDialog(this.querySelector('[data-widget-root]') ?? this, {
      title: t('promo.confirmTitle'),
      message: t('promo.confirmMessage', { title, price: formatPrice(offer.price, offer.currency), duration: t('promo.days', { count: offer.days }) }),
      confirmLabel: t('promo.pay', { price: formatPrice(offer.price, offer.currency) }),
    });
    if (!confirmed) return;
    button.disabled = true;
    this.setStatus(t('cart.openingCheckout'));
    try {
      const { url } = await api<{ url: string }>('/api/promotions', { method: 'POST', body: { listingId, returnUrl: await pageUrl() } });
      window.location.assign(url);
    } catch (error) { this.setStatus(errorMessage(error), 'error'); button.disabled = false; }
  }

  // ───────────────────────────── Cart ──────────────────────────────

  private setCartCount(count: number) {
    const badge = this.$('[data-tab-count="cart"]');
    if (badge) badge.textContent = count ? formatNumber(count) : '';
  }

  private async showCart() {
    if (this.checkoutReturn?.result === 'cancel') {
      const { orderId } = this.checkoutReturn;
      this.checkoutReturn = null;
      this.setStatus(t('cart.checkoutCancelled'));
      if (orderId) await api('/api/checkout?' + new URLSearchParams({ [ORDER_PARAM]: orderId }), { method: 'DELETE' }).catch(() => undefined);
    }
    this.renderCart(await api<CartResponse>('/api/cart'));
  }

  private cartRow(item: CartItemView, currency: string): string {
    const id = escapeHtml(item.key), listing = `data-listing="${escapeHtml(item.listingId)}" data-option="${escapeHtml(item.option)}"`;
    const total = fromMinorUnits(toMinorUnits(item.price, item.currency) * item.quantity - toMinorUnits(item.discount, item.currency), item.currency);
    const quantity = item.availableQuantity > 1 || item.quantity > 1
      ? `<label class="${ui.field}" style="width:max-content">${th('inventory.quantity')}<input class="${ui.input}" style="width:7em" type="number" inputmode="numeric" required min="1" max="${item.availableQuantity}" step="1" value="${item.quantity}" data-cart-quantity="${id}" ${listing} ${item.availableQuantity < 1 ? 'disabled' : ''}/></label>` : '';
    const delivery = item.deliveryMethod === 'BOTH' && !item.reason
      ? `<select class="${ui.select}" style="min-height:32px;padding-block:4px;width:auto" data-cart-delivery="${id}" ${listing} aria-label="${th('cart.delivery')}">${(['PICKUP', 'SHIPPING'] as const).map((value) => `<option value="${value}" ${value === item.delivery ? 'selected' : ''}>${th(`delivery.${value}`)}${value === 'SHIPPING' && item.listingShippingFee > 0 ? ` (+${escapeHtml(formatPrice(item.listingShippingFee, item.currency))})` : ''}</option>`).join('')}</select>`
      : `<span>${icon(item.delivery === 'SHIPPING' ? 'truck' : 'pin')}${th(`delivery.${item.delivery}`)}${item.delivery === 'SHIPPING' ? ` · ${item.shippingFee > 0 ? escapeHtml(formatPrice(item.shippingFee, item.currency)) : th('cart.freeShipping')}` : ''}</span>`;
    const note = item.reason ? `<span class="${ui.muted}" style="color:var(--mp-warning)">${th(`cart.reason.${item.reason}`, { currency: item.currency || currency })}</span>` : '';
    const extras = [
      item.option ? `<span>${escapeHtml(`${item.optionName}: ${item.option}`)}</span>` : '',
      item.offerId ? `<span class="${ui.pill} ${ui.pillActive}">${icon('tag')} ${th('cart.offerPrice', { date: formatDate(item.offerUntil ?? '', { dateStyle: 'medium', timeStyle: 'short' }) })}</span>` : '',
      item.discount > 0 ? `<span style="color:var(--mp-success, inherit)">${th('cart.discountLine', { amount: formatPrice(item.discount, item.currency), code: item.discountCode })}</span>` : '',
    ].filter(Boolean).join('');
    return `<div class="${ui.manageRow}" data-cart-row="${id}" style="${item.reason ? 'opacity:.75' : ''}">
      <img src="${escapeHtml(item.image)}" alt=""/>
      <div class="${ui.manageInfo}">
        <a class="${ui.manageTitle}" href="${escapeHtml(listingUrl(item.listingId))}" data-nav>${escapeHtml(item.title || t('listing.untitled'))}</a>
        <div class="${ui.row}"><strong>${escapeHtml(formatPrice(total, item.currency))}</strong><span class="${ui.muted}">${th('cart.soldBy', { name: item.sellerName || t('common.seller') })}</span></div>
        ${extras ? `<div class="${ui.metaLine}" style="font-size:.85em">${extras}</div>` : ''}
        <div class="${ui.metaLine}" style="font-size:.85em">${delivery}</div>
        ${quantity}
        ${note}
      </div>
      <div class="${ui.manageActions}"><button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-cart-remove="${id}" ${listing}>${icon('trash')}${th('cart.remove')}</button></div>
    </div>`;
  }

  private renderCart(cart: CartResponse) {
    const panel = this.$('[data-panel]');
    this.setCartCount(cart.items.reduce((total, item) => total + item.quantity, 0));
    if (!panel) return;
    if (!cart.items.length) {
      panel.innerHTML = `<div class="${ui.card}">${emptyState(t('cart.emptyTitle'), th('cart.emptyMessage'), 'cart', `<button type="button" class="${ui.btn} ${ui.primary}" data-browse-items>${icon('store')}${th('common.browse')}</button>`)}</div>`;
      this.$('[data-browse-items]')?.addEventListener('click', () => go(PAGES.browse));
      return;
    }
    const line = (label: string, value: string, strong = false) => `<div class="${ui.spread}">${strong ? `<strong>${label}</strong><strong>${value}</strong>` : `<span class="${ui.muted}">${label}</span><span>${value}</span>`}</div>`;
    const codes = (cart.discounts ?? []).map((entry) => `<div class="${ui.spread}" style="font-size:.9em">
        <span><strong style="font-family:monospace">${escapeHtml(entry.code)}</strong> · ${th('cart.discountFrom', { name: entry.sellerName || t('common.seller'), percent: formatNumber(entry.percentOff) })}${entry.valid ? '' : ` · <span style="color:var(--mp-warning)">${th('cart.discountNotValid')}</span>`}</span>
        <button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-discount-remove="${escapeHtml(entry.sellerId)}" aria-label="${th('cart.removeDiscount', { code: entry.code })}">${icon('x')}</button>
      </div>`).join('');
    panel.innerHTML = `<div class="${ui.card}" data-cart-list>${cart.items.map((item) => this.cartRow(item, cart.currency)).join('')}</div>
      <div class="${ui.card} ${ui.pad} ${ui.stack}" style="margin-top:16px;max-width:420px;margin-inline-start:auto">
        <form class="${ui.row}" data-discount-form style="flex-wrap:nowrap">
          <input class="${ui.input}" name="code" maxlength="20" autocomplete="off" placeholder="${th('cart.discountCode')}" aria-label="${th('cart.discountCode')}" style="text-transform:uppercase;flex:1"/>
          <button type="submit" class="${ui.btn}">${th('cart.applyDiscount')}</button>
        </form>
        ${codes}
        ${line(th('cart.subtotal'), escapeHtml(formatPrice(cart.subtotal, cart.currency)))}
        ${cart.discount > 0 ? line(th('cart.discount'), `−${escapeHtml(formatPrice(cart.discount, cart.currency))}`) : ''}
        ${line(th('cart.shipping'), cart.shipping > 0 ? escapeHtml(formatPrice(cart.shipping, cart.currency)) : th('cart.freeShipping'))}
        <hr class="${ui.divider}"/>
        ${line(th('cart.total'), escapeHtml(formatPrice(cart.total, cart.currency)), true)}
        ${cart.livemode ? '' : `<div class="${ui.row}">${testModePill(false)}<span class="${ui.hint}">${th('cart.testModeHint')}</span></div>`}
        <button type="button" class="${ui.btn} ${ui.primary} ${ui.block} ${ui.large}" data-checkout ${cart.payable ? '' : 'disabled'}>${icon('shield')}${th('cart.checkout')}</button>
        <span class="${ui.hint}" style="text-align:center">${th('cart.secureNote')}</span>
      </div>`;
    panel.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); go(link.getAttribute('href') ?? PAGES.browse); }));
    // Rows are a listing plus the option chosen; both go with every change.
    const row = (element: HTMLElement) => ({ listingId: element.dataset.listing ?? '', option: element.dataset.option || undefined });
    panel.querySelectorAll<HTMLButtonElement>('[data-cart-remove]').forEach((button) => button.addEventListener('click', () => void this.updateCart(() =>
      api<CartResponse>(`/api/cart?${new URLSearchParams({ listingId: row(button).listingId, option: row(button).option ?? '' })}`, { method: 'DELETE' }))));
    panel.querySelectorAll<HTMLSelectElement>('[data-cart-delivery]').forEach((select) => select.addEventListener('change', () => void this.updateCart(() =>
      api<CartResponse>('/api/cart', { method: 'POST', body: { ...row(select), delivery: select.value } }))));
    panel.querySelectorAll<HTMLInputElement>('[data-cart-quantity]').forEach((input) => input.addEventListener('change', () => {
      if (!input.reportValidity()) return;
      void this.updateCart(() => api<CartResponse>('/api/cart', { method: 'POST', body: { ...row(input), quantity: input.valueAsNumber } }));
    }));
    this.$('[data-discount-form]')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const code = String(new FormData(event.currentTarget as HTMLFormElement).get('code') ?? '').trim();
      if (code) void this.updateCart(() => api<CartResponse>('/api/cart', { method: 'POST', body: { code } }), t('cart.discountApplied'));
    });
    panel.querySelectorAll<HTMLButtonElement>('[data-discount-remove]').forEach((button) => button.addEventListener('click', () => void this.updateCart(() =>
      api<CartResponse>(`/api/cart?discountSeller=${encodeURIComponent(button.dataset.discountRemove ?? '')}`, { method: 'DELETE' }))));
    this.$('[data-checkout]')?.addEventListener('click', (event) => void this.checkout(event.currentTarget as HTMLButtonElement));
  }

  private async updateCart(change: () => Promise<CartResponse>, done = '') {
    const controls = [...this.querySelectorAll<HTMLButtonElement | HTMLSelectElement | HTMLInputElement>('[data-panel] :is(button, select, input):enabled')];
    controls.forEach((control) => { control.disabled = true; });
    try { this.renderCart(await change()); this.setStatus(done, done ? 'success' : ''); }
    catch (error) {
      this.setStatus(errorMessage(error), 'error');
      await api<CartResponse>('/api/cart').then((cart) => this.renderCart(cart)).catch(() => {
        controls.forEach((control) => { control.disabled = false; });
      });
    }
  }

  /** Opens Stripe Checkout for everything in the cart that can be paid for now. */
  private async checkout(button: HTMLButtonElement) {
    button.disabled = true;
    this.setStatus(t('cart.openingCheckout'));
    try {
      await openCheckout(await pageUrl());
    } catch (error) {
      this.setStatus(errorMessage(error, t('cart.checkoutFailed')), 'error');
      // Something in the cart may have changed (sold, reserved): show it as it is now.
      void api<CartResponse>('/api/cart').then((cart) => this.renderCart(cart)).catch(() => { button.disabled = false; });
    }
  }

  // ──────────────────────────── Orders ─────────────────────────────

  private async showOrders() {
    // Back from Stripe Checkout: settle the order now rather than wait for Stripe's webhook.
    const sync = this.checkoutReturn?.result === 'success' ? this.checkoutReturn.orderId : '';
    const [purchases, sales] = await Promise.all([
      api<{ orders: OrderView[] }>(`/api/orders?role=BUYER${sync ? `&sync=${encodeURIComponent(sync)}` : ''}`),
      this.me.seller?.approved ? api<{ orders: OrderView[] }>('/api/orders?role=SELLER').catch(() => ({ orders: [] as OrderView[] })) : Promise.resolve({ orders: [] as OrderView[] }),
    ]);
    if (sync) {
      const paid = purchases.orders.some((order) => order._id === sync);
      this.setStatus(t(paid ? 'orders.thanks' : 'orders.processing'), paid ? 'success' : '');
      this.checkoutReturn = null;
      if (paid) void api<Me>('/api/me').then((me) => this.setCartCount(me.cartCount ?? 0)).catch(() => undefined);
    }
    const panel = this.$('[data-panel]');
    if (!panel) return;
    if (!purchases.orders.length && !sales.orders.length) {
      panel.innerHTML = `<div class="${ui.card}">${emptyState(t('orders.emptyTitle'), th('orders.emptyMessage'), 'receipt')}</div>`;
      return;
    }
    const section = (title: string, orders: OrderView[]) => (orders.length
      ? `<div class="${ui.sectionHead}" style="margin-top:8px"><h2 class="${ui.sectionTitle}">${title}</h2></div><div class="${ui.stack}">${orders.map((order) => this.orderCard(order)).join('')}</div>` : '');
    panel.innerHTML = section(th('orders.purchases'), purchases.orders) + section(th('orders.sales'), sales.orders);
    const cards = panel.querySelectorAll<HTMLElement>('[data-order-card]');
    [...purchases.orders, ...sales.orders].forEach((order, index) => { if (cards[index]) this.wireOrderCard(cards[index], order); });
  }

  /** Links and shipment/request controls of one order card; a change renders the card again. */
  private wireOrderCard(card: HTMLElement, order: OrderView) {
    card.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); go(link.getAttribute('href') ?? PAGES.browse); }));
    bindOrderProgress(card, order, (saved) => {
      const template = document.createElement('template');
      template.innerHTML = this.orderCard(saved);
      const next = template.content.firstElementChild as HTMLElement;
      card.replaceWith(next);
      this.wireOrderCard(next, saved);
    }, (message, tone) => this.setStatus(message, tone));
  }

  private orderCard(order: OrderView): string {
    const money = (amount: number) => escapeHtml(formatPrice(amount, order.currency));
    const items = order.items.map((item) => `<div class="${ui.row}" style="gap:12px;flex-wrap:nowrap">
        <img src="${escapeHtml(item.image)}" alt="" style="width:48px;height:48px;object-fit:cover;border-radius:var(--mp-radius-sm);flex:0 0 auto"/>
        <div class="${ui.stackSm}" style="gap:2px;flex:1;min-width:0">
          <a href="${escapeHtml(listingUrl(item.listingId))}" data-nav><strong>${escapeHtml(item.title || t('listing.untitled'))}</strong></a>
          ${item.option ? `<span class="${ui.muted}">${escapeHtml(item.option)}</span>` : ''}
          ${orderQuantity(item.quantity) > 1 ? `<span class="${ui.muted}">${th('inventory.orderQuantity', { count: orderQuantity(item.quantity) })}</span>` : ''}
          <span class="${ui.muted}">${order.role === 'BUYER' ? `${th('cart.soldBy', { name: item.sellerName || t('common.seller') })} · ` : ''}${th(`delivery.${item.delivery}`)}${item.delivery === 'SHIPPING' && item.shippingFee > 0 ? ` (+${money(item.shippingFee)})` : ''}</span>
        </div>
        ${item.refunded ? `<span class="${ui.pill} ${ui.pillRejected}">${th('orders.refunded')}</span>` : ''}
        <strong>${money(item.price)}</strong>
      </div>`).join('');
    const address = order.shippingAddress ? addressLines(order.shippingAddress) : [];
    const payout = order.payout
      ? `<div class="${ui.spread}"><span class="${ui.muted}">${th('orders.payout')}</span>${order.payout.status === 'PAID'
        ? `<span>${th('orders.payoutAmount', { amount: formatPrice(order.payout.amount, order.currency), commission: formatPrice(order.payout.commission, order.currency) })}</span>`
        : `<span style="color:var(--mp-danger)">${th('orders.payoutFailed')}</span>`}</div>${(order.payout.reversed ?? 0) > 0
        ? `<span style="color:var(--mp-danger);text-align:end">${th('orders.payoutReversed', { amount: formatPrice(order.payout.reversed ?? 0, order.currency) })}</span>` : ''}` : '';
    return `<article class="${ui.card} ${ui.pad} ${ui.stack}" data-order-card="${escapeHtml(order._id)}">
      <div class="${ui.spread}"><strong style="display:flex;align-items:center;gap:8px">${icon('receipt')} ${th('orders.number', { number: order.number })}</strong><span class="${ui.muted}">${escapeHtml(formatDate(order.paidAt ?? order.createdAt, { dateStyle: 'medium' }))}</span></div>
      ${order.role === 'SELLER' ? `<span class="${ui.muted}">${th('orders.buyer', { name: order.buyerName || t('common.member') })}</span>` : ''}
      ${items}
      <hr class="${ui.divider}"/>
      <div class="${ui.spread}"><span class="${ui.muted}">${th('cart.shipping')}</span><span>${order.shipping > 0 ? money(order.shipping) : th('cart.freeShipping')}</span></div>
      <div class="${ui.spread}"><strong>${th('cart.total')}</strong><strong>${money(order.total)}</strong></div>
      ${order.refunded > 0 ? `<div class="${ui.spread}"><span class="${ui.muted}">${th('orders.refunded')}</span><span>${money(order.refunded)}</span></div>` : ''}
      ${payout}
      ${address.length ? `<div class="${ui.dialog}"><strong>${th(order.role === 'SELLER' ? 'orders.shipTo' : 'orders.shippingTo')}</strong><span class="${ui.muted}" style="white-space:pre-line">${escapeHtml(address.join('\n'))}</span></div>` : ''}
      ${orderProgress(order)}
    </article>`;
  }

  // ───────────────────────────── Saved ─────────────────────────────

  private async showSaved() {
    const data = await api<{ listings: ListingSummary[] }>('/api/favorites?expand=1');
    const panel = this.$('[data-panel]');
    if (!panel) return;
    panel.innerHTML = `<div data-saved-searches></div><div data-saved-listings></div>`;
    const searches = this.$('[data-saved-searches]') as HTMLElement, listings = this.$('[data-saved-listings]') as HTMLElement;
    void showSavedSearches(searches, (message, tone) => this.setStatus(message, tone), this.me.marketplace?.defaultCurrency ?? '').catch(() => undefined);
    if (!data.listings.length) { listings.innerHTML = `<div class="${ui.card}">${emptyState(t('saved.emptyTitle'), th('saved.emptyMessage'), 'heart')}</div>`; return; }
    const saved = new Set(data.listings.map((item) => item._id));
    listings.innerHTML = `<div class="${ui.sectionHead}"><h2 class="${ui.sectionTitle}">${icon('heart')} ${th('saved.items')}</h2></div><div class="${ui.grid}" data-saved-grid>${data.listings.map((item) => listingTile(item, { saved: true })).join('')}</div>`;
    const grid = this.$('[data-saved-grid]') as HTMLElement;
    bindTiles(grid, saved, (message) => this.setStatus(message, 'error'), (id) => {
      grid.querySelector(`[data-heart="${CSS.escape(id)}"]`)?.closest(`.${ui.tile}`)?.remove();
      if (!grid.children.length) void this.showSaved();
    });
  }

  private async showNotifications() {
    const data = await api<{ notifications: Array<{ _id: string; title?: string; message?: string; kind?: string; listingTitle?: string; reason?: string; amount?: string; search?: string; listingId?: string; createdAt?: string; read?: boolean }>; unread: number }>('/api/notifications');
    const panel = this.$('[data-panel]');
    const count = this.$('[data-tab-count="notifications"]');
    if (count) count.textContent = data.unread ? formatNumber(data.unread) : '';
    if (!panel) return;
    if (!data.notifications.length) { panel.innerHTML = `<div class="${ui.card}">${emptyState(t('updates.emptyTitle'), th('updates.emptyMessage'), 'bell')}</div>`; return; }
    // Updates saved with their kind are written in the current language; older ones keep their stored text.
    const text = (item: (typeof data.notifications)[number]) => (isSellerUpdateKind(item.kind)
      ? sellerUpdateText({ kind: item.kind, listingTitle: item.listingTitle, reason: item.reason, amount: item.amount, search: item.search }, t)
      : { title: item.title || t('updates.defaultTitle'), message: item.message ?? '' });
    panel.innerHTML = `<div class="${ui.card}">${data.notifications.map((item) => { const { title, message } = text(item); return `<article class="${ui.notice}" data-read="${item.read === true}"><span class="${ui.noticeIcon}">${icon('bell')}</span><div class="${ui.stackSm}" style="gap:2px;flex:1;min-width:0"><div class="${ui.spread}"><strong>${escapeHtml(title)}</strong><span class="${ui.muted}">${escapeHtml(timeAgo(item.createdAt))}</span></div><p class="${ui.muted}" style="font-size:.92em">${escapeHtml(message)}</p>${item.listingId ? `<a href="${escapeHtml(listingUrl(item.listingId))}" data-nav style="font-size:.9em">${th('updates.viewListing')}</a>` : ''}</div>${item.read ? '' : `<span class="${ui.dot}" aria-label="${th('common.unread')}"></span>`}</article>`; }).join('')}</div>`;
    panel.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); go(link.getAttribute('href') ?? PAGES.browse); }));
    if (data.unread) {
      try { await api('/api/notifications', { method: 'PATCH' }); if (count) count.textContent = ''; } catch { /* keep the updates visible; they can be marked read next time */ }
    }
  }
}

export default MarketplaceAccountWidget;
