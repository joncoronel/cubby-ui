"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import type { DrawerScrollState } from "./hooks/use-drawer-scroll";
import {
  followTrack,
  getTransitions,
  updateFollower,
  type Follower,
} from "./lib/drawer-track";
import {
  getAxis,
  getPageHeight,
  isInverted,
  type DrawerDirection,
} from "./lib/drawer-utils";

type IndentState = Pick<DrawerScrollState, "expansion" | "track"> & {
  direction: DrawerDirection;
};

const DrawerIndentContext = React.createContext<
  ((id: string, state: IndentState | null) => void) | null
>(null);

/** How much the page shrinks without `--drawer-indent-shrink`. */
const DEFAULT_SHRINK = 0.05;
/**
 * How far the page has to have sunk (0-1) for round corners. They'd show at the
 * corners of the screen once a drawer is almost swiped away.
 */
const ROUND_FROM = 0.35;

/**
 * Wraps the page, and lets it sink back behind the drawers opened from inside
 * it. Runs on every scroll frame of a drawer, so it writes to the element
 * instead of rendering.
 */
function DrawerIndent({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const statesRef = React.useRef(new Map<string, IndentState>());
  const followerRef = React.useRef<Follower>({ track: null, animations: [] });
  const directionRef = React.useRef<DrawerDirection>("bottom");

  const measure = React.useCallback((): void => {
    const root = rootRef.current;
    const page = root?.firstElementChild as HTMLElement | null | undefined;
    if (!root || !page) return;
    // Only goes by the part of the page on screen.
    const {
      top: offset,
      bottom: end,
      width,
      height,
    } = root.getBoundingClientRect();
    const top = Math.max(0, -offset);
    const bottom = Math.max(0, end - getPageHeight());
    const visible = height - top - bottom;

    const direction = directionRef.current;
    const isVertical = getAxis(direction) === "y";
    const [length, breadth] = isVertical ? [visible, width] : [width, visible];

    // `className` and `style` end up on the page.
    const settings = getComputedStyle(page);
    const amount = parseFloat(
      settings.getPropertyValue("--drawer-indent-shrink"),
    );
    const half = breadth / 2;
    const ratio = window.devicePixelRatio;
    // In whole device pixels, for sharp edges.
    const gap =
      Math.round(
        half * (Number.isNaN(amount) ? DEFAULT_SHRINK : amount) * ratio,
      ) / ratio;
    const shrink = half > 0 ? gap / half : 0;
    // The smaller page may not reach the edge of the screen behind the drawer,
    // so its color continues there.
    const spill = Math.ceil(
      Math.max(0, length * shrink - gap) / (1 - shrink) + 1,
    );

    // Shrinking toward a point this far from the edge across from the drawer
    // gives that edge the same gap as the two next to it.
    const start = isInverted(direction) ? length - half : half;
    const x = isVertical ? half : start;
    const y = top + (isVertical ? start : half);
    const inset = {
      top: `${top}px`,
      right: "0px",
      bottom: `${bottom}px`,
      left: "0px",
    };
    // Far enough for the corners there to be off screen.
    inset[direction] = `calc(-${spill}px - var(--drawer-indent-round))`;
    const values = {
      scale: `${1 - shrink}`,
      origin: `${x}px ${y}px`,
      inset: `${inset.top} ${inset.right} ${inset.bottom} ${inset.left}`,
      spill: `0 0 0 ${spill}px ${settings.backgroundColor}`,
    };
    for (const [name, value] of Object.entries(values)) {
      page.style.setProperty(`--drawer-indent-${name}`, value);
    }
  }, []);

  const update = React.useCallback(
    (id: string, state: IndentState | null): void => {
      const root = rootRef.current;
      const page = root?.firstElementChild as HTMLElement | null | undefined;
      if (!root || !page) return;
      const states = statesRef.current;
      if (state) states.set(id, state);
      else states.delete(id);

      const all = Array.from(states.values());
      const sunk = Math.max(0, ...all.map(({ expansion }) => expansion));
      const moving = all.find((other) => other.track !== null);
      const isActive = root.hasAttribute("data-active");
      // The page has nothing to follow with until it's active.
      const track = sunk > 0 || isActive ? (moving?.track ?? null) : null;

      const open = all.filter(({ expansion }) => expansion > 0);
      if (
        open.length > 0 &&
        open.every(({ direction }) => direction !== directionRef.current)
      ) {
        directionRef.current = open[0].direction;
        if (isActive) measure();
      }
      if (sunk > 0 && !isActive) {
        measure();
        root.setAttribute("data-active", "");
        // So that the page slides from its full size.
        page.getBoundingClientRect();
      }

      const sink = (value: number): void =>
        page.style.setProperty("--drawer-sunk", `${value}`);
      updateFollower(followerRef.current, [page], {
        track,
        prepare: () => {
          root.toggleAttribute("data-moving", moving !== undefined);
          root.toggleAttribute("data-round", sunk > ROUND_FROM);
        },
        follow: () => {
          if (!track) return [];
          const others = all
            .filter((other) => other !== moving)
            .map(({ expansion }) => expansion);
          return followTrack(track, [[page, ["scale"]]], ({ expansion }) =>
            sink(Math.max(expansion, ...others)),
          );
        },
        apply: () => sink(sunk),
      });

      if (sunk > 0 || !isActive) return;
      // This makes `position: fixed` in the page follow the page, so it ends
      // with the transition.
      const transitions = getTransitions([page]);
      void Promise.allSettled(transitions.map(({ finished }) => finished)).then(
        () => {
          const isStillUp = Array.from(states.values()).every(
            ({ expansion }) => expansion === 0,
          );
          if (isStillUp) root.removeAttribute("data-active");
        },
      );
    },
    [measure],
  );

  React.useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const handleChange = (): void => {
      if (root.hasAttribute("data-active")) measure();
    };
    const observer = new ResizeObserver(handleChange);
    observer.observe(root);
    window.addEventListener("resize", handleChange);
    // The page can scroll as soon as the drawer starts to close.
    window.addEventListener("scroll", handleChange, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", handleChange);
      window.removeEventListener("scroll", handleChange);
    };
  }, [measure]);

  return (
    <DrawerIndentContext.Provider value={update}>
      <div ref={rootRef} data-slot="drawer-indent" className="relative">
        <div
          {...props}
          data-slot="drawer-indent-page"
          className={cn("bg-background relative", className)}
        >
          {children}
        </div>
      </div>
    </DrawerIndentContext.Provider>
  );
}

/** Reports a drawer to the `DrawerIndent` around it, if there is one. */
function useDrawerIndent(
  open: boolean,
  isModal: boolean,
  direction: DrawerDirection,
): {
  isIndented: boolean;
  reportIndent: (state: DrawerScrollState) => void;
} {
  const update = React.useContext(DrawerIndentContext);
  const id = React.useId();
  const isActive = open && isModal && update !== null;
  const isActiveRef = React.useRef(isActive);

  const reportIndent = React.useCallback(
    (state: DrawerScrollState) => {
      if (isActiveRef.current) update?.(id, { ...state, direction });
    },
    [update, id, direction],
  );

  React.useLayoutEffect(() => {
    isActiveRef.current = isActive;
    if (!isActive) return;
    return () => {
      isActiveRef.current = false;
      update?.(id, null);
    };
  }, [isActive, update, id]);

  return { isIndented: isModal && update !== null, reportIndent };
}

export { DrawerIndent, useDrawerIndent };
