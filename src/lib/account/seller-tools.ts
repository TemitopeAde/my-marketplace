/**
 * Seller tools on the account's Selling tab: away mode, discount codes and listing import. Each
 * is a collapsible card that loads what it needs when opened.
 */
import ui from '../marketplace-ui.module.css';
import { confirmDialog } from '../confirm-dialog';
import { ApiClientError, api, errorMessage, escapeHtml, loadCategories } from '../site-client';
import { icon, type IconName } from '../icons';
import { formatDate, formatNumber, getLocale, t, th, type MessageKey } from '../i18n';
import { MAX_IMPORT_ROWS, csvDelimiter, decodeCsv, parseCsv, rowsToListings, templateCsv, type ImportRow } from './csv-import';

type Status = (message: string, tone?: 'error' | 'success') => void;
interface DiscountCodeView { _id: string; code: string; percentOff: number; maxUses: number; uses: number; active: boolean; expiresAt: string | null }

const AWAY_MESSAGE_MAX = 200;
const MAX_PERCENT_OFF = 90;

const tool = (name: string, iconName: IconName, title: MessageKey, hint: MessageKey) => `<details class="${ui.card}" data-tool="${name}" style="margin-bottom:12px">
  <summary class="${ui.pad}" style="cursor:pointer;display:flex;align-items:center;gap:10px;list-style:none">
    <span class="${ui.noticeIcon}">${icon(iconName)}</span>
    <span class="${ui.stackSm}" style="gap:2px;flex:1"><strong>${th(title)}</strong><span class="${ui.muted}" style="font-size:.9em">${th(hint)}</span></span>
    <span data-tool-badge></span>
  </summary>
  <div class="${ui.pad} ${ui.stack}" style="padding-top:0" data-tool-body><div class="${ui.skeleton}" style="height:40px"></div></div>
</details>`;

/** The tool cards. Discount codes only apply when the marketplace takes payments. */
export function sellerToolsHtml(options: { discounts: boolean }): string {
  return `<div data-seller-tools>
    ${tool('away', 'calendar', 'away.title', 'away.hint')}
    ${options.discounts ? tool('discounts', 'tag', 'discount.title', 'discount.hint') : ''}
    ${tool('import', 'upload', 'import.title', 'import.hint')}
  </div>`;
}

// ─────────────────────────── Away mode ───────────────────────────

async function showAway(body: HTMLElement, badge: HTMLElement, setStatus: Status) {
  const settings = await api<{ away: boolean; awayMessage: string }>('/api/seller-settings');
  const draw = (away: boolean, message: string) => {
    badge.innerHTML = away ? `<span class="${ui.pill} ${ui.pillPending}">${th('away.on')}</span>` : '';
    body.innerHTML = `<form class="${ui.stack}" data-away-form>
      <label class="${ui.row}" style="gap:8px"><input type="checkbox" name="away" ${away ? 'checked' : ''}/>${th('away.toggle')}</label>
      <label class="${ui.field}">${th('away.message')}<textarea class="${ui.textarea}" name="awayMessage" maxlength="${AWAY_MESSAGE_MAX}" rows="2" placeholder="${th('away.messagePlaceholder')}">${escapeHtml(message)}</textarea><span class="${ui.hint}">${th('away.effect')}</span></label>
      <div><button type="submit" class="${ui.btn} ${ui.primary} ${ui.small}">${th('common.save')}</button></div>
    </form>`;
    body.querySelector<HTMLFormElement>('[data-away-form]')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget as HTMLFormElement, button = form.querySelector('button') as HTMLButtonElement;
      button.disabled = true;
      try {
        const saved = await api<{ away: boolean; awayMessage: string }>('/api/seller-settings', { method: 'PATCH', body: {
          away: (form.elements.namedItem('away') as HTMLInputElement).checked, awayMessage: (form.elements.namedItem('awayMessage') as HTMLTextAreaElement).value,
        } });
        draw(saved.away, saved.awayMessage);
        setStatus(t(saved.away ? 'away.savedOn' : 'away.savedOff'), 'success');
      } catch (error) { setStatus(errorMessage(error), 'error'); button.disabled = false; }
    });
  };
  draw(settings.away, settings.awayMessage);
}

// ───────────────────────── Discount codes ─────────────────────────

