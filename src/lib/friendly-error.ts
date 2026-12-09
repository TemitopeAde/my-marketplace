/**
 * Turns any thrown value into a message that is safe to show to people.
 * Browser and SDK errors such as "Failed to fetch" or "Unexpected token < in JSON" are replaced
 * with plain language; messages our own API wrote for people (validation, permissions) are kept.
 */

export const OFFLINE_MESSAGE = 'You appear to be offline. Check your internet connection and try again.';
export const NETWORK_MESSAGE = 'We couldn’t reach the marketplace. Check your connection and try again.';
export const SERVER_MESSAGE = 'Something went wrong on our side. Please try again in a moment.';
export const BUSY_MESSAGE = 'There are too many requests right now. Please wait a moment and try again.';
export const SIGN_IN_MESSAGE = 'Please sign in to continue.';
export const PERMISSION_MESSAGE = 'You don’t have permission to do that.';
export const NOT_FOUND_MESSAGE = 'We couldn’t find what you were looking for. It may have been removed.';
export const GENERIC_MESSAGE = 'Something went wrong. Please try again.';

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
  if (status === 0) return isOffline() ? OFFLINE_MESSAGE : NETWORK_MESSAGE;
  if (status === 401) return SIGN_IN_MESSAGE;
  if (status === 403) return PERMISSION_MESSAGE;
  if (status === 404) return NOT_FOUND_MESSAGE;
  if (status === 408 || status === 504) return NETWORK_MESSAGE;
  if (status === 429) return BUSY_MESSAGE;
  if (status >= 500) return SERVER_MESSAGE;
  return undefined;
}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** True when the error means the request never reached the server (offline, blocked, timed out). */
export function isNetworkError(error: unknown): boolean {
  if (statusOf(error) === 0) return true;
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return NETWORK_PATTERN.test(message);
}

export function friendlyErrorMessage(error: unknown, fallback = GENERIC_MESSAGE): string {
  if (isNetworkError(error)) return isOffline() ? OFFLINE_MESSAGE : NETWORK_MESSAGE;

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
