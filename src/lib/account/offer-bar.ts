/**
 * The price offer on a listing, between one buyer and its seller: shown above a conversation and
 * on the listing page. It shows the open offer (or accepted price) and the moves the viewer can
 * make, or a form to make an offer when there's none.
 */
import ui from '../marketplace-ui.module.css';
import { api, errorMessage, escapeHtml, formatPrice, go, listingUrl } from '../site-client';
import { icon } from '../icons';
import { formatDate, t, th } from '../i18n';
import { OFFER_RESPONSE_HOURS, type OfferAction, type OfferView } from '../offers';
import type { CartResponse } from '../commerce';

export interface OfferBarOptions {
  /** Which offers: those in a conversation, or the buyer's on a listing. */
  query: { conversationId: string } | { listingId: string };
  /** For the "make an offer" form: the listing, its currency, and whether the viewer may offer now. */
  listingId: string; currency: string; canOffer: boolean;
  /** The other member's name, for the texts. */
  otherName: string;
  setStatus: (message: string, tone?: 'error' | 'success') => void;
  /** Called after any change, e.g. to reload the conversation's messages. */
  onChange?: (offer: OfferView, cart: CartResponse | null) => void;
  /** "Buy at this price": by default, opens the listing. */
  onBuy?: (offer: OfferView) => void;
}

const when = (value: string | null) => (value ? formatDate(value, { dateStyle: 'medium', timeStyle: 'short' }) : '');

function amountForm(name: string, label: string, submit: string, hidden: boolean): string {
  return `<form class="${ui.row}" data-offer-form="${name}" style="align-items:flex-end" ${hidden ? 'hidden' : ''}>
    <label class="${ui.field}" style="flex:1;min-width:140px">${escapeHtml(label)}<input class="${ui.input}" name="amount" type="number" inputmode="decimal" min="0" step="any" required/></label>
    <button type="submit" class="${ui.btn} ${ui.primary}">${escapeHtml(submit)}</button>
    ${name === 'counter' ? `<button type="button" class="${ui.btn} ${ui.ghost}" data-offer-cancel>${th('common.cancel')}</button>` : ''}
  </form>`;
}

function render(offer: OfferView | null, options: OfferBarOptions): string {
  const name = options.otherName || t('common.member');
  if (!offer || (offer.status !== 'PENDING' && offer.status !== 'ACCEPTED')) {
    if (!options.canOffer) return '';
    return `<div class="${ui.stackSm}">
      <button type="button" class="${ui.btn}" data-offer-open>${icon('tag')}${th('offer.make')}</button>
      <div class="${ui.stackSm}" data-offer-make hidden>
        ${amountForm('make', t('offer.amountLabel', { currency: options.currency }), t('offer.send'), false)}
        <span class="${ui.hint}">${th('offer.hint', { count: OFFER_RESPONSE_HOURS })}</span>
      </div>
    </div>`;
  }
  const amount = formatPrice(offer.amount, offer.currency);
  if (offer.status === 'ACCEPTED') {
    const until = when(offer.acceptedUntil);
    return offer.role === 'BUYER'
      ? `<div class="${ui.spread}"><span>${icon('check')} ${th('offer.acceptedBuyer', { amount, date: until })}</span><button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-offer-buy>${th('offer.buyNow')}</button></div>`
      : `<span>${icon('check')} ${th('offer.acceptedSeller', { amount, name, date: until })}</span>`;
  }
  if (offer.myTurn) {
    return `<div class="${ui.stackSm}">
      <div class="${ui.spread}"><strong>${icon('tag')} ${th('offer.theirOffer', { name, amount })}</strong><span class="${ui.muted}">${th('offer.respondBy', { date: when(offer.respondBy) })}</span></div>
      <div class="${ui.row}">
        <button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-offer-action="ACCEPT">${th('offer.accept')}</button>
        <button type="button" class="${ui.btn} ${ui.small}" data-offer-counter>${th('offer.counter')}</button>
        <button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-offer-action="DECLINE">${th('offer.decline')}</button>
      </div>
      ${amountForm('counter', t('offer.counterLabel', { currency: offer.currency }), t('offer.sendCounter'), true)}
    </div>`;
  }
  return `<div class="${ui.spread}">
    <span class="${ui.stackSm}" style="gap:2px"><strong>${icon('tag')} ${th('offer.yourOffer', { amount })}</strong><span class="${ui.muted}">${th('offer.waiting', { name, date: when(offer.respondBy) })}</span></span>
    <button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-offer-action="WITHDRAW">${th('offer.withdraw')}</button>
  </div>`;
}

