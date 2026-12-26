import * as React from "react";

export const BODY_VIEWPORT_SELECTOR =
  "[data-slot=scroll-area-viewport], [data-native-scroll]";

/** A body with `expandAtEnd={false}`. */
const CONTAINED_BODY_SELECTOR = "[data-slot=drawer-body][data-contain-end]";

/** The part of the drawer's geometry that its bodies go by. */
interface BodyGeometry {
  /** Size of the drawer along the swipe axis. */
  size: number;
  /** Where the bodies end in the drawer, or what follows them on screen. */
  bodyEnd: number;
}

interface BodyScroller {
  viewport: HTMLElement;
  content: HTMLElement;
  reach: HTMLElement;
  /** How far the content scrolls without the extra range. */
  max: number;
}

const REACH_SELECTOR = "[data-slot=drawer-reach]";

function getBodyScroller(reach: HTMLElement): BodyScroller | null {
  const viewport = reach.closest<HTMLElement>(BODY_VIEWPORT_SELECTOR);
  const content = reach.previousElementSibling;
  const wrapper = reach.parentElement;
  if (!viewport || !wrapper || !(content instanceof HTMLElement)) return null;
  // Not from `scrollHeight`, which can be too large (see `refreshRange`).
  const max = wrapper.offsetHeight - viewport.clientHeight;
  return { viewport, content, reach, max: Math.max(0, max) };
}

/** The scrollable bodies that extend their range at partial snap points. */
function getBodyScrollers(root: HTMLElement): BodyScroller[] {
  const reaches = root.querySelectorAll<HTMLElement>(REACH_SELECTOR);
  return Array.from(reaches)
    .map(getBodyScroller)
    .filter((scroller) => scroller !== null);
}

/** Px between the end of the content and the screen edge in a partly open drawer. */
const END_GAP = 16;

/**
 * Px of the drawer that follow its body, for the footer. That is still below the
 * screen while the drawer is partly open, and would leave a blank space there. A
 * sticky one is on screen, and needs the space. Without anything there, padding is all
 * that's left, and the content keeps the same distance as in a fully open drawer.
 */
export function getSpaceAfterBody(slot: HTMLElement): number {
  const popup = slot.querySelector<HTMLElement>("[data-slot=drawer-content]");
  const body = popup
    ?.querySelector(REACH_SELECTOR)
    ?.closest(BODY_VIEWPORT_SELECTOR);
  if (!popup || !body) return 0;
  const footer = popup.querySelector("[data-slot=drawer-footer]");
  if (footer && getComputedStyle(footer).position === "sticky") return 0;

  const { bottom, height } = popup.getBoundingClientRect();
  // It's scaled down behind a nested drawer.
  const scale = height / popup.offsetHeight || 1;
  const getSpaceAfter = (element: Element): number =>
    (bottom - element.getBoundingClientRect().bottom) / scale;

  const padding = parseFloat(getComputedStyle(popup).paddingBottom) || 0;
  const wrapper = body.closest("[data-slot=drawer-body]") ?? body;
  if (getSpaceAfter(wrapper) - padding < 1) return 0;
  return Math.max(0, getSpaceAfter(body) - END_GAP);
}

/** Whether `target` is in a body that keeps the drawer from opening at its end. */
export function isContainedAtEnd(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const viewport = target
    .closest(CONTAINED_BODY_SELECTOR)
    ?.querySelector(BODY_VIEWPORT_SELECTOR);
  // Content too short to scroll has no end to stop at.
  return viewport ? viewport.scrollTop > 0 : false;
}

/**
 * Rounds a body's scroll range up to whole device pixels. It rests on those, so
 * with a fraction left, Chrome gives the next swipe at the end to the body, and
 * the drawer doesn't move.
 */
function roundRange({ viewport, reach }: BodyScroller, hidden: number): void {
  const getHeight = (element: Element | null): number =>
    element ? parseFloat(getComputedStyle(element).height) || 0 : 0;
  const range =
    (getHeight(reach.parentElement) + hidden - getHeight(viewport)) *
    window.devicePixelRatio;
  // Heights are only precise to 1/64px.
  const missing = Math.ceil(range - 0.02) - range;
  const round = Math.max(0, missing) / window.devicePixelRatio;
  reach.style.setProperty("--drawer-round", `${round}px`);
}

