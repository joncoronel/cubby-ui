/** What handles keys and presses by itself. Not all of it opens the keyboard. */
export const FIELD_SELECTOR = "input, textarea, select, [contenteditable]";

/** Smaller differences are the browser's own bars, not a keyboard. */
export const MIN_KEYBOARD_HEIGHT = 100;

const NO_KEYBOARD_TYPES =
  /^(button|checkbox|color|date|datetime-local|file|image|month|radio|range|reset|submit|time|week)$/;

/** Whether focus on `target` brings up the software keyboard. */
export function opensKeyboard(
  target: EventTarget | null,
): target is HTMLElement {
  if (target instanceof HTMLInputElement) {
    return !target.disabled && !NO_KEYBOARD_TYPES.test(target.type);
  }
  if (target instanceof HTMLTextAreaElement) return !target.disabled;
  return target instanceof HTMLElement && target.isContentEditable;
}

/** Safari on iPhones shrinks `innerHeight` along with the visual viewport. */
export function getPageHeight(): number {
  return Math.max(window.innerHeight, document.documentElement.clientHeight);
}

export type DrawerDirection = "top" | "right" | "bottom" | "left";

/** Visible amount of the drawer: a 0-1 fraction of its size, or pixels. */
export type SnapPoint = number | `${number}px`;

export type Axis = "x" | "y";

export function getAxis(direction: DrawerDirection): Axis {
  return direction === "top" || direction === "bottom" ? "y" : "x";
}

/** Top and left drawers sit at the start of the scroll range and close toward its end. */
export function isInverted(direction: DrawerDirection): boolean {
  return direction === "top" || direction === "left";
}

/**
 * Fractions count from the drawer's own size (`100%`). While the keyboard
 * squeezes it, `--drawer-full-size` holds the size it had before, so a partly
 * open drawer doesn't shrink along.
 */
export function snapPointToLength(snapPoint: SnapPoint): string {
  return typeof snapPoint === "number"
    ? `calc(${snapPoint} * var(--drawer-full-size, 100%))`
    : snapPoint;
}

/** Falls back to the last snap point when the value is null or unknown. */
export function findSnapPointIndex(
  snapPoints: SnapPoint[],
  value: SnapPoint | null,
): number {
  const index = snapPoints.findIndex((snapPoint) => snapPoint === value);
  return index === -1 ? snapPoints.length - 1 : index;
}

/**
 * Snap points can end up in the same place, like `"400px"` and `1` in a small drawer.
 * Of those, it's `preferred` or else the last one.
 */
export function findNearestIndex(
  positions: number[],
  value: number,
  preferred = positions.length - 1,
): number {
  const distances = positions.map((position) => Math.abs(position - value));
  const nearest = Math.min(...distances);
  return distances[preferred] === nearest
    ? preferred
    : distances.lastIndexOf(nearest);
}

/** How far a release carries on, in ms of travel at the release velocity. */
const MOMENTUM_MS = 200;

/** The stop a mouse drag settles on. Touch gets this from native scroll snapping. */
export function findReleaseIndex({
  positions,
  position,
  velocity,
  sequential,
}: {
  positions: number[];
  position: number;
  /** px per ms */
  velocity: number;
  /** Keeps a flick from carrying past a stop. Dragging past one still can. */
  sequential: boolean;
}): number {
  let target = position + velocity * MOMENTUM_MS;
  if (sequential) {
    const passed = positions.filter(
      (stop) => (stop - position) * (stop - target) < 0,
    );
    if (passed.length > 0) target = passed[findNearestIndex(passed, position)];
  }
  return findNearestIndex(positions, target);
}

/** How quickly a glide settles, per ms. About 0.4s for most distances. */
const GLIDE_RATE = 0.015;

/**
 * Carries a released drawer on to `to`, starting at the speed it was let go with
 * and never overshooting. Returns its position after a number of ms.
 */
export function createGlide(
  from: number,
  to: number,
  /** px per ms */
  velocity: number,
): (elapsed: number) => number {
  const distance = from - to;
  if (distance === 0) return () => to;
  // A critically damped spring. Faster than its usual rate, it would shoot past
  // `to`, so a hard flick settles sooner instead.
  const rate = Math.max(GLIDE_RATE, -velocity / distance);
  const drift = velocity + rate * distance;
  return (elapsed) =>
    to + (distance + drift * elapsed) * Math.exp(-rate * elapsed);
}

/**
 * Whether an element between `target` and `boundary` (exclusive) can still
 * scroll by `delta`, meaning the scroll won't reach the drawer.
 */
export function canScrollWithin(
  target: EventTarget | null,
  boundary: Element,
  axis: Axis,
  delta: number,
): boolean {
  let element = target instanceof Element ? target : null;

  while (element && element !== boundary) {
    const style = getComputedStyle(element);
    const overflow = axis === "y" ? style.overflowY : style.overflowX;

    if (overflow === "auto" || overflow === "scroll") {
      const max =
        axis === "y"
          ? element.scrollHeight - element.clientHeight
          : element.scrollWidth - element.clientWidth;
      // From right to left, `scrollLeft` counts down from 0.
      const start = axis === "x" && style.direction === "rtl" ? max : 0;
      const position =
        start + (axis === "y" ? element.scrollTop : element.scrollLeft);
      if (delta < 0 ? position > 0 : position < max - 1) return true;
    }
    element = element.parentElement;
  }
  return false;
}

/** The direction a key scrolls along `axis`, or 0 when it doesn't. */
export function getKeyScrollDelta(event: KeyboardEvent, axis: Axis): number {
  if (event.ctrlKey || event.metaKey || event.altKey) return 0;
  // Selects text, except for Space.
  if (event.shiftKey && event.key !== " ") return 0;

  if (axis === "x") {
    if (event.key === "ArrowLeft") return -1;
    return event.key === "ArrowRight" ? 1 : 0;
  }
  switch (event.key) {
    case "ArrowUp":
    case "PageUp":
    case "Home":
      return -1;
    case "ArrowDown":
    case "PageDown":
    case "End":
      return 1;
    case " ":
      return event.shiftKey ? -1 : 1;
    default:
      return 0;
  }
}

/** Every browser on iPhones and iPads. */
export function isMobileSafari(): boolean {
  return CSS.supports("-webkit-touch-callout", "none");
}

export function isMobileFirefox(): boolean {
  return /android.+firefox/i.test(navigator.userAgent);
}
