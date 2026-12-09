import ui from './marketplace-ui.module.css';
import { applyLanguageTo, t } from './i18n';

export type ConfirmOptions = {
  title: string;
  message: string;
  /** Text of the confirming button, e.g. "Delete listing". */
  confirmLabel: string;
  cancelLabel?: string;
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);

/**
 * Modal confirmation for destructive actions in the site widgets, built on the native <dialog>
 * (focus trap, Esc to cancel, top layer). Pass the widget's root section as `host`: the dialog is
 * mounted inside it so it inherits the widget's --mp-* theme variables and font.
 * Resolves true only when the visitor confirms.
 */
export function confirmDialog(host: Element, { title, message, confirmLabel, cancelLabel = t('common.cancel') }: ConfirmOptions): Promise<boolean> {
  const dialog = document.createElement('dialog');
  applyLanguageTo(dialog);
  dialog.className = ui.confirmDialog;
  dialog.setAttribute('aria-labelledby', 'mp-confirm-title');
  dialog.setAttribute('aria-describedby', 'mp-confirm-message');
  dialog.innerHTML = `<form method="dialog" class="${ui.confirmBody}">
    <span class="${ui.confirmIcon}" aria-hidden="true">!</span>
    <div>
      <h2 class="${ui.confirmTitle}" id="mp-confirm-title">${escapeHtml(title)}</h2>
      <p class="${ui.muted}" id="mp-confirm-message">${escapeHtml(message)}</p>
    </div>
    <div class="${ui.confirmActions}">
      <button type="submit" class="${ui.btn}" value="cancel" autofocus>${escapeHtml(cancelLabel)}</button>
      <button type="submit" class="${ui.btn} ${ui.dangerSolid}" value="confirm">${escapeHtml(confirmLabel)}</button>
    </div>
  </form>`;

  return new Promise((resolve) => {
    // Clicking the backdrop (the dialog element itself, outside the form) cancels.
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close('cancel'); });
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'confirm');
      dialog.remove();
    }, { once: true });
    host.appendChild(dialog);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else { dialog.remove(); resolve(window.confirm(`${title}\n\n${message}`)); }
  });
}
