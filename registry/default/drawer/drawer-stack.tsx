"use client";

import * as React from "react";
import type {
  DrawerExtent,
  DrawerResize,
  DrawerScrollState,
} from "./hooks/use-drawer-scroll";
import {
  followTrack,
  mapTrack,
  splitTrack,
  updateFollower,
  type DrawerTrack,
  type Follower,
} from "./lib/drawer-track";
import type { DrawerDirection } from "./lib/drawer-utils";

interface DrawerStackPlace {
  /** Visible px of the frontmost drawer. */
  front: number;
  /** How many drawers are in front of this one. */
  depth: number;
  /** How far this one has been swiped away, 0-1. */
  leaving: number;
}

/** What a drawer tells the one behind it. */
interface DrawerStackState extends DrawerStackPlace {
  resize?: DrawerResize;
  /** Where a moving drawer in the stack can go, or null while all rest. */
  track: DrawerTrack<DrawerStackPlace> | null;
}

/** The place of a drawer with nothing in front of it. */
function getFrontPlace(own: DrawerExtent): DrawerStackPlace {
  return { front: own.size, depth: 0, leaving: Math.min(1, own.progress) };
}

/** The place of a drawer with `child` in front of it. */
function getPlaceBehind(
  own: DrawerExtent,
  child: DrawerStackPlace,
): DrawerStackPlace {
  const { front, leaving } = child;
  const distance = own.size - front;
  return {
    // As the nested drawer leaves, the front edge travels back to this one. If this
    // one is taller, that is up, against the finger, and can be a long way. So it
    // starts out slowly, and a small swipe barely moves it.
    front: front + distance * (distance > 0 ? leaving ** 2 : leaving),
    depth: child.depth + 1 - leaving,
    leaving: 0,
  };
}

interface DrawerStackContextValue {
  direction: DrawerDirection;
  update: (id: string, child: DrawerStackState | null) => void;
}

/**
 * Px that the front drawer is swiped away before the one behind shows itself. By
 * then, a floating one has closed its gap to the screen edge.
 */
const REVEAL_DISTANCE = 16;
/** Steps that make up the slow start of `getPlaceBehind`. */
const TRACK_STEPS = 4;

const ENTERING = "data-starting-style";
const EXITING = "data-ending-style";

/** Whether a drawer is open, but still where it slides in from. */
export function isEntering(popup: Element | null): boolean {
  return popup?.hasAttribute(ENTERING) ?? false;
}

export const DrawerStackContext =
  React.createContext<DrawerStackContextValue | null>(null);

/**
 * Lines a drawer up behind the ones nested in it. Runs on every scroll frame of
 * a nested drawer, so it writes to the popup directly instead of rendering. What
 * shows meanwhile are the animations from `followTrack`.
 */
