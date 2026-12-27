/** A bar at the bottom of the page that appears while the visitor has no internet connection. */
import { applyLanguageTo, t } from '../../../../lib/i18n';
import { loadSiteLanguage } from '../../../../lib/i18n/site';

const ONLINE_NOTICE_MS = 3000;

const config = document.getElementById('marketplace-offline-banner-config');
if (!config || config.dataset.enabled !== 'true') throw new Error('Offline banner is disabled');

async function initializeOfflineBanner() {
  // Load the language now, while online: the translations cannot be fetched once the connection drops.
  await loadSiteLanguage();
  if (document.getElementById('marketplace-offline-banner-host')) return;

  const host = document.createElement('div');
  host.id = 'marketplace-offline-banner-host';
  applyLanguageTo(host);
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; }
      /* Leaves room on the end side for the floating favourites and cart buttons. */
      .bar {
        position: fixed; z-index: 2147483001; inset-inline: 16px 90px; bottom: 20px;
        display: flex; align-items: center; justify-content: center; gap: 10px;
        width: fit-content; max-width: calc(100% - 106px); margin-inline: auto;
        padding: 12px 18px; border-radius: 12px;
        background: #18181b; color: #fafafa; box-shadow: 0 8px 24px #18181b40;
        font: 500 14px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
        transform: translateY(calc(100% + 32px)); opacity: 0; pointer-events: none;
        transition: transform .25s ease, opacity .25s ease, background-color .25s ease;
      }
      .bar[data-visible="true"] { transform: none; opacity: 1; pointer-events: auto; }
      .bar[data-state="online"] { background: #166534; }
      .icon { flex: none; width: 18px; height: 18px; }
      .retry {
        flex: none; margin-inline-start: 4px; padding: 4px 10px; border: 1px solid #fafafa66; border-radius: 8px;
        background: transparent; color: inherit; font: inherit; cursor: pointer;
      }
      .retry:hover { background: #fafafa1a; }
      .retry:focus-visible { outline: 2px solid #fafafa; outline-offset: 2px; }
      .bar[data-state="online"] .retry { display: none; }
      @media (max-width: 520px) {
        .bar { inset-inline: 12px 78px; bottom: 16px; max-width: calc(100% - 90px); padding: 10px 14px; font-size: 13px; }
      }
      @media (prefers-reduced-motion: reduce) { .bar { transition: none; } }
    </style>
    <div class="bar" role="status" aria-live="polite" data-visible="false" data-state="offline">
      <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 20h.01M8.5 16.43a5 5 0 0 1 7 0M5 12.86a10 10 0 0 1 5.17-2.7M19 12.86a10 10 0 0 0-2-1.5M2 8.82a15 15 0 0 1 4.18-2.65M22 8.82a15 15 0 0 0-11.29-3.76M2 2l20 20"/>
      </svg>
      <span class="text"></span>
      <button class="retry" type="button"></button>
    </div>`;

  const bar = root.querySelector<HTMLElement>('.bar')!;
  const text = root.querySelector<HTMLElement>('.text')!;
  const retry = root.querySelector<HTMLButtonElement>('.retry')!;
  retry.textContent = t('offline.retry');
  let hideTimer: number | undefined;
  let wasOffline = false;

  function showOffline() {
    window.clearTimeout(hideTimer);
    wasOffline = true;
    bar.dataset.state = 'offline';
    text.textContent = t('offline.message');
    bar.dataset.visible = 'true';
  }

  function showOnline() {
    if (!wasOffline) return;
    wasOffline = false;
    bar.dataset.state = 'online';
    text.textContent = t('offline.backOnline');
    bar.dataset.visible = 'true';
    hideTimer = window.setTimeout(() => { bar.dataset.visible = 'false'; }, ONLINE_NOTICE_MS);
  }

  retry.addEventListener('click', () => {
    if (navigator.onLine) { window.location.reload(); return; }
    text.textContent = t('offline.stillOffline');
  });
  window.addEventListener('offline', showOffline);
  window.addEventListener('online', showOnline);
  if (!navigator.onLine) showOffline();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => void initializeOfflineBanner(), { once: true });
else void initializeOfflineBanner();
