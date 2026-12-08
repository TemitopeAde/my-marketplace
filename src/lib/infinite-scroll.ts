/** False in browsers without IntersectionObserver, where a "Load more" button must stay visible. */
export const supportsInfiniteScroll = () => typeof IntersectionObserver !== 'undefined';

/**
 * Infinite scrolling for site widgets.
 *
 * Loads the next page when `sentinel` comes within `distance` of the viewport. One page loads at
 * a time, and if a page does not fill the screen the next one follows straight away. After an
 * error, automatic loading pauses until `next()` is called again (for example from a
 * "Load more" button), so a failing request is not retried in a tight loop.
 *
 * `loadPage` resolves to whether more pages remain, or `null` when its result was discarded
 * (a newer search replaced it), which leaves the loader's state unchanged.
 */
export class InfiniteLoader {
  private observer: IntersectionObserver | null = null;
  private loading = false;
  private done = false;
  private paused = false;
  private nearViewport = false;

  constructor(
    private readonly sentinel: HTMLElement,
    private readonly loadPage: () => Promise<boolean | null>,
    private readonly distance = '800px',
  ) {}

  /** Begins watching; `hasMore` says whether a further page exists after what is shown now. */
  start(hasMore: boolean): void {
    this.stop();
    this.done = !hasMore;
    this.paused = false;
    if (!supportsInfiniteScroll()) return; // The fallback button still works.
    this.observer = new IntersectionObserver((entries) => {
      this.nearViewport = entries.some((entry) => entry.isIntersecting);
      if (this.nearViewport && !this.paused) void this.next();
    }, { rootMargin: `0px 0px ${this.distance} 0px` });
    this.observer.observe(this.sentinel);
  }

  /** Call after a fresh first page (new search or filters) replaces the list. */
  reset(hasMore: boolean): void {
    this.done = !hasMore;
    this.paused = false;
    if (this.nearViewport && !this.done) void this.next();
  }

  /** Loads the next page now. Also resumes automatic loading after an error. */
  async next(): Promise<void> {
    this.paused = false;
    if (this.loading || this.done) return;
    this.loading = true;
    try {
      const hasMore = await this.loadPage();
      if (hasMore !== null) this.done = !hasMore;
    } catch {
      this.paused = true;
    } finally {
      this.loading = false;
    }
    // The new page may not have pushed the sentinel out of view; keep filling the screen.
    if (!this.done && !this.paused && this.nearViewport) requestAnimationFrame(() => void this.next());
  }

  get hasMore(): boolean { return !this.done; }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.nearViewport = false;
  }
}
