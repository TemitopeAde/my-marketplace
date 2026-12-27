/**
 * The address of one of this app's own routes (e.g. '/api/me'), on the server that served this code.
 *
 * The path must stay a parameter: Vite treats `new URL('<literal>', import.meta.url)` as an asset
 * import, and in development rewrites '/api/me' to '<module base>/@fs/api/me', which is a 404.
 */
export function appUrl(path: string): string {
  return new URL(path, import.meta.url).href;
}
