import * as React from "react";

import type { DrawerTrack } from "../lib/drawer-track";
import {
  FIELD_SELECTOR,
  canScrollWithin,
  createGlide,
  findNearestIndex,
  findReleaseIndex,
  getAxis,
  getKeyScrollDelta,
  isInverted,
  opensKeyboard,
  type Axis,
  type DrawerDirection,
  isMobileFirefox,
  isMobileSafari,
} from "../lib/drawer-utils";
import {
  BODY_VIEWPORT_SELECTOR,
  getSpaceAfterBody,
  isContainedAtEnd,
  scrollPositions,
  useDrawerBodies,
} from "./use-drawer-bodies";

/** How long scrolling must pause to count as settled when `scrollend` can't tell us. */
const SETTLE_DELAY = 150;
/** Pointer travel before a mouse press becomes a drag. */
const DRAG_THRESHOLD = 4;
/** Window for measuring the release velocity of a mouse drag. */
const VELOCITY_WINDOW = 80;
/** Resizes closer together than this are already an animation of their own. */
const RESIZE_BURST = 100;
/**
 * How far past the screen edge a closing swipe heads, as a share of the lowest
 * snap point. More makes the drawer leave faster, but a slow drag then has to go
 * further to close it: the browser picks the nearest end.
 */
const RUNWAY_RATIO = 0.25;
/** How long a cancelled smooth scroll may still move, a few frames at most. */
const PAUSE_GRACE = 50;
/** A gap in the wheel events longer than this starts a new swipe. */
const WHEEL_PAUSE = 150;
/**
 * The same, but after scrolling the content, before the wheel can close the drawer.
 * The notches of a slow wheel are further apart than `WHEEL_PAUSE`.
 */
const WHEEL_CLOSE_PAUSE = 600;
/** The most a glide moves on per frame, in ms, so a hiccup can't skip it. */
const GLIDE_MAX_STEP = 34;
/** Wheel travel that closes the drawer. Less is a finger resting on a trackpad. */
const WHEEL_CLOSE_DISTANCE = 40;

const SLIDE: KeyframeAnimationOptions = {
  duration: 300,
  easing: "cubic-bezier(0.32, 0.72, 0, 1)",
};

/** Pressing these with a mouse never starts a drag. */
const NO_DRAG_SELECTOR = [
  "button:not([data-slot=drawer-handle])",
  "a",
  "input",
  "textarea",
  "select",
  "label",
  "[contenteditable]",
  "[role=slider]",
  "[role=switch]",
  "[role=checkbox]",
  "[role=radio]",
  "[data-slot=slider]",
  "[data-slot=drawer-body]",
  "[data-drawer-no-drag]",
].join(",");

interface Geometry {
  /** Scroll position of each snap point, in `snapPoints` order. */
  snaps: number[];
  /** Visible px at each snap point, in the same order. */
  sizes: number[];
  /** Visible px at the lowest snap point. */
  lowest: number;
  /** Visible px at the last one, and the one below that or 0. */
  full: number;
  before: number;
  /** Scroll position at which the drawer is fully off screen. */
  closed: number;
  /** Scroll position that closing heads for, past `closed`. */
  exit: number;
  /** Where the drawer starts in the scroll content, not counting the runway. */
  start: number;
  /** Size of the drawer along the swipe axis. */
  size: number;
  /** Where the bodies end in the drawer, or what follows them on screen. */
  bodyEnd: number;
  /** Size of the scrollport along the swipe axis. */
  viewport: number;
  hasKeyboard: boolean;
  /** `size` without the keyboard, which can squeeze the drawer. */
  fullSize: number;
}

export interface DrawerExtent {
  /** Visible px of the drawer, but never less than at its lowest snap point. */
  size: number;
  /** 0 = at or above the lowest snap point, 1 = off screen. */
  progress: number;
  /** 0 = up to the second-to-last snap point, 1 = at the last one. */
  expansion: number;
}

/**
 * How the drawer got to a new size: in a `slide` of its own, or right away because
 * something in it is being animated.
 */
export type DrawerResize = "slide" | "jump";

export interface DrawerScrollState extends DrawerExtent {
  resize?: DrawerResize;
  /** Where the drawer can go from here, or null while it rests. */
  track: DrawerTrack<DrawerExtent> | null;
}

export interface UseDrawerScrollOptions {
  /** The scroll container. */
  viewportRef: React.RefObject<HTMLDivElement | null>;
  open: boolean;
  direction: DrawerDirection;
  /** Changes whenever the snap points do, so their markers are measured again. */
  snapKey: string;
  activeIndex: number;
  dismissible: boolean;
  sequentialSnap: boolean;
  mouseDrag: boolean;
  wheelSnap: boolean;
  isKeyboardOpen: boolean;
  onActiveIndexChange: (index: number) => void;
  /**
   * Gets the snap point that the drawer rests at if that is fully open without being
   * the last one, which happens in a small drawer. Null otherwise.
   */
  onFullIndexChange: (index: number | null) => void;
  /** Asks to close. The owner may refuse, and the drawer then springs back. */
  onDismiss: () => void;
  onScrollStateChange: (state: DrawerScrollState) => void;
}