/** Loads and shows the offer in `host`, keeping it up to date after each move. */
export async function mountOfferBar(host: HTMLElement, options: OfferBarOptions): Promise<void> {
  const params = new URLSearchParams(options.query as Record<string, string>);
  let offers: OfferView[] = [];
  try { offers = (await api<{ offers: OfferView[] }>(`/api/offers?${params}`)).offers; } catch { /* show the form, or nothing */ }
  const draw = (offer: OfferView | null) => {
    const html = render(offer, options);
    host.innerHTML = html ? `<div class="${ui.card} ${ui.pad}" style="padding-block:10px" data-offer-card>${html}</div>` : '';
    host.hidden = !html;
    wire(offer);
  };
  const changed = (offer: OfferView, cart: CartResponse | null, message: string) => {
    offers = [offer, ...offers.filter((entry) => entry._id !== offer._id)];
    draw(offer);
    options.setStatus(message, 'success');
    options.onChange?.(offer, cart);
  };
  const busy = (on: boolean) => host.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input').forEach((control) => { control.disabled = on; });
  const act = async (offer: OfferView, action: OfferAction, amount?: number) => {
    busy(true);
    try {
      const result = await api<{ offer: OfferView; cart: CartResponse | null }>('/api/offers', { method: 'PATCH', body: { offerId: offer._id, action, amount, addToCart: action === 'ACCEPT' && offer.role === 'BUYER' } });
      changed(result.offer, result.cart, t(result.cart ? 'offer.addedToCart' : 'offer.updated'));
    } catch (error) { options.setStatus(errorMessage(error), 'error'); busy(false); }
  };
  const wire = (offer: OfferView | null) => {
    host.querySelector('[data-offer-open]')?.addEventListener('click', (event) => {
      (event.currentTarget as HTMLElement).hidden = true;
      const make = host.querySelector<HTMLElement>('[data-offer-make]');
      if (make) { make.hidden = false; make.querySelector('input')?.focus(); }
    });
    host.querySelector<HTMLFormElement>('[data-offer-form="make"]')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const input = (event.currentTarget as HTMLFormElement).elements.namedItem('amount') as HTMLInputElement;
      busy(true);
      try {
        const result = await api<{ offer: OfferView }>('/api/offers', { method: 'POST', body: { listingId: options.listingId, amount: input.valueAsNumber } });
        changed(result.offer, null, t('offer.sent'));
      } catch (error) { options.setStatus(errorMessage(error), 'error'); busy(false); }
    });
    if (!offer) return;
    host.querySelectorAll<HTMLButtonElement>('[data-offer-action]').forEach((button) => button.addEventListener('click', () => void act(offer, button.dataset.offerAction as OfferAction)));
    host.querySelector('[data-offer-counter]')?.addEventListener('click', () => {
      const form = host.querySelector<HTMLFormElement>('[data-offer-form="counter"]');
      if (form) { form.hidden = false; form.querySelector('input')?.focus(); }
    });
    host.querySelector('[data-offer-cancel]')?.addEventListener('click', () => { const form = host.querySelector<HTMLFormElement>('[data-offer-form="counter"]'); if (form) form.hidden = true; });
    host.querySelector<HTMLFormElement>('[data-offer-form="counter"]')?.addEventListener('submit', (event) => {
      event.preventDefault();
      void act(offer, 'COUNTER', ((event.currentTarget as HTMLFormElement).elements.namedItem('amount') as HTMLInputElement).valueAsNumber);
    });
    host.querySelector('[data-offer-buy]')?.addEventListener('click', () => (options.onBuy ? options.onBuy(offer) : go(listingUrl(offer.listingId))));
  };
  draw(offers.find((offer) => offer.status === 'PENDING' || offer.status === 'ACCEPTED') ?? null);
}
