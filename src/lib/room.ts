/**
 * Browsers built on Android's web view, such as DuckDuckGo, can push the page
 * down to make room for their address bar without telling it, so the lowest
 * part of the page is off the screen. There, the last things on every panel
 * get some extra room under them (--low in index.css).
 *
 * The address bar also slides away, and then that room is only a gap. The page
 * never hears about it either, but a touch says where the page begins on the
 * screen, and so whether its end still fits, and how far it is from the end of
 * the screen.
 */

/** Phones draw their own buttons under the page, so a page that fits never comes this close to going over. */
const SLACK = 8;
/** No address bar is taller than this. Anything else isn't a page's top. */
const TALLEST_TOP = 240;
/** A finger that moved this far down was dragging, and the address bar comes back behind it. */
const DRAG = 12;
/** With less of the screen than this left for the page, there's a keyboard over the rest. */
const KEYBOARD = 0.65;

type Point = Pick<Touch, 'screenY' | 'clientY'>;

/** Follows one touch after another, and says after each whether the page runs off the bottom of the screen. */
export class PageEnd {
  private readonly screenHeight: number;
  /** The lowest this page has begun, which is with the whole address bar over it. */
  private lowest = 0;
  private from = 0;
  /** Where it began last. */
  private top = 0;
  /** The last drag went down, so the bar is there or on its way. It's there when a page opens. */
  private barIsBack = true;

  constructor(screenHeight: number) {
    this.screenHeight = screenHeight;
  }

  start(point: Point): void {
    this.from = point.screenY;
    this.topOf(point);
  }

  /** Null when this browser gives no sensible answer. */
  isCutOff(point: Point, pageHeight: number): boolean | null {
    const top = this.topOf(point);
    if (top === null) return null;
    // The bar only finishes coming back once the finger is gone, so a drag down counts as if it had.
    const moved = point.screenY - this.from;
    if (Math.abs(moved) > DRAG) this.barIsBack = moved > 0;
    return this.goesOver(moved > DRAG ? this.lowest : top, pageHeight);
  }

  /**
   * The browser changed the page's height, which it does some time after the bar has moved. False when the page fits
   * even with the whole bar over it, and null when it's tall and the bar is away.
   */
  isCutOffNow(pageHeight: number): boolean | null {
    if (this.lowest === 0) return null;
    if (!this.goesOver(this.lowest, pageHeight)) return false;
    return this.barIsBack ? true : null;
  }

  /** The page stopped scrolling, as it does under the full map, and that brings the bar back without a drag. */
  stopped(): void {
    this.barIsBack = true;
  }

  /** How far above the end of the screen a page this tall ends. The phone's own buttons are there. */
  spare = (pageHeight: number) => Math.max(0, Math.round(this.screenHeight - this.top - pageHeight));

  private goesOver = (top: number, pageHeight: number) => top + pageHeight > this.screenHeight + SLACK;

  private topOf({ screenY, clientY }: Point): number | null {
    const top = screenY - clientY;
    if (!(top > 0 && top < TALLEST_TOP)) return null;
    this.lowest = Math.max(this.lowest, top);
    this.top = top;
    return top;
  }
}

function inWebView(): boolean {
  const { userAgentData } = navigator as { userAgentData?: { brands: { brand: string }[] } };
  return /DuckDuckGo|; wv\)/.test(navigator.userAgent) || (userAgentData?.brands.some((b) => /DuckDuckGo|WebView/.test(b.brand)) ?? false);
}

/** Keeps the extra room there for as long as it's needed. */
export function keepRoom(): void {
  if (!inWebView()) return;
  const page = document.documentElement;
  let end = new PageEnd(screen.height);
  let height = screen.height;
  /** "cut" is null while nobody has touched the page yet, and then there's room to be safe. */
  const show = (cut: boolean | null) => {
    page.classList.toggle('web-view', cut !== false);
    page.classList.toggle('page-fits', cut === false);
    if (cut === false) page.style.setProperty('--spare', `${end.spare(innerHeight)}px`);
  };
  show(null);
  const isFull = () => document.querySelector('.app-map') !== null;
  let soon: ReturnType<typeof setTimeout> | undefined;
  addEventListener('touchstart', (e: TouchEvent) => e.touches.length === 1 && end.start(e.touches[0]), { passive: true, capture: true });
  addEventListener(
    'touchend',
    (e: TouchEvent) => {
      if (e.touches.length > 0 || (visualViewport?.scale ?? 1) !== 1) return;
      const cut = end.isCutOff(e.changedTouches[0], innerHeight);
      if (cut === null) return;
      // A sheet doesn't shrink while someone is reading it, unless it's sure to fit. It does make room.
      if (!cut && end.isCutOffNow(innerHeight) !== false && document.querySelector('dialog[open]')) return;
      const wasFull = isFull();
      clearTimeout(soon);
      // After the tap, so that nothing moves away from under the finger.
      soon = setTimeout(() => {
        if (!wasFull && isFull()) end.stopped();
        show(cut || (!wasFull && isFull() && end.isCutOffNow(innerHeight) === true));
      }, 60);
    },
    { passive: true, capture: true },
  );
  // When the browser makes the page shorter at last, the room goes in the same moment, so everything stays where it
  // is. A page that shrinks a lot has a keyboard over it, and that says nothing.
  addEventListener('resize', () => {
    if (screen.height !== height) {
      // Held the other way, the page begins and ends somewhere else.
      height = screen.height;
      end = new PageEnd(height);
      clearTimeout(soon);
      show(null);
      return;
    }
    const cut = innerHeight > screen.height * KEYBOARD ? end.isCutOffNow(innerHeight) : null;
    if (cut === null) return;
    clearTimeout(soon);
    show(cut);
  });
}