function codeRow(code: DiscountCodeView): string {
  const uses = code.maxUses ? t('discount.usesOf', { uses: formatNumber(code.uses), max: formatNumber(code.maxUses) }) : t('discount.uses', { count: code.uses });
  const expired = code.expiresAt && new Date(code.expiresAt).getTime() < Date.now();
  const used = code.maxUses > 0 && code.uses >= code.maxUses;
  const state = !code.active ? `<span class="${ui.pill} ${ui.pillSold}">${th('discount.paused')}</span>`
    : expired ? `<span class="${ui.pill} ${ui.pillRejected}">${th('discount.expired')}</span>`
      : used ? `<span class="${ui.pill} ${ui.pillSold}">${th('discount.usedUp')}</span>`
        : `<span class="${ui.pill} ${ui.pillActive}">${th('pill.active')}</span>`;
  return `<div class="${ui.spread}" data-code-row="${escapeHtml(code._id)}" style="padding-block:6px;border-bottom:1px solid var(--mp-border)">
    <span class="${ui.stackSm}" style="gap:2px"><strong style="font-family:monospace;letter-spacing:.04em">${escapeHtml(code.code)}</strong>
      <span class="${ui.muted}" style="font-size:.9em">${th('discount.percentOff', { percent: formatNumber(code.percentOff) })} · ${escapeHtml(uses)}${code.expiresAt ? ` · ${th('discount.endsOn', { date: formatDate(code.expiresAt, { dateStyle: 'medium', timeZone: 'UTC' }) })}` : ''}</span></span>
    <span class="${ui.row}">${state}
      <button type="button" class="${ui.btn} ${ui.small}" data-code-toggle="${escapeHtml(code._id)}" data-active="${code.active}">${th(code.active ? 'discount.pause' : 'discount.resume')}</button>
      <button type="button" class="${ui.btn} ${ui.small} ${ui.danger}" data-code-delete="${escapeHtml(code._id)}" aria-label="${th('discount.delete', { code: code.code })}">${icon('trash')}</button></span>
  </div>`;
}

async function showDiscounts(body: HTMLElement, badge: HTMLElement, setStatus: Status) {
  let codes = (await api<{ codes: DiscountCodeView[] }>('/api/discount-codes')).codes;
  const draw = () => {
    const live = codes.filter((code) => code.active).length;
    badge.innerHTML = live ? `<span class="${ui.pill} ${ui.pillActive}">${th('discount.activeCount', { count: live })}</span>` : '';
    body.innerHTML = `${codes.length ? `<div data-code-list>${codes.map(codeRow).join('')}</div>` : `<span class="${ui.muted}">${th('discount.none')}</span>`}
      <form class="${ui.stackSm}" data-code-form>
        <strong>${th('discount.new')}</strong>
        <div class="${ui.formGrid}">
          <label class="${ui.field}">${th('discount.code')}<input class="${ui.input}" name="code" required minlength="3" maxlength="20" pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{2,19}" placeholder="${th('discount.codePlaceholder')}" style="text-transform:uppercase"/></label>
          <label class="${ui.field}">${th('discount.percent')}<input class="${ui.input}" name="percentOff" type="number" required min="1" max="${MAX_PERCENT_OFF}" step="1" inputmode="numeric"/></label>
        </div>
        <div class="${ui.formGrid}">
          <label class="${ui.field}">${th('discount.maxUses')}<input class="${ui.input}" name="maxUses" type="number" min="0" step="1" inputmode="numeric" placeholder="${th('discount.unlimited')}"/></label>
          <label class="${ui.field}">${th('discount.expires')}<input class="${ui.input}" name="expiresAt" type="date"/></label>
        </div>
        <span class="${ui.hint}">${th('discount.rules', { max: MAX_PERCENT_OFF })}</span>
        <div><button type="submit" class="${ui.btn} ${ui.primary} ${ui.small}">${icon('plus')}${th('discount.create')}</button></div>
      </form>`;
    body.querySelector<HTMLFormElement>('[data-code-form]')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget as HTMLFormElement, data = new FormData(form), button = form.querySelector('button[type="submit"]') as HTMLButtonElement;
      button.disabled = true;
      try {
        const { code } = await api<{ code: DiscountCodeView }>('/api/discount-codes', { method: 'POST', body: {
          code: String(data.get('code') ?? ''), percentOff: Number(data.get('percentOff')), maxUses: data.get('maxUses') ? Number(data.get('maxUses')) : 0, expiresAt: String(data.get('expiresAt') ?? '') || null,
        } });
        codes = [code, ...codes];
        draw();
        setStatus(t('discount.created', { code: code.code }), 'success');
      } catch (error) { setStatus(errorMessage(error), 'error'); button.disabled = false; }
    });
    body.querySelectorAll<HTMLButtonElement>('[data-code-toggle]').forEach((button) => button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        const { code } = await api<{ code: DiscountCodeView }>('/api/discount-codes', { method: 'PATCH', body: { id: button.dataset.codeToggle, active: button.dataset.active !== 'true' } });
        codes = codes.map((entry) => (entry._id === code._id ? code : entry));
        draw();
      } catch (error) { setStatus(errorMessage(error), 'error'); button.disabled = false; }
    }));
    body.querySelectorAll<HTMLButtonElement>('[data-code-delete]').forEach((button) => button.addEventListener('click', async () => {
      const code = codes.find((entry) => entry._id === button.dataset.codeDelete);
      if (!code) return;
      const confirmed = await confirmDialog(body.closest('[data-widget-root]') ?? body, { title: t('discount.deleteTitle'), message: t('discount.deleteMessage', { code: code.code }), confirmLabel: t('common.delete') });
      if (!confirmed) return;
      button.disabled = true;
      try {
        await api(`/api/discount-codes?id=${encodeURIComponent(code._id)}`, { method: 'DELETE' });
        codes = codes.filter((entry) => entry._id !== code._id);
        draw();
      } catch (error) { setStatus(errorMessage(error), 'error'); button.disabled = false; }
    }));
  };
  draw();
}