/**
 * Safari counts content that `drawer-hold` moves down as part of the scroll range,
 * also once it is back in place. That leaves a blank space to scroll into, until
 * something in there changes size.
 */
function refreshRange({ viewport, reach }: BodyScroller): void {
  const round = reach.style.getPropertyValue("--drawer-round");
  // More than it ever is, so the scroll position isn't cut.
  reach.style.setProperty("--drawer-round", "1px");
  void viewport.scrollHeight;
  reach.style.setProperty("--drawer-round", round);
}

/** Where each body was scrolled to, from before a resize cut it short. */
export const scrollPositions = new WeakMap<Element, number>();

/** Where a body was scrolled to, if it only moved because its range got shorter. */
function getUncutScrollTop(viewport: Element): number {
  const { scrollTop, scrollHeight, clientHeight } = viewport;
  const isAtEnd = scrollTop >= scrollHeight - clientHeight - 1;
  const previous = scrollPositions.get(viewport) ?? 0;
  return isAtEnd ? Math.max(previous, scrollTop) : scrollTop;
}

/** What `drawer-hold` needs to keep content in place while the drawer opens. */
interface Hold {
  /** How far the content is scrolled past its own end. */
  excess: number;
  /** The part of `excess` that was taken out of the scroll position. */
  debt: number;
}

const holds = new WeakMap<HTMLElement, Hold>();

/**
 * How far a body is scrolled past `max`. That is only known in whole px, so 1px
 * is no real excess. Holding the content by it would add to its scroll range,
 * and then the next swipe goes there instead of to the drawer.
 *
 * On iOS, content also bounces past the end of its range. That is not part of it:
 * holding the content would work against the bounce, a frame late.
 */
function getExcess(viewport: HTMLElement, max: number): number {
  const { scrollTop, scrollHeight, clientHeight } = viewport;
  const excess = Math.min(scrollTop, scrollHeight - clientHeight + 1) - max;
  return excess > 1 ? excess : 0;
}

function getHold(
  { viewport, content, max }: BodyScroller,
  isMoving: boolean,
): Hold {
  const hold = holds.get(content);
  if (hold && (isMoving || hold.debt > 0)) return hold;
  return { excess: getExcess(viewport, max), debt: 0 };
}

function publishHold(
  { content }: BodyScroller,
  hold: Hold,
  { size, bodyEnd }: BodyGeometry,
): void {
  const previous = holds.get(content);
  if (previous?.excess !== hold.excess) {
    content.style.setProperty("--drawer-excess", `${hold.excess}px`);
    // The share of its animation in which the content is held.
    const range = 2 * hold.excess + size - bodyEnd;
    const share = (100 * hold.excess) / (range || 1);
    content.style.setProperty("--drawer-hold-stop", `1 ${share}%`);
  }
  if (previous?.debt !== hold.debt) {
    content.style.setProperty("--drawer-debt", `${hold.debt}px`);
  }
  holds.set(content, hold);
}

/** The most that a body's scroll position uses of its extra range, in px. */
function getUsedReach(root: HTMLElement): number {
  const contents = root.querySelectorAll<HTMLElement>(
    "[data-slot=drawer-body-content]",
  );
  return Math.max(
    0,
    ...Array.from(contents, (content) => {
      const { excess, debt } = holds.get(content) ?? { excess: 0, debt: 0 };
      // Measured in whole px, so it can be a little short.
      return excess > debt ? excess - debt + 1 : 0;
    }),
  );
}