export interface UseDrawerScrollReturn {
  /** Wraps the scroller and the backdrop. Receives the measured lengths. */
  scopeRef: React.RefObject<HTMLDivElement | null>;
  /** Holds the snap markers. Never transformed, so the markers stay put. */
  slotRef: React.RefObject<HTMLDivElement | null>;
  /** Wraps the popup, for sliding it to a new size. */
  frameRef: React.RefObject<HTMLDivElement | null>;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function supportsScrollTimeline(): boolean {
  return CSS.supports("animation-timeline", "scroll()");
}

/**
 * Has the backdrop follow the drawer where `drawer.css` can't. Safari on iPhones
 * mostly leaves out a blur that is tied to scrolling, and then flashes it.
 */
function paintBackdrop(
  scope: HTMLElement,
  geometry: Geometry,
  visible: number,
): void {
  if (supportsScrollTimeline() && !isMobileSafari()) return;
  const backdrop = scope.querySelector<HTMLElement>(
    ":scope > [data-slot=drawer-overlay]",
  );
  const { before, fullSize } = geometry;
  const { expansion } = getExtent(geometry, visible);
  // As `--drawer-tint-stop` has it for the animation.
  const stop = Math.min(visible, before) / (fullSize || 1);
  const tint = stop + (1 - stop) * expansion;
  backdrop?.style.setProperty("--drawer-tint", tint.toFixed(3));
  backdrop?.style.setProperty("--drawer-blur", expansion.toFixed(3));
}

/** What a drawer is like with `visible` px on screen. */
function getExtent(
  { lowest, before, full }: Geometry,
  visible: number,
): DrawerExtent {
  const shown = Math.min(visible, full);
  return {
    size: Math.max(lowest, shown),
    progress: Math.max(0, 1 - shown / (lowest || 1)),
    expansion: Math.max(0, (shown - before) / (full - before || 1)),
  };
}

/** Everything in an extent changes evenly between closed and the snap points. */
function createTrack(
  geometry: Geometry,
  source: Element,
  axis: Axis,
): DrawerTrack<DrawerExtent> {
  const range =
    axis === "y"
      ? source.scrollHeight - source.clientHeight
      : source.scrollWidth - source.clientWidth;
  const { snaps, closed } = geometry;
  const positions = [0, closed, ...snaps, range].sort((a, b) => a - b);
  const isInverse = snaps[0] < closed;
  const stops = positions.map((position) => {
    const visible = isInverse ? closed - position : position - closed;
    return {
      ...getExtent(geometry, Math.max(0, visible)),
      offset: Math.max(0, Math.min(1, position / (range || 1))),
    };
  });
  return { source, axis, stops };
}

/** How far the keyboard lifts a bottom drawer. */
function getLift({ viewport, start }: Geometry): number {
  return viewport - start;
}

/**
 * Firefox sizes the drawer's track with the padding from before it last changed. The
 * track would be off by the height of the keyboard, and the drawer out of place.
 */
function refreshTrack(viewport: HTMLElement, height: number): void {
  const padding = parseFloat(getComputedStyle(viewport).paddingBottom) || 0;
  if (Math.abs(viewport.clientHeight - padding - height) <= 1) return;
  viewport.style.containerType = "normal";
  void viewport.offsetHeight;
  viewport.style.containerType = "";
}

/**
 * Slides an element to its place from `offset` px away, or from wherever an
 * earlier slide has left it by now. Returns how far away it starts.
 */
function slide(element: Element, axis: Axis, offset: number): number {
  const [x, y = "0"] = getComputedStyle(element).translate.split(" ");
  const from = offset + (parseFloat(axis === "y" ? y : x) || 0);
  element.animate(
    { translate: [axis === "y" ? `0 ${from}px` : `${from}px`, "0"] },
    SLIDE,
  );
  return from;
}

/**
 * Hides the text cursor while its field slides. iOS draws that by itself, and only
 * moves it once the field has arrived.
 */
function hideCaret(root: HTMLElement): void {
  const field = document.activeElement;
  if (!field || !root.contains(field) || !isMobileSafari()) return;
  field.animate(
    { caretColor: ["transparent", "transparent"] },
    { duration: Number(SLIDE.duration) + 50 },
  );
}

/**
 * Turns the resistance to overscrolling off and on again. After a resize, Safari
 * keeps drawing it for the old scroll range until something about the animation
 * changes. The drawer would shift for a frame, and again with every overscroll.
 */
function restartResistance(slot: HTMLElement): void {
  const panel = slot.querySelector<HTMLElement>("[data-slot=drawer-panel]");
  if (!panel) return;
  const names = ["--drawer-band-x", "--drawer-band-y"];
  names.forEach((name) => panel.style.setProperty(name, "0"));
  requestAnimationFrame(() => {
    names.forEach((name) => panel.style.removeProperty(name));
  });
}

/**
 * The keyboard resizes the drawer in one go, so this slides the footer along with
 * it, and content that had to scroll. `offset` is how far below its new place the
 * footer was. Returns what has to be cancelled before the next resize.
 */
function slideContents(root: HTMLElement, offset: number): Animation[] {
  // The keyboard's height can arrive in steps, each one while the footer still
  // slides from the last.
  let gap = offset;
  root.querySelectorAll("[data-slot=drawer-footer]").forEach((footer) => {
    gap = Math.max(gap, slide(footer, "y", offset));
  });

  const bodies = root.querySelectorAll<HTMLElement>("[data-slot=drawer-body]");
  return Array.from(bodies).flatMap((body) => {
    const viewport = body.querySelector(BODY_VIEWPORT_SELECTOR);
    const content = body.querySelector("[data-slot=drawer-body-content]");
    if (!viewport || !content) return [];

    const { scrollHeight, clientHeight, scrollTop } = viewport;
    const scrolled = scrollTop - (scrollPositions.get(viewport) ?? 0);
    scrollPositions.set(viewport, scrollTop);
    if (Math.abs(scrolled) > 1) slide(content, "y", scrolled);

    // The body has already shrunk, so it reaches down behind the footer until
    // that arrives. No further than its content goes, or it would scroll.
    const below = Math.min(gap, scrollHeight - clientHeight - scrollTop);
    if (below <= 0) return [];
    const marginBottom = `${-below}px`;
    return [
      body.animate({ marginBottom: [marginBottom, marginBottom] }, SLIDE),
    ];
  });
}

function createGesture() {
  return {
    /** A finger or the mouse is holding the drawer. */
    held: false,
    /** The mouse is dragging the drawer. */
    dragging: false,
    /** Scrolling ended while the drawer was held. */
    settleOnRelease: false,
    /** The snap point changed while the drawer was held. */
    moveOnRelease: false,
    dismissRequested: false,
    /** Where a programmatic smooth scroll is heading. */
    goal: null as number | null,
    /** A smooth scroll that a finger interrupted, and where it stopped. */
    paused: null as { goal: number; position: number; time: number } | null,
    /** The frame request of a glide after a mouse drag, or 0. */
    glide: 0,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    /** Px on screen at the last scroll event. */
    visible: 0,
    /** Between snap points, by hand or on its own. */
    moving: false,
    /** Opening further while it moves. */
    rising: false,
    /** Whether what follows the drawer was last told that it moves. */
    reported: false,
    /** A text field in the drawer had focus, so the keyboard can open or close. */
    typed: false,
    /** A finger pulled it past its full size, in a browser that can't snap back. */
    stretched: false,
  };
}

/**
 * Drives the drawer with native scrolling. `drawer.css` lays out the snap
 * markers and runs everything that follows the finger; this hook moves the
 * scroll position when state changes, and updates state when scrolling settles.
 */
export function useDrawerScroll(
  options: UseDrawerScrollOptions,
): UseDrawerScrollReturn {
  const {
    viewportRef,
    open,
    direction,
    snapKey,
    activeIndex,
    dismissible,
    isKeyboardOpen,
  } = options;

  const scopeRef = React.useRef<HTMLDivElement>(null);
  const slotRef = React.useRef<HTMLDivElement>(null);
  const frameRef = React.useRef<HTMLDivElement>(null);

  const geometryRef = React.useRef<Geometry | null>(null);
  const gestureRef = React.useRef(createGesture());
  const { fitBodies, followDrawer, holdBody } = useDrawerBodies(scopeRef);

  // Bumped each time scrolling settles, so the scroll position is checked
  // against the state even when that state didn't change (a refused close, a
  // controlled snap point that stayed put).
  const [settleCount, setSettleCount] = React.useState(0);

  const optionsRef = React.useRef(options);
  React.useLayoutEffect(() => {
    optionsRef.current = options;
  });

  const axis = getAxis(direction);
  const inverted = isInverted(direction);

  const getPosition = React.useCallback((): number => {
    const viewport = viewportRef.current;
    if (!viewport) return 0;
    return axis === "y" ? viewport.scrollTop : viewport.scrollLeft;
  }, [axis, viewportRef]);

  const setPosition = React.useCallback(
    (position: number, behavior: ScrollBehavior = "instant"): void => {
      viewportRef.current?.scrollTo({
        [axis === "y" ? "top" : "left"]: position,
        behavior,
      });
    },
    [axis, viewportRef],
  );

  /**
   * Turning this on makes the browser jump to the nearest snap point, unless a
   * finger has the drawer. So once off, it mostly stays off until `settle`.
   */
  const setSnapping = React.useCallback(
    (isOn: boolean): void => {
      const viewport = viewportRef.current;
      if (viewport) viewport.style.scrollSnapType = isOn ? "" : "none";
    },
    [viewportRef],
  );

  /** Px of the drawer on screen. */
  const getVisible = React.useCallback(
    ({ closed }: Geometry): number => {
      const visible = getPosition() - closed;
      return Math.max(0, inverted ? -visible : visible);
    },
    [getPosition, inverted],
  );

  /** The track for the last measured geometry, once the drawer has moved. */
  const trackRef = React.useRef<{
    geometry: Geometry;
    track: DrawerTrack<DrawerExtent>;
  } | null>(null);

  const reportState = React.useCallback(
    (moving: boolean, resize?: DrawerResize) => {
      const geometry = geometryRef.current;
      if (!geometry) return;
      gestureRef.current.reported = moving;
      const { activeIndex, onScrollStateChange } = optionsRef.current;
      const viewport = viewportRef.current;
      if (moving && viewport && trackRef.current?.geometry !== geometry) {
        const track = createTrack(geometry, viewport, axis);
        trackRef.current = { geometry, track };
      }
      onScrollStateChange({
        ...getExtent(
          geometry,
          moving ? getVisible(geometry) : geometry.sizes[activeIndex],
        ),
        resize,
        track: moving ? (trackRef.current?.track ?? null) : null,
      });
    },
    [getVisible, viewportRef, axis],
  );

  /** Measures the markers and publishes the lengths `drawer.css` needs in px. */
  const measure = React.useCallback((): Geometry | null => {
    const viewport = viewportRef.current;
    const slot = slotRef.current;
    const scope = scopeRef.current;
    if (!viewport || !slot || !scope) return null;

    const size = axis === "y" ? slot.offsetHeight : slot.offsetWidth;
    const viewportSize =
      axis === "y" ? viewport.clientHeight : viewport.clientWidth;

    const markers = slot.querySelectorAll<HTMLElement>(
      ":scope > [data-slot=drawer-snap]",
    );
    const offsets = Array.from(markers, (marker) =>
      axis === "y" ? marker.offsetTop : marker.offsetLeft,
    );
    const sizes = offsets.map((offset) => (inverted ? size - offset : offset));
    const lowest = Math.min(...sizes);
    const full = Math.max(...sizes);
    // Not another snap point in the same place as the last one.
    const before = Math.max(0, ...sizes.filter((other) => other < full));
    const runway = dismissible ? Math.round(lowest * RUNWAY_RATIO) : 0;
    const { style } = scope;
    style.setProperty("--drawer-runway", `${runway}px`);
    style.setProperty("--drawer-first-snap", `${lowest}px`);
    style.setProperty("--drawer-last-snap", `${full}px`);
    style.setProperty("--drawer-blur-start", `${before}px`);
    // Squeezed by the keyboard, a partly open drawer fills more of its size. The
    // tint still goes by the size from before, or it would jump.
    const fullSize =
      parseFloat(style.getPropertyValue("--drawer-full-size")) || size;
    style.setProperty(
      "--drawer-tint-stop",
      `${before / (fullSize || 1)} ${(100 * before) / (size || 1)}%`,
    );

    // Read after the runway is set, since it moves bottom and right drawers.
    if (axis === "y" && !inverted) {
      refreshTrack(viewport, slot.offsetTop - runway);
    }
    const offset = axis === "y" ? slot.offsetTop : slot.offsetLeft;
    const start = inverted ? offset : offset - runway;
    const closed = inverted ? start + size : runway;

    const spaceAfterBody = getSpaceAfterBody(slot);
    style.setProperty("--drawer-after-body", `${spaceAfterBody}px`);

    geometryRef.current = {
      // Bottom and right markers snap one scrollport early, which is `start`.
      snaps: offsets.map((snap) => (inverted ? start : runway) + snap),
      sizes,
      lowest,
      full,
      before,
      closed,
      exit: inverted ? closed + runway : 0,
      start,
      size,
      bodyEnd: size - spaceAfterBody,
      viewport: viewportSize,
      hasKeyboard: optionsRef.current.isKeyboardOpen,
      fullSize,
    };
    return geometryRef.current;
  }, [viewportRef, axis, inverted, dismissible]);

  /**
   * Whether the drawer or its scrollport changed size since it was measured (the
   * keyboard, a rotation, new content). The browser moves the scroll position
   * when that happens, even to the closed end, which must not pass for a swipe.
   * The ResizeObserver puts the drawer back on its snap point before it paints.
   */
  const isResizing = React.useCallback((): boolean => {
    const viewport = viewportRef.current;
    const slot = slotRef.current;
    const geometry = geometryRef.current;
    if (!viewport || !slot || !geometry) return false;
    return axis === "y"
      ? slot.offsetHeight !== geometry.size ||
          viewport.clientHeight !== geometry.viewport
      : slot.offsetWidth !== geometry.size ||
          viewport.clientWidth !== geometry.viewport;
  }, [viewportRef, axis]);

  const stopGlide = React.useCallback((): void => {
    cancelAnimationFrame(gestureRef.current.glide);
    gestureRef.current.glide = 0;
  }, []);

  const settle = React.useCallback(
    (fromTimer: boolean) => {
      const viewport = viewportRef.current;
      const geometry = geometryRef.current;
      const gesture = gestureRef.current;
      if (!viewport || !geometry) return;

      if (gesture.held) {
        gesture.settleOnRelease = true;
        return;
      }
      // Each step of a glide ends a scroll of its own.
      if (gesture.glide !== 0) return;
      const position = getPosition();
      // A `scrollend` left over from before the current programmatic scroll.
      if (
        !fromTimer &&
        gesture.goal !== null &&
        Math.abs(position - gesture.goal) > 2
      ) {
        return;
      }

      clearTimeout(gesture.timer);
      gesture.timer = undefined;
      gesture.goal = null;
      gesture.dismissRequested = false;
      gesture.rising = false;
      scopeRef.current?.removeAttribute("data-swiped");
      setSnapping(true);

      if (!isResizing()) {
        const { activeIndex, dismissible, onActiveIndexChange } =
          optionsRef.current;
        const { snaps, closed } = geometry;
        const index = findNearestIndex(snaps, position, activeIndex);
        const isClosed =
          dismissible &&
          Math.abs(position - closed) < Math.abs(position - snaps[index]);
        if (!isClosed) onActiveIndexChange(index);
      }

      setSettleCount((count) => count + 1);
    },
    [viewportRef, getPosition, isResizing, setSnapping],
  );

  const scheduleSettle = React.useCallback(() => {
    const gesture = gestureRef.current;
    const wait = (last: number | null): void => {
      clearTimeout(gesture.timer);
      gesture.timer = setTimeout(() => {
        const position = getPosition();
        const { goal } = gesture;
        // When the page hangs, a smooth scroll goes on without scroll events. It
        // has only stopped short if it's still in the same place the next time.
        const isUnderway =
          goal !== null && Math.abs(position - goal) > 2 && position !== last;
        if (isUnderway) wait(position);
        else settle(true);
      }, SETTLE_DELAY);
    };
    wait(null);
  }, [getPosition, settle]);

  /**
   * Marks a drawer that rests fully open, for `drawer.css`. Chrome redraws the
   * drawer a fraction of a pixel off each time this changes, which shows as a
   * flicker. So it's only for drawers that need it, and tapping them leaves it on.
   */
  const updateResting = React.useCallback((): void => {
    const geometry = geometryRef.current;
    const { typed, held, moving, goal } = gestureRef.current;
    const isResting =
      typed &&
      geometry !== null &&
      !held &&
      !moving &&
      goal === null &&
      getVisible(geometry) >= geometry.size - 1;
    scopeRef.current?.toggleAttribute("data-resting", isResting);
  }, [getVisible]);

  const scrollToPosition = React.useCallback(
    (position: number, smooth: boolean) => {
      const animate = smooth && !prefersReducedMotion();

      stopGlide();
      gestureRef.current.goal = animate ? position : null;
      if (animate) updateResting();
      setPosition(position, animate ? "smooth" : "instant");
      scheduleSettle();
    },
    [setPosition, scheduleSettle, stopGlide, updateResting],
  );

  /**
   * Like a smooth `scrollToPosition`, but at the speed the mouse let go with. The
   * browser's own smooth scrolling always starts from a standstill.
   */
  const glideToPosition = React.useCallback(
    (position: number, velocity: number) => {
      const from = getPosition();
      if (prefersReducedMotion() || Math.abs(from - position) < 1) {
        scrollToPosition(position, false);
        return;
      }
      stopGlide();
      const gesture = gestureRef.current;
      const getGlidePosition = createGlide(from, position, velocity);
      let last = performance.now();
      let elapsed = 0;
      gesture.goal = position;

      const step = (now: number): void => {
        elapsed += Math.max(0, Math.min(now - last, GLIDE_MAX_STEP));
        last = now;
        const next = getGlidePosition(elapsed);
        const isDone = Math.abs(next - position) < 0.5;
        gesture.glide = isDone ? 0 : requestAnimationFrame(step);
        setPosition(isDone ? position : next);
        if (isDone) scheduleSettle();
      };
      gesture.glide = requestAnimationFrame(step);
    },
    [getPosition, setPosition, scheduleSettle, scrollToPosition, stopGlide],
  );

  /** Visible px at the active snap point. */
  const getActiveSize = React.useCallback(
    ({ sizes }: Geometry): number => sizes[optionsRef.current.activeIndex],
    [],
  );

  /** Visible px at the snap point a drawer with `visible` px is moving to. */
  const getNextSize = React.useCallback(
    ({ sizes, lowest, full, closed }: Geometry, visible: number): number => {
      const { goal, rising } = gestureRef.current;
      if (goal !== null) return Math.max(lowest, Math.abs(goal - closed));
      // Past the last snap point, it comes back to that one.
      return rising || visible >= full
        ? Math.min(full, ...sizes.filter((s) => s >= visible - 2))
        : Math.max(lowest, ...sizes.filter((s) => s <= visible + 2));
    },
    [],
  );

  /**
   * Takes the range for overscrolling away, or gives it back. The browser may
   * still be carrying on with a swipe that the drawer was taken out of, and
   * nothing else stops it. See `drawer.css`.
   */
  const setCaught = React.useCallback((isCaught: boolean): void => {
    const scope = scopeRef.current;
    if (!scope || scope.hasAttribute("data-caught") === isCaught) return;
    scope.toggleAttribute("data-caught", isCaught);
    // Made for another scroll range.
    trackRef.current = null;
  }, []);

  /** The snap point that a moving drawer is on its way to. */
  const getTargetIndex = React.useCallback(
    (geometry: Geometry | null): number => {
      const { activeIndex } = optionsRef.current;
      if (!geometry) return activeIndex;
      const next = getNextSize(geometry, gestureRef.current.visible);
      return findNearestIndex(geometry.sizes, next, activeIndex);
    },
    [getNextSize],
  );

  /** For a drawer that has come to rest at its snap point. */
  const rest = React.useCallback(
    (geometry: Geometry, resize?: DrawerResize): void => {
      const gesture = gestureRef.current;
      const { activeIndex, onFullIndexChange } = optionsRef.current;
      const { sizes, full } = geometry;
      const isLast = activeIndex === sizes.length - 1;
      const size = getActiveSize(geometry);
      onFullIndexChange(!isLast && size === full ? activeIndex : null);
      const wasMoving = gesture.moving;
      gesture.moving = false;
      fitBodies(geometry, {
        visible: size,
        next: size,
        wasMoving,
        isAtRest: true,
      });
      updateResting();
      reportState(false, resize);
    },
    [fitBodies, getActiveSize, reportState, updateResting],
  );

  const stretchRef = React.useRef<Animation[]>([]);
  const cancelStretch = React.useCallback((): void => {
    stretchRef.current.forEach((animation) => animation.cancel());
    stretchRef.current = [];
  }, []);

  // Still the size from before the keyboard: nothing has been measured since.
  React.useLayoutEffect(() => {
    // A body that still reaches behind the footer would throw that off.
    cancelStretch();

    const style = scopeRef.current?.style;
    const size = geometryRef.current?.size;
    if (!isKeyboardOpen || !style || size === undefined) return;
    style.setProperty("--drawer-full-size", `${size}px`);
    return () => {
      style.removeProperty("--drawer-full-size");
    };
  }, [isKeyboardOpen, cancelStretch]);

  // Keep the drawer on its snap point through every resize of its content or
  // of the viewport (rotation, keyboard), sliding to a new size when only the
  // content changed.
  React.useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const slot = slotRef.current;
    if (!viewport || !slot) return;

    let lastResize = -Infinity;

    const sync = (animate: boolean): void => {
      // A resize on the way out must not pull the drawer back.
      if (!optionsRef.current.open) return;
      // Nor may the browser's toolbar, which only changes a side drawer's height,
      // pull it back in the middle of a swipe.
      if (animate && axis === "x" && !isResizing()) return;
      const previous = geometryRef.current;
      const { held, moving, visible } = gestureRef.current;
      const previousSize =
        previous &&
        (moving ? Math.min(visible, previous.size) : getActiveSize(previous));
      // The keyboard can open in the middle of a swipe. State only follows once
      // that settles, and would send the drawer back to where it came from.
      const isCaught = moving && !held && isResizing();
      const activeIndex = isCaught
        ? getTargetIndex(previous)
        : optionsRef.current.activeIndex;
      if (isCaught && !inverted) setCaught(true);
      const geometry = measure();
      if (!geometry) return;
      if (activeIndex !== optionsRef.current.activeIndex) {
        optionsRef.current.onActiveIndexChange(activeIndex);
        optionsRef.current = { ...optionsRef.current, activeIndex };
      }

      const size = getActiveSize(geometry);
      scopeRef.current?.style.setProperty("--drawer-offset", `${size}px`);
      if (held && moving) return;
      if (scopeRef.current) paintBackdrop(scopeRef.current, geometry, size);

      const target = geometry.snaps[activeIndex];
      const isOff = Math.abs(getPosition() - target) > 1;
      const hasNewLift = previous && getLift(previous) !== getLift(geometry);
      if (previous && isMobileSafari()) restartResistance(slot);
      // Safari has already moved it there, but on iOS 26 goes back to the old
      // position a frame later. Only a scroll of our own is final, and that has to
      // start from somewhere else.
      if (!isOff && hasNewLift && isMobileSafari()) {
        setSnapping(false);
        setPosition(target - 1);
        scrollToPosition(target, false);
        setSnapping(true);
      } else if (isOff) {
        scrollToPosition(target, false);
      }
      gestureRef.current.visible = size;

      const now = performance.now();
      const isBurst = now - lastResize < RESIZE_BURST;
      lastResize = now;
      if (!previous || previousSize === null) {
        rest(geometry);
        return;
      }

      // Slide from the old edge to the new one when the content or the keyboard
      // moved it, but not when the window did.
      const lift = getLift(geometry) - getLift(previous);
      // Safari pans the page instead of leaving it to the drawer to move up.
      const wasKeyboard =
        lift !== 0 || previous.hasKeyboard !== geometry.hasKeyboard;
      const wasWindow = previous.viewport !== geometry.viewport;
      const canSlide =
        animate &&
        (wasKeyboard || (!isBurst && !wasWindow)) &&
        !prefersReducedMotion();
      const shift = inverted ? 0 : previous.start - geometry.start;
      const delta = size - previousSize + shift;
      const slides = canSlide && Math.abs(delta) >= 8;

      // Whatever follows the drawer has to get there in the same way.
      if (delta === 0) rest(geometry);
      else rest(geometry, slides ? "slide" : "jump");

      // What the drawer itself doesn't cover of the way.
      if (canSlide && wasKeyboard && !inverted) {
        cancelStretch();
        stretchRef.current = slideContents(slot, lift - delta);
        hideCaret(slot);
      }
      if (slides && frameRef.current) {
        slide(frameRef.current, axis, inverted ? -delta : delta);
      }
    };

    sync(false);
    const observer = new ResizeObserver(() => sync(true));
    observer.observe(slot);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [
    viewportRef,
    axis,
    inverted,
    snapKey,
    cancelStretch,
    measure,
    getActiveSize,
    getTargetIndex,
    setCaught,
    rest,
    getPosition,
    setPosition,
    setSnapping,
    isResizing,
    scrollToPosition,
  ]);

