import type { Axis } from "./drawer-utils";

/** A stop on a drawer's way, `offset` (0-1) into its scroll range. */
export type DrawerStop<T> = T & { offset: number };

/** The way of a moving drawer. What it holds changes evenly between stops. */
export interface DrawerTrack<T> {
  /** The scroll container of the drawer. */
  source: Element;
  axis: Axis;
  stops: DrawerStop<T>[];
}

/** Not in TypeScript's own DOM types. */
type ScrollTimelineConstructor = new (options: {
  source: Element;
  axis: Axis;
}) => AnimationTimeline;

export function mapTrack<T, U>(
  { stops, ...track }: DrawerTrack<T>,
  map: (stop: DrawerStop<T>) => U,
): DrawerTrack<U> {
  return {
    ...track,
    stops: stops.map((stop) => ({ ...map(stop), offset: stop.offset })),
  };
}

/**
 * Adds stops in between, `steps` for each stretch where something changes. For
 * mapping it to what doesn't change evenly.
 */
export function splitTrack<T extends { [K in keyof T]: number }>(
  { stops, ...track }: DrawerTrack<T>,
  steps: number,
): DrawerTrack<T> {
  const split = stops.flatMap((stop, index) => {
    const next = stops[index + 1];
    const keys = Object.keys(stop) as (keyof DrawerStop<T>)[];
    const isEven =
      !next || keys.every((key) => key === "offset" || stop[key] === next[key]);
    if (isEven) return [stop];
    return Array.from({ length: steps }, (_, step) => {
      const values = keys.map((key) => {
        const from = Number(stop[key]);
        return [key, from + ((Number(next[key]) - from) * step) / steps];
      });
      return Object.fromEntries(values) as DrawerStop<T>;
    });
  });
  return { ...track, stops: split };
}

/**
 * Ties styles of other elements to a drawer that moves. The browser then moves
 * them itself, in step with the drawer, where JavaScript would be a frame late or
 * skip some. `apply` styles the elements for a stop, and has to be called for the
 * current state afterwards. Their transitions have to be off.
 *
 * Returns nothing in browsers without scroll timelines.
 */
export function followTrack<T>(
  { source, axis, stops }: DrawerTrack<T>,
  targets: [HTMLElement, ("opacity" | "scale" | "translate")[]][],
  apply: (stop: DrawerStop<T>) => void,
): Animation[] {
  const { ScrollTimeline } = window as unknown as {
    ScrollTimeline?: ScrollTimelineConstructor;
  };
  if (!ScrollTimeline) return [];

  const keyframes = targets.map((): Keyframe[] => []);
  for (const stop of stops) {
    apply(stop);
    targets.forEach(([element, properties], index) => {
      const style = getComputedStyle(element);
      const values = properties.map((property) => [property, style[property]]);
      keyframes[index].push({
        ...Object.fromEntries(values),
        offset: stop.offset,
      });
    });
  }
  const timeline = new ScrollTimeline({ source, axis });
  return targets.map(([element], index) =>
    element.animate(keyframes[index], { timeline, fill: "both" }),
  );
}

/**
 * Ends what `followTrack` started. Call it before the styles change: Chrome only
 * starts transitions again from a style it has seen without the animation, and
 * the elements would jump to their new place otherwise.
 */
export function unfollowTrack(animations: Animation[]): void {
  animations.forEach((animation) => animation.cancel());
  for (const { effect } of animations) {
    const target = effect instanceof KeyframeEffect ? effect.target : null;
    if (target) void getComputedStyle(target).opacity;
  }
}

export function getTransitions(elements: Element[]): Animation[] {
  return elements
    .flatMap((element) => element.getAnimations?.() ?? [])
    .filter((animation) => "transitionProperty" in animation);
}

/**
 * Has the transitions of these elements start together in the next frame, apart from
 * those that ran `before`. Safari and Firefox would count from the last frame before
 * the styles changed. Whatever the page needs until the next one would be cut off,
 * which can be all of it.
 */
export function holdTransitions(
  elements: Element[],
  before: Animation[] = [],
): void {
  const held = getTransitions(elements).filter(
    (transition) => !before.includes(transition),
  );
  for (const transition of held) {
    transition.pause();
    transition.currentTime = 0;
  }
  requestAnimationFrame(() => {
    for (const transition of held) {
      // Playing one that was canceled meanwhile would bring it back.
      if (transition.playState === "paused") transition.play();
    }
  });
}

/** What currently follows a drawer. */
export interface Follower {
  track: unknown;
  animations: Animation[];
}

/**
 * Restyles elements that follow a drawer. The order matters: Chrome and Safari would
 * otherwise jump, or leave out transitions that start or carry on here.
 */
export function updateFollower(
  follower: Follower,
  elements: Element[],
  {
    track,
    isNewTrack = follower.track !== track,
    prepare,
    follow,
    apply,
  }: {
    /** Null once nothing moves anymore, so that transitions take over. */
    track: unknown;
    isNewTrack?: boolean;
    /** Changes what the transitions depend on. */
    prepare: () => void;
    /** Ties the elements to the new track. */
    follow: () => Animation[];
    /** Styles the elements for the current state. */
    apply: () => void;
  },
): void {
  if (isNewTrack) unfollowTrack(follower.animations);
  const before = track ? null : getTransitions(elements);
  prepare();
  if (isNewTrack) {
    follower.track = track;
    follower.animations = follow();
  }
  apply();
  if (before) holdTransitions(elements, before);
}
