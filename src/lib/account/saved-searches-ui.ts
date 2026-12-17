/** The member's saved searches on the account's Saved tab: what each looks for, alerts on or off, and a link to its results. */
import ui from '../marketplace-ui.module.css';
import { confirmDialog } from '../confirm-dialog';
import { PAGES, api, conditionLabel, errorMessage, escapeHtml, formatPrice, go, loadCategories, type Category } from '../site-client';
import { icon } from '../icons';
import { t, th } from '../i18n';
import { searchQueryString, type SavedSearchView } from '../saved-searches';

type Status = (message: string, tone?: 'error' | 'success') => void;

/** What a saved search looks for, as short phrases. */
export function searchSummary(search: SavedSearchView, categories: Category[], currency = ''): string[] {
  const { params } = search;
  const category = (slug: string) => categories.find((entry) => entry.slug === slug)?.title ?? slug;
  const price = params.minPrice !== null && params.maxPrice !== null
    ? t('saved.priceRange', { min: formatPrice(params.minPrice, currency), max: formatPrice(params.maxPrice, currency) })
    : params.minPrice !== null ? t('saved.priceFrom', { min: formatPrice(params.minPrice, currency) })
      : params.maxPrice !== null ? t('saved.priceUpTo', { max: formatPrice(params.maxPrice, currency) }) : '';
  return [
    params.search ? `“${params.search}”` : '',
    params.categoryId ? category(params.subcategoryId || params.categoryId) : '',
    params.radiusKm ? t('saved.near', { place: params.place || t('saved.yourArea'), distance: params.radiusKm }) : params.city,
    params.condition ? conditionLabel(params.condition) : '',
    price,
  ].filter(Boolean);
}

/** Renders the saved searches into `host` (nothing when there are none). */
export async function showSavedSearches(host: HTMLElement, setStatus: Status, currency = ''): Promise<void> {
  const [{ searches }, categories] = await Promise.all([api<{ searches: SavedSearchView[] }>('/api/saved-searches'), loadCategories().catch((): Category[] => [])]);
  let list = searches;
  const draw = () => {
    if (!list.length) { host.innerHTML = ''; return; }
    host.innerHTML = `<div class="${ui.sectionHead}"><h2 class="${ui.sectionTitle}">${icon('bookmark')} ${th('saved.searches')}</h2></div>
      <div class="${ui.card}" style="margin-bottom:20px">${list.map((search) => `<div class="${ui.manageRow}" data-search-row="${escapeHtml(search._id)}">
        <span class="${ui.noticeIcon}">${icon('search')}</span>
        <div class="${ui.manageInfo}">
          <strong>${escapeHtml(search.name || t('saved.untitledSearch'))}</strong>
          <span class="${ui.muted}" style="font-size:.9em">${escapeHtml(searchSummary(search, categories, currency).join(' · '))}</span>
          <label class="${ui.row}" style="gap:6px;font-size:.9em"><input type="checkbox" data-search-alerts="${escapeHtml(search._id)}" ${search.alerts ? 'checked' : ''}/>${th('saved.alerts')}</label>
        </div>
        <div class="${ui.manageActions}">
          <button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-search-open="${escapeHtml(search._id)}">${icon('eye')}${th('saved.showResults')}</button>
          <button type="button" class="${ui.btn} ${ui.small} ${ui.danger}" data-search-delete="${escapeHtml(search._id)}" aria-label="${th('saved.deleteSearch')}">${icon('trash')}</button>
        </div>
      </div>`).join('')}</div>`;
    host.querySelectorAll<HTMLButtonElement>('[data-search-open]').forEach((button) => button.addEventListener('click', () => {
      const search = list.find((entry) => entry._id === button.dataset.searchOpen);
      if (search) go(`${PAGES.browse}?${searchQueryString(search.params)}`);
    }));
    host.querySelectorAll<HTMLInputElement>('[data-search-alerts]').forEach((input) => input.addEventListener('change', async () => {
      input.disabled = true;
      try {
        const { search } = await api<{ search: SavedSearchView }>('/api/saved-searches', { method: 'PATCH', body: { id: input.dataset.searchAlerts, alerts: input.checked } });
        list = list.map((entry) => (entry._id === search._id ? search : entry));
        setStatus(t(search.alerts ? 'saved.alertsOn' : 'saved.alertsOff'), 'success');
      } catch (error) { input.checked = !input.checked; setStatus(errorMessage(error), 'error'); }
      finally { input.disabled = false; }
    }));
    host.querySelectorAll<HTMLButtonElement>('[data-search-delete]').forEach((button) => button.addEventListener('click', async () => {
      const confirmed = await confirmDialog(host.closest('[data-widget-root]') ?? host, { title: t('saved.deleteSearch'), message: t('saved.deleteMessage'), confirmLabel: t('common.delete') });
      if (!confirmed) return;
      button.disabled = true;
      try {
        await api(`/api/saved-searches?id=${encodeURIComponent(button.dataset.searchDelete ?? '')}`, { method: 'DELETE' });
        list = list.filter((entry) => entry._id !== button.dataset.searchDelete);
        draw();
      } catch (error) { setStatus(errorMessage(error), 'error'); button.disabled = false; }
    }));
  };
  draw();
}
