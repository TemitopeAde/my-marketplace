import { location } from '@wix/site-location';
import { api } from './site-client';

/**
 * Listing impressions and clicks, for seller and site-owner stats.
 *
 * An impression is a listing tile at least half visible on screen, counted once per listing per
 * page visit. A click is a click on a tile. Events are batched and sent every few seconds, and
 * straight away when the visitor clicks through, switches tab, or leaves.
 */

const FLUSH_DELAY_MS = 4000;
const BATCH_LIMIT = 100;

const seen = new Set<string>();
const pendingImpressions: string[] = [];
const pendingClicks: string[] = [];
let timer = 0;
let observer: IntersectionObserver | null = null;
let listening = false;

function flush(): void {
  window.clearTimeout(timer);
  timer = 0;
  if (!pendingImpressions.length && !pendingClicks.length) return;
  const body = { impressions: pendingImpressions.splice(0, BATCH_LIMIT), clicks: pendingClicks.splice(0, BATCH_LIMIT) };
  void api('/api/track', { method: 'POST', body }).catch(() => { /* stats are best effort */ });
  if (pendingImpressions.length || pendingClicks.length) schedule();
}

function schedule(): void {
  if (!timer) timer = window.setTimeout(flush, FLUSH_DELAY_MS);
}

function listen(): void {
  if (listening) return;
  listening = true;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);
  // A new page visit may show the same listings again; count them again there.
  void location.onChange(() => { flush(); seen.clear(); });
}

function impressionObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const element = entry.target as HTMLElement, id = element.dataset.listingId ?? '';
      observer?.unobserve(element);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      pendingImpressions.push(id);
      schedule();
    }
  }, { threshold: 0.5 });
  return observer;
}

/** Starts counting impressions for tiles carrying `data-listing-id`. */
export function observeListingImpressions(elements: Iterable<HTMLElement>): void {
  if (typeof IntersectionObserver === 'undefined') return;
  listen();
  const watcher = impressionObserver();
  for (const element of elements) if (element.dataset.listingId) watcher.observe(element);
}

/** Records a click and sends it before the visitor navigates away. */
export function trackListingClick(id: string): void {
  if (!id) return;
  listen();
  pendingClicks.push(id);
  flush();
}