interface UseDrawerBodiesReturn {
  /**
   * Fits the bodies' scroll range to `next`, the visible px at the snap point that
   * the drawer rests at or heads for. Content that `drawer-hold` kept in place is
   * scrolled there for real, in the same frame, so nothing moves on screen. While
   * the drawer moves, that leaves a debt to pay off on the way.
   */
  fitBodies: (
    geometry: BodyGeometry,
    options: {
      visible: number;
      next: number;
      /** Whether the drawer moved until now. */
      wasMoving: boolean;
      isAtRest: boolean;
    },
  ) => void;
  /** Fits the range on the way, without scrolling the content. */
  followDrawer: (
    geometry: BodyGeometry,
    options: { visible: number; next: number; isRising: boolean },
  ) => void;
  /** Holds the content of a body that was scrolled while the drawer rests. */
  holdBody: (geometry: BodyGeometry, body: Element) => void;
}

/**
 * Lets the content of a partly open drawer scroll to its end, which is below the
 * screen. The bodies' scroll range makes up for that, and has to shrink as the
 * drawer opens without the content jumping.
 */
export function useDrawerBodies(
  scopeRef: React.RefObject<HTMLElement | null>,
): UseDrawerBodiesReturn {
  /** Px of the drawer off screen that the bodies' scroll range makes up for. */
  const reachRef = React.useRef(0);

  return React.useMemo(() => {
    const setReach = (reach: number): void => {
      if (reachRef.current === reach) return;
      reachRef.current = reach;
      scopeRef.current?.style.setProperty("--drawer-hidden", `${reach}px`);
    };

    /** Scrollbars only measure on scroll or resize, and a new reach is neither. */
    const updateScrollbars = (): void => {
      scopeRef.current
        ?.querySelectorAll(BODY_VIEWPORT_SELECTOR)
        .forEach((body) => body.dispatchEvent(new Event("scroll")));
    };

    return {
      fitBodies: (geometry, { visible, next, wasMoving, isAtRest }) => {
        const scope = scopeRef.current;
        if (!scope) return;
        const { bodyEnd } = geometry;
        const hidden = Math.max(0, bodyEnd - visible);
        const reach = Math.max(0, bodyEnd - next);
        const isNewReach = reach !== reachRef.current;

        const scrollers = getBodyScrollers(scope).map((scroller) => {
          // The extra range is only fitted below, so the browser may have cut it.
          const scrollTop = getUncutScrollTop(scroller.viewport);
          const hold = getHold(scroller, wasMoving);
          const held = Math.max(0, hold.excess - hidden);
          const shown = scrollTop + hold.debt - held;
          const target = Math.min(shown, scroller.max + reach);
          return { scroller, hold, scrollTop, target };
        });
        setReach(reach);
        for (const { scroller, hold, scrollTop, target } of scrollers) {
          const { viewport, max } = scroller;
          if (isAtRest) roundRange(scroller, reach);
          if (Math.abs(viewport.scrollTop - target) > 0.5) {
            viewport.scrollTop = target;
          }
          // The excess has to stay: changing it restarts the animation, which
          // then misses a frame.
          publishHold(
            scroller,
            isAtRest
              ? { excess: getExcess(viewport, max), debt: 0 }
              : { ...hold, debt: hold.debt + scrollTop - viewport.scrollTop },
            geometry,
          );
          if (isAtRest && hold.excess > 0) refreshRange(scroller);
        }
        if (isNewReach) updateScrollbars();
      },

      followDrawer: ({ bodyEnd }, { visible, next, isRising }) => {
        const scope = scopeRef.current;
        if (!scope) return;
        const reach = reachRef.current;
        const nextReach = Math.max(0, bodyEnd - next);
        if (isRising) {
          if (nextReach < reach) {
            const used = getUsedReach(scope);
            setReach(Math.min(reach, Math.max(nextReach, used)));
          }
        } else if (bodyEnd - visible > reach + 2) {
          setReach(nextReach);
        }
        if (reachRef.current !== reach) updateScrollbars();
      },

      holdBody: (geometry, body) => {
        const reach = body.querySelector<HTMLElement>(REACH_SELECTOR);
        const scroller = reach && getBodyScroller(reach);
        if (scroller?.viewport !== body) return;
        publishHold(scroller, getHold(scroller, false), geometry);
      },
    };
  }, [scopeRef]);
}