export function useDrawerStack(
  popupRef: React.RefObject<HTMLDivElement | null>,
  shadeRef: React.RefObject<HTMLDivElement | null>,
  open: boolean,
  direction: DrawerDirection,
): {
  stackValue: DrawerStackContextValue;
  reportOwnState: (state: DrawerScrollState) => void;
  publishStack: () => void;
} {
  const context = React.useContext(DrawerStackContext);
  // Drawers from different edges have no edge in common to line up.
  const parent = context?.direction === direction ? context : null;
  const ownRef = React.useRef<DrawerScrollState | null>(null);
  const id = React.useId();
  // The drawers nested in this one, oldest first. One can open before another is gone.
  const childrenRef = React.useRef(new Map<string, DrawerStackState>());
  const isOpenRef = React.useRef(open);
  const followerRef = React.useRef<
    Follower & {
      /** This drawer's size when the track was made. */
      size: number;
      /** The same track, for the drawer behind. */
      ownTrack: DrawerStackState["track"];
    }
  >({ track: null, animations: [], size: 0, ownTrack: null });

  const publish = React.useCallback(
    (resize?: DrawerResize) => {
      const own = ownRef.current;
      const child = Array.from(childrenRef.current.values()).at(-1);
      const popup = popupRef.current;
      const shade = shadeRef.current;
      if (!own || !popup || !shade) return;

      const place = child ? getPlaceBehind(own, child) : getFrontPlace(own);
      const isOpen = isOpenRef.current;
      // An animation left on a closing popup would hold back its exit.
      const track = isOpen ? (child ? child.track : own.track) : null;
      const follower = followerRef.current;

      const arrange = ({ front, depth }: DrawerStackPlace): void => {
        popup.style.setProperty("--drawer-ahead", `${front - own.size}px`);
        popup.style.setProperty("--drawer-depth", `${depth}`);
        // Here too, since WebKit misses changes to a value that this inherits.
        shade.style.setProperty("--drawer-depth", `${depth}`);
      };

      updateFollower(follower, [popup, shade], {
        track,
        isNewTrack:
          follower.track !== track ||
          (child !== undefined && follower.size !== own.size),
        prepare: () => {
          popup.toggleAttribute("data-stacked", child !== undefined);
          popup.toggleAttribute("data-nested-dragging", child?.track != null);
          popup.toggleAttribute(
            "data-revealed",
            child !== undefined &&
              child.leaving * child.front >= REVEAL_DISTANCE,
          );
          if (child?.resize) popup.dataset.nestedResize = child.resize;
          else delete popup.dataset.nestedResize;
        },
        follow: () => {
          follower.size = own.size;
          follower.ownTrack = null;
          if (!isOpen) return [];
          if (!child) {
            if (own.track) {
              follower.ownTrack = mapTrack(own.track, getFrontPlace);
            }
            return [];
          }
          if (!child.track) return [];
          const isUneven =
            own.size > child.front &&
            child.track.stops.some(({ leaving }) => leaving > 0);
          follower.ownTrack = mapTrack(
            isUneven ? splitTrack(child.track, TRACK_STEPS) : child.track,
            (stop) => getPlaceBehind(own, stop),
          );
          return followTrack(
            follower.ownTrack,
            [
              [popup, ["translate", "scale"]],
              [shade, ["opacity"]],
            ],
            arrange,
          );
        },
        apply: () => {
          if (child) {
            arrange(place);
            return;
          }
          popup.style.removeProperty("--drawer-ahead");
          popup.style.removeProperty("--drawer-depth");
          shade.style.removeProperty("--drawer-depth");
        },
      });
      if (isOpen && !isEntering(popup)) {
        parent?.update(id, { ...place, track: follower.ownTrack, resize });
      }
    },
    [id, parent, popupRef, shadeRef],
  );

  const reportOwnState = React.useCallback(
    (state: DrawerScrollState) => {
      ownRef.current = state;
      publish(state.resize);
    },
    [publish],
  );

  const stackValue = React.useMemo<DrawerStackContextValue>(
    () => ({
      direction,
      update: (childId, child) => {
        if (child) childrenRef.current.set(childId, child);
        else childrenRef.current.delete(childId);
        publish(child?.resize);
      },
    }),
    [direction, publish],
  );

  React.useLayoutEffect(() => {
    isOpenRef.current = open;
    if (!open) return;
    publish();
    return () => {
      isOpenRef.current = false;
      publish();
      parent?.update(id, null);
    };
  }, [id, open, parent, publish]);

  const publishStack = React.useCallback(() => publish(), [publish]);
  return { stackValue, reportOwnState, publishStack };
}

/**
 * Calls back when a drawer starts to slide in or out. It slides in a little after
 * it's open, and whatever makes way for it has to wait for that. If the page is busy
 * in between, it would be there long before the drawer, with a gap where that goes.
 */
export function useSlideStart(
  popupRef: React.RefObject<HTMLDivElement | null>,
  onSlideStart: (isEntering: boolean) => void,
): void {
  React.useLayoutEffect(() => {
    const popup = popupRef.current;
    if (!popup) return;
    const observer = new MutationObserver(() => {
      if (popup.hasAttribute(EXITING)) onSlideStart(false);
      else if (!isEntering(popup)) onSlideStart(true);
    });
    observer.observe(popup, { attributeFilter: [ENTERING, EXITING] });
    return () => observer.disconnect();
  }, [popupRef, onSlideStart]);
}
