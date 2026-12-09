/**
 * Turns any thrown value into a message that is safe to show to people, in the marketplace language.
 * Browser and SDK errors such as "Failed to fetch" or "Unexpected token < in JSON" are replaced
 * with plain language; messages our own API wrote for people (validation, permissions) are kept.
 */
import { t } from './i18n';

export const offlineMessage = () => t('error.offline');
export const networkMessage = () => t('error.network');
export const serverMessage = () => t('error.server');
export const busyMessage = () => t('error.busy');
export const signInMessage = () => t('error.signIn');
export const permissionMessage = () => t('error.permission');
export const notFoundMessage = () => t('error.notFound');
export const genericMessage = () => t('error.generic');

const NETWORK_PATTERN = /failed to fetch|networkerror|network request failed|network error|load failed|err_(internet|network|connection)|fetch failed|timed? ?out|aborted|connection (refused|reset|closed)/i;
const TECHNICAL_PATTERN = /typeerror|referenceerror|syntaxerror|undefined|null is not|is not a function|cannot read prop|unexpected (token|end of)|json|stack|applicationerror|wde\d+|internal server|status code|\bhttps?:\/\/|\n/i;

function statusOf(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const candidate = error as { status?: unknown; httpStatus?: unknown; response?: { status?: unknown } };
  for (const value of [candidate.status, candidate.httpStatus, candidate.response?.status]) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return undefined;
}

function messageForStatus(status: number): string | undefined {
  if (status === 0) return isOffline() ? offlineMessage() : networkMessage();
  if (status === 401) return signInMessage();
  if (status === 403) return permissionMessage();
  if (status === 404) return notFoundMessage();
  if (status === 408 || status === 504) return networkMessage();
  if (status === 429) return busyMessage();
  if (status >= 500) return serverMessage();
  return undefined;
}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** True when the error means the request never reached the server (offline, blocked, timed out). */
export function isNetworkError(error: unknown): boolean {
  if (statusOf(error) === 0) return true;
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return NETWORK_PATTERN.test(message);
}

export function friendlyErrorMessage(error: unknown, fallback = genericMessage()): string {
  if (isNetworkError(error)) return isOffline() ? offlineMessage() : networkMessage();

  const status = statusOf(error);
  const message = (error instanceof Error ? error.message : typeof error === 'string' ? error : '').trim();
  const readable = message && message.length <= 200 && !TECHNICAL_PATTERN.test(message);

  // Server errors and rate limits never expose their raw text.
  if (status !== undefined && (status >= 500 || status === 429 || status === 408)) return messageForStatus(status) ?? fallback;
  // Client errors keep the API's own explanation when it is readable ("This seller account is suspended").
  if (readable) return message;
  if (status !== undefined) return messageForStatus(status) ?? fallback;
  return fallback;
}