  // Bring the scroll position in line with the state.
  const wasOpenRef = React.useRef(open);
  React.useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const geometry = geometryRef.current;
    if (!viewport || !geometry) return;

    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;

    const size = getActiveSize(geometry);
    const visible = getVisible(geometry);
    // The exit has to clear whatever is on screen, even mid-drag, and the space
    // the keyboard lifted the drawer by.
    const lift = inverted ? 0 : getLift(geometry);
    const offset = open ? size : Math.max(size, visible) + lift;
    scopeRef.current?.style.setProperty("--drawer-offset", `${offset}px`);

    if (!open || isResizing()) return;
    if (gestureRef.current.held) {
      gestureRef.current.moveOnRelease = true;
      return;
    }
    const target = geometry.snaps[activeIndex];
    if (Math.abs(getPosition() - target) > 2) {
      scrollToPosition(target, !justOpened);
    } else {
      // Not from `settle`, which runs before the new snap point is in the state.
      rest(geometry);
    }
  }, [
    viewportRef,
    open,
    activeIndex,
    settleCount,
    inverted,
    getActiveSize,
    getVisible,
    rest,
    getPosition,
    isResizing,
    scrollToPosition,
  ]);

  React.useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !open) return;

    const gesture = gestureRef.current;
    const hasScrollEnd = "onscrollend" in window;
    const hasTimeline = supportsScrollTimeline();
    // Safari on iPhones only animates to a snap point that lies ahead of a swipe.
    // Back from past the last one, it jumps. So snapping is off out there, and the
    // drawer scrolls back smoothly instead.
    const isSnapAbrupt = hasTimeline && isMobileSafari();
    const controller = new AbortController();
    const { signal } = controller;
    const passive = { passive: true, signal };

    const release = (): void => {
      gesture.held = false;
      updateResting();
      // When a swipe goes over from the content to the drawer, Firefox only sends
      // the content a `scrollend`, and leaves the drawer wherever it is.
      const shouldSettle =
        gesture.settleOnRelease || (gesture.moving && isMobileFirefox());
      gesture.settleOnRelease = false;
      // Not if the finger has moved the drawer itself: then it's up to that.
      const shouldMove =
        gesture.moveOnRelease && (!gesture.moving || gesture.paused !== null);
      gesture.moveOnRelease = false;
      const end = geometryRef.current?.snaps.at(-1);
      if (gesture.stretched && end !== undefined) {
        // Right away: the swipe would carry on into the rest of the range.
        gesture.stretched = false;
        gesture.paused = null;
        scrollToPosition(end, true);
      } else if (shouldMove) {
        gesture.paused = null;
        setSettleCount((count) => count + 1);
      } else if (shouldSettle) {
        scheduleSettle();
      }
    };

    // A finger can't move the drawer during a programmatic smooth scroll: Chrome
    // finishes that first, then jumps to where the finger would have left it. So
    // the drawer stops where it is, with snapping off so that it can.
    const pause = (): void => {
      if (gesture.goal === null) return;
      const position = getPosition();
      const time = performance.now();
      stopGlide();
      gesture.paused = { goal: gesture.goal, position, time };
      gesture.goal = null;
      setSnapping(false);
      setPosition(position);
    };

    const isPauseSettled = (): boolean =>
      gesture.paused !== null &&
      performance.now() - gesture.paused.time > PAUSE_GRACE;

    /** Carries on when the finger only tapped, or scrolls the content. */
    const resume = (): void => {
      const { paused } = gesture;
      if (paused === null) return;
      gesture.paused = null;
      scrollToPosition(paused.goal, true);
    };

    const handleScroll = (): void => {
      const geometry = geometryRef.current;
      if (!geometry || isResizing()) return;
      const { snaps, exit, lowest, full } = geometry;
      const position = getPosition();
      gesture.moving = true;
      updateResting();

      if (gesture.paused !== null) {
        if (!isPauseSettled()) {
          gesture.paused.position = position;
        } else if (Math.abs(position - gesture.paused.position) > 1) {
          // The finger has the drawer now, so letting go has to snap again.
          gesture.paused = null;
          if (!gesture.stretched) setSnapping(true);
        }
      }

      // The content's scroll range already fits the snap point the drawer is
      // moving to. Until it settles, a shorter one would send a quick swipe to the
      // drawer, and a longer one would scroll the content out of view. What the
      // content is already scrolled by stays, so nothing moves on screen.
      const visible = getVisible(geometry);
      gesture.rising = visible > gesture.visible;
      gesture.visible = visible;
      if (scopeRef.current) paintBackdrop(scopeRef.current, geometry, visible);

      if (isSnapAbrupt && gesture.held && !gesture.dragging) {
        const isStretched = visible > full + 1;
        if (isStretched !== gesture.stretched) {
          gesture.stretched = isStretched;
          setSnapping(!isStretched);
        }
      }

      followDrawer(geometry, {
        visible,
        next: getNextSize(geometry, visible),
        isRising: gesture.rising,
      });

      if (gesture.timer !== undefined || !hasScrollEnd) scheduleSettle();

      if (!hasTimeline && snaps.length > 1) {
        const progress = (visible - lowest) / (full - lowest || 1);
        const value = String(Math.max(0, Math.min(1, progress)));
        viewport
          .querySelectorAll<HTMLElement>("[data-drawer-progress]")
          .forEach((element) =>
            element.style.setProperty("--drawer-snap-progress", value),
          );
      }

      // Up to the very end once it has started. Stopping short, whatever follows
      // would have a bit of the way left when the drawer comes to rest.
      const travel = position - snaps[optionsRef.current.activeIndex];
      if (gesture.reported || Math.abs(travel) > 2) reportState(true);

      // Not on the way back in from the runway, after a refused close.
      const isReturning = gesture.goal !== null && gesture.goal !== exit;
      if (
        optionsRef.current.dismissible &&
        !gesture.dismissRequested &&
        !isReturning &&
        visible < 1
      ) {
        gesture.dismissRequested = true;
        scopeRef.current?.toggleAttribute("data-swiped", true);
        optionsRef.current.onDismiss();
        scheduleSettle();
      }
    };

    /**
     * Content that scrolls while `drawer-hold` moves it would shake, since the
     * excess is published a frame late.
     */
    const settleMovingBodies = (): void => {
      const geometry = geometryRef.current;
      if (!geometry || !gesture.moving || isResizing()) return;
      const visible = getVisible(geometry);
      const next = getNextSize(geometry, visible);
      fitBodies(geometry, { visible, next, wasMoving: true, isAtRest: false });
      updateResting();
    };

    // Scroll events don't bubble, but they can be captured on the way down.
    const handleBodyScroll = (event: Event): void => {
      const body = event.target;
      if (body === viewport || !(body instanceof Element)) return;
      scrollPositions.set(body, body.scrollTop);
      if (isPauseSettled()) resume();
      // Publishing lands a frame late, which shakes if the hold is in effect. So
      // it keeps still along with the drawer, and `fitBodies` catches up.
      const geometry = geometryRef.current;
      if (gesture.moving || !geometry || geometry.snaps.length === 1) return;
      holdBody(geometry, body);
    };

    const wheel = {
      time: -Infinity,
      closeTravel: 0,
      /** What is left of a swipe must not take another step, or close the drawer. */
      canStep: true,
      canClose: true,
      hasScrolled: false,
    };

    // A wheel can't hold the drawer mid-way, so it never drags it. It steps to
    // the next snap point, or closes the drawer from the lowest one.
    const handleWheel = (event: WheelEvent): void => {
      const [delta, across] =
        axis === "y"
          ? [event.deltaY, event.deltaX]
          : [event.deltaX, event.deltaY];
      if (delta === 0 || event.ctrlKey || !event.cancelable) return;
      if (event.defaultPrevented) return;

      const pause = event.timeStamp - wheel.time;
      wheel.time = event.timeStamp;
      if (pause > WHEEL_PAUSE) {
        wheel.closeTravel = 0;
        wheel.canStep = true;
      }
      if (pause > (wheel.hasScrolled ? WHEEL_CLOSE_PAUSE : WHEEL_PAUSE)) {
        wheel.hasScrolled = false;
        wheel.canClose = true;
      }

      // A trackpad swipe across the drawer is never perfectly straight.
      const isAcross = Math.abs(across) > Math.abs(delta);
      const crossAxis = axis === "y" ? "x" : "y";
      if (
        canScrollWithin(event.target, viewport, axis, delta) ||
        (isAcross && canScrollWithin(event.target, viewport, crossAxis, across))
      ) {
        wheel.hasScrolled = true;
        wheel.canClose = false;
        settleMovingBodies();
        return;
      }
      event.preventDefault();

      const geometry = geometryRef.current;
      const {
        activeIndex: index,
        dismissible,
        wheelSnap,
        onActiveIndexChange,
      } = optionsRef.current;
      if (!wheelSnap || !geometry || isAcross) return;
      if (gesture.goal !== null || gesture.held) return;

      const isOpening = inverted ? delta < 0 : delta > 0;
      if (isOpening) {
        const isLast = index === geometry.snaps.length - 1;
        if (isLast || !wheel.canStep || isContainedAtEnd(event.target)) return;
        wheel.canStep = false;
        onActiveIndexChange(index + 1);
      } else if (index > 0) {
        if (!wheel.canStep) return;
        wheel.canStep = false;
        wheel.canClose = false;
        onActiveIndexChange(index - 1);
      } else if (dismissible && wheel.canClose) {
        // Some mice scroll by lines or pages, and then one step is enough.
        const isInPixels = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL;
        wheel.closeTravel += isInPixels
          ? Math.abs(delta)
          : WHEEL_CLOSE_DISTANCE;
        if (wheel.closeTravel < WHEEL_CLOSE_DISTANCE) return;
        // Only asks once per swipe, in case the owner refuses.
        wheel.canClose = false;
        scrollToPosition(geometry.exit, true);
      }
    };

    // On `window`, so components inside the drawer handle their keys first.
    let isTabbing = false;
    const handleKeyDown = (event: KeyboardEvent): void => {
      isTabbing = event.key === "Tab";
      const { target } = event;
      if (event.defaultPrevented || !(target instanceof Element)) return;
      if (!viewport.contains(target) || target.closest("video, audio")) return;
      // The target of a field in a shadow root is its host.
      const [origin] = event.composedPath();
      if (origin instanceof Element && origin.closest(FIELD_SELECTOR)) return;

      const isPress = event.key === " " && target.closest("button, a, summary");
      const delta = getKeyScrollDelta(event, axis);
      if (isPress || delta === 0) return;
      if (!canScrollWithin(target, viewport, axis, delta)) {
        event.preventDefault();
      }
    };

    const handleTouchStart = ({ target }: TouchEvent): void => {
      gesture.held = true;
      // If what was touched is removed meanwhile, only that hears of the end.
      target?.addEventListener("touchend", handleTouchEnd, passive);
      target?.addEventListener("touchcancel", handleTouchEnd, passive);
      pause();
      settleMovingBodies();
    };
    // Only comes once a finger has moved too far for a tap.
    const handleTouchMove = (): void => {
      setCaught(false);
      updateResting();
    };
    /**
     * Opens the drawer far enough to show what Tab moved to. The browser scrolls
     * there too, but when it's a short way, snapping takes the drawer back.
     */
    const showFocused = (target: Element): void => {
      const geometry = geometryRef.current;
      const popup = target.closest("[data-slot=drawer-content]");
      if (!geometry || !popup) return;
      const drawer = popup.getBoundingClientRect();
      const rect = target.getBoundingClientRect();
      const needed = {
        bottom: rect.bottom - drawer.top,
        top: drawer.bottom - rect.top,
        right: rect.right - drawer.left,
        left: drawer.right - rect.left,
      }[direction];
      if (needed <= getActiveSize(geometry) + 1) return;
      const index = geometry.sizes.findIndex((size) => size + 1 >= needed);
      if (index === -1) return;
      // Safari only scrolls there after this, which would end a scroll of ours.
      requestAnimationFrame(() => {
        if (!signal.aborted) optionsRef.current.onActiveIndexChange(index);
      });
    };
    const handleFocus = ({ target }: FocusEvent): void => {
      if (!(target instanceof Element)) return;
      if (isTabbing) showFocused(target);
      if (gesture.typed || !opensKeyboard(target)) return;
      gesture.typed = true;
      updateResting();
    };
    const handleTouchEnd = (event: Event): void => {
      if (!gesture.held || !(event instanceof TouchEvent)) return;
      const isStillHeld = Array.from(event.touches).some(
        ({ target }) => target instanceof Node && viewport.contains(target),
      );
      if (isStillHeld) return;
      release();
      resume();
    };

    // Touch and pen scroll natively. A mouse can't, so it gets its own drag.
    const handlePointerDown = (event: PointerEvent): void => {
      const { target } = event;
      isTabbing = false;
      if (!optionsRef.current.mouseDrag) return;
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      if (!(target instanceof Element) || target.closest(NO_DRAG_SELECTOR)) {
        return;
      }
      const popup = target.closest<HTMLElement>("[data-slot=drawer-content]");
      if (!popup || !viewport.contains(popup)) return;
      // Catches a drawer that is still on its way, and holds it.
      pause();
      const isCaught = gesture.paused !== null;
      if (isCaught) gesture.held = true;

      const getPointer = (e: PointerEvent): number =>
        axis === "y" ? e.clientY : e.clientX;
      const origin = getPointer(event);
      const startPosition = getPosition();
      let samples = [{ time: event.timeStamp, position: startPosition }];
      let dragging = false;

      const drag = new AbortController();
      const listener = { signal: drag.signal };
      signal.addEventListener("abort", () => drag.abort(), listener);

      const handleMove = (e: PointerEvent): void => {
        const travel = origin - getPointer(e);
        if (!dragging) {
          if (Math.abs(travel) < DRAG_THRESHOLD) return;
          dragging = true;
          gesture.dragging = true;
          gesture.held = true;
          gesture.goal = null;
          gesture.paused = null;
          setCaught(false);
          updateResting();
          popup.setPointerCapture(e.pointerId);
          viewport.dataset.dragging = "";
          setSnapping(false);
          window.getSelection()?.removeAllRanges();
        }
        setPosition(startPosition + travel);
        // Keeps the latest one even so: after a hiccup, it's all there is to
        // measure a flick from.
        samples = samples.filter(
          (s, i) =>
            i === samples.length - 1 || e.timeStamp - s.time < VELOCITY_WINDOW,
        );
        // Not where the pointer is: the drawer stops at the end of its range.
        samples.push({ time: e.timeStamp, position: getPosition() });
      };

      const handleUp = (e: PointerEvent): void => {
        drag.abort();
        if (!dragging) {
          if (isCaught) release();
          resume();
          return;
        }
        delete viewport.dataset.dragging;
        gesture.dragging = false;
        gesture.held = false;
        gesture.settleOnRelease = false;
        gesture.moveOnRelease = false;

        // The release still clicks whatever is under it.
        const swallowClick = (click: MouseEvent): void => {
          click.stopPropagation();
          click.preventDefault();
        };
        window.addEventListener("click", swallowClick, { capture: true });
        setTimeout(() => {
          window.removeEventListener("click", swallowClick, { capture: true });
        });

        const geometry = geometryRef.current;
        if (!geometry) return;
        const { dismissible, sequentialSnap } = optionsRef.current;
        const isRecent = (s: { time: number }): boolean =>
          e.timeStamp - s.time < VELOCITY_WINDOW;
        const last = samples[samples.length - 1];
        let first = samples.find(isRecent) ?? last;
        if (first === last) first = samples.at(-2) ?? last;
        const elapsed = e.timeStamp - first.time;
        let velocity =
          isRecent(last) && elapsed > 0
            ? (last.position - first.position) / elapsed
            : 0;
        const positions = dismissible
          ? [geometry.closed, ...geometry.snaps]
          : geometry.snaps;
        const index = findReleaseIndex({
          positions,
          position: getPosition(),
          velocity,
          sequential: sequentialSnap,
        });
        // Past the end, a hand that already moves back would cut the stretch short.
        const stretch = getPosition() - positions[index];
        const isPastEnd =
          index === positions.length - 1 &&
          stretch * (positions[index] - geometry.closed) > 0;
        if (isPastEnd && velocity * stretch < 0) velocity = 0;

        const isClosing = positions[index] === geometry.closed;
        glideToPosition(isClosing ? geometry.exit : positions[index], velocity);
      };

      window.addEventListener("pointermove", handleMove, listener);
      window.addEventListener("pointerup", handleUp, listener);
      window.addEventListener("pointercancel", handleUp, listener);
    };

    viewport.addEventListener("scroll", handleScroll, passive);
    viewport.addEventListener("scroll", handleBodyScroll, {
      ...passive,
      capture: true,
    });
    viewport.addEventListener("scrollend", () => settle(false), { signal });
    viewport.addEventListener("touchstart", handleTouchStart, passive);
    viewport.addEventListener("touchmove", handleTouchMove, passive);
    viewport.addEventListener("touchend", handleTouchEnd, passive);
    viewport.addEventListener("touchcancel", handleTouchEnd, passive);
    viewport.addEventListener("focusin", handleFocus, { signal });
    viewport.addEventListener("pointerdown", handlePointerDown, { signal });
    viewport.addEventListener("wheel", handleWheel, { passive: false, signal });
    window.addEventListener("keydown", handleKeyDown, { signal });

    return () => {
      controller.abort();
      clearTimeout(gesture.timer);
      stopGlide();
      Object.assign(gesture, createGesture());
      setCaught(false);
      delete viewport.dataset.dragging;
      setSnapping(true);
    };
  }, [
    viewportRef,
    open,
    axis,
    direction,
    inverted,
    getPosition,
    setPosition,
    setSnapping,
    getActiveSize,
    getVisible,
    getNextSize,
    isResizing,
    reportState,
    scheduleSettle,
    scrollToPosition,
    glideToPosition,
    stopGlide,
    settle,
    fitBodies,
    followDrawer,
    holdBody,
    setCaught,
    updateResting,
  ]);

  return { scopeRef, slotRef, frameRef };
}