// ───────────────────────────── Import ─────────────────────────────

function showImport(body: HTMLElement, setStatus: Status, onImported: () => void) {
  body.innerHTML = `<div class="${ui.stackSm}">
      <span class="${ui.muted}">${th('import.steps', { max: MAX_IMPORT_ROWS })}</span>
      <span class="${ui.hint}">${th('import.columns')}</span>
    </div>
    <div class="${ui.row}">
      <button type="button" class="${ui.btn} ${ui.small}" data-import-template>${icon('receipt')}${th('import.template')}</button>
      <button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-import-choose>${icon('upload')}${th('import.choose')}</button>
      <input type="file" accept=".csv,text/csv" data-import-file hidden/>
    </div>
    <div class="${ui.stackSm}" data-import-result aria-live="polite"></div>`;
  body.querySelector('[data-import-template]')?.addEventListener('click', async () => {
    const url = URL.createObjectURL(new Blob([templateCsv(await loadCategories().catch(() => []))], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'listings-template.csv';
    document.body.append(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const input = body.querySelector<HTMLInputElement>('[data-import-file]') as HTMLInputElement, choose = body.querySelector<HTMLButtonElement>('[data-import-choose]') as HTMLButtonElement;
  const result = body.querySelector<HTMLElement>('[data-import-result]') as HTMLElement;
  const problems = (list: ImportRow[]) => `<ul class="${ui.muted}" style="margin:0;padding-inline-start:20px">${list.map((row) => `<li>${th('import.rowError', { line: row.line, title: row.title || '—', error: row.error })}</li>`).join('')}</ul>`;

  const importFile = async (file: File) => {
    result.innerHTML = '';
    const text = decodeCsv(await file.arrayBuffer(), getLocale());
    const rows = rowsToListings(parseCsv(text), await loadCategories().catch(() => []), csvDelimiter(text) === ';');
    const valid = rows.filter((row) => row.input), failed = rows.filter((row) => !row.input);
    if (!valid.length) {
      result.innerHTML = `<strong style="color:var(--mp-danger)">${th('import.nothing')}</strong>${problems(failed)}`;
      return;
    }
    const confirmed = await confirmDialog(body.closest('[data-widget-root]') ?? body, {
      title: t('import.confirmTitle'), message: t('import.confirmMessage', { count: valid.length, skipped: failed.length }), confirmLabel: t('import.start', { count: valid.length }),
    });
    if (!confirmed) return;
    let created = 0;
    for (const [index, row] of valid.entries()) {
      result.innerHTML = `<span>${th('import.progress', { done: index, total: valid.length })}</span>`;
      try { await api('/api/listings', { method: 'POST', body: row.input }); created++; }
      catch (error) {
        const message = errorMessage(error);
        failed.push({ ...row, error: message });
        // Signed out, not allowed to sell, or the plan is full: the remaining rows would fail the same way.
        if (error instanceof ApiClientError && [401, 403, 409].includes(error.status)) {
          failed.push(...valid.slice(index + 1).map((rest) => ({ ...rest, error: message })));
          break;
        }
      }
    }
    failed.sort((a, b) => a.line - b.line);
    result.innerHTML = `<strong>${th('import.done', { count: created })}</strong>${failed.length ? `<span style="color:var(--mp-danger)">${th('import.failed', { count: failed.length })}</span>${problems(failed)}` : ''}`;
    setStatus(t('import.done', { count: created }), created ? 'success' : 'error');
    if (created) onImported();
  };

  choose.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    // One import at a time: a second one alongside would create listings twice.
    if (!file || choose.disabled) return;
    choose.disabled = true;
    try { await importFile(file); }
    catch (error) { result.innerHTML = `<span style="color:var(--mp-danger)">${escapeHtml(errorMessage(error))}</span>`; }
    finally { choose.disabled = false; }
  });
}

/** Wires the tool cards: each loads when first opened. */
export function bindSellerTools(root: HTMLElement, setStatus: Status, onImported: () => void): void {
  root.querySelectorAll<HTMLDetailsElement>('[data-tool]').forEach((details) => details.addEventListener('toggle', () => {
    if (!details.open || details.dataset.loaded) return;
    details.dataset.loaded = 'true';
    const body = details.querySelector<HTMLElement>('[data-tool-body]') as HTMLElement, badge = details.querySelector<HTMLElement>('[data-tool-badge]') as HTMLElement;
    const fail = (error: unknown) => { body.innerHTML = `<span style="color:var(--mp-danger)">${escapeHtml(errorMessage(error))}</span>`; delete details.dataset.loaded; };
    if (details.dataset.tool === 'away') showAway(body, badge, setStatus).catch(fail);
    else if (details.dataset.tool === 'discounts') showDiscounts(body, badge, setStatus).catch(fail);
    else showImport(body, setStatus, onImported);
  }));
}
