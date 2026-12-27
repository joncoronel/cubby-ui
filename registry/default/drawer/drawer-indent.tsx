"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import type { DrawerScrollState } from "./hooks/use-drawer-scroll";
import { followTrack, updateFollower, type Follower } from "./lib/drawer-track";
import type { DrawerDirection } from "./lib/drawer-utils";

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
/** The edge that the page moves away from, by the side of the drawer. */
const OPPOSITE = {
  bottom: "top",
  top: "bottom",
  right: "left",
  left: "right",
} as const;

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
    const page = root?.firstElementChild;
    if (!root || !page) return;
    // Only goes by the part of the page on screen.
    const { top: y, bottom: end, width, height } = root.getBoundingClientRect();
    const top = Math.max(0, -y);
    const bottom = Math.max(0, end - window.innerHeight);
    const visible = height - top - bottom;

    const from = OPPOSITE[directionRef.current];
    const isSide = from === "left" || from === "right";
    const isStart = from === "top" || from === "left";
    const [length, breadth] = isSide ? [width, visible] : [visible, width];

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

    const shift = isStart ? gap : -gap;
    const reach = isStart ? spill : -spill;
    const inset = { top, right: 0, bottom, left: 0 };
    inset[directionRef.current] = -spill;
    const values = {
      scale: 1 - shrink,
      x: `${isSide ? shift : 0}px`,
      y: `${isSide ? 0 : shift}px`,
      origin: isSide
        ? `${from} ${top + visible / 2}px`
        : `50% ${isStart ? top : height - bottom}px`,
      inset: `${inset.top}px ${inset.right}px ${inset.bottom}px ${inset.left}px`,
      spill: `${isSide ? reach : 0}px ${isSide ? 0 : reach}px ${settings.backgroundColor}`,
    };
    root.setAttribute("data-from", from);
    for (const [name, value] of Object.entries(values)) {
      root.style.setProperty(`--drawer-indent-${name}`, `${value}`);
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

      if (sunk > 0 && !isActive) {
        directionRef.current = state?.direction ?? directionRef.current;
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
          return followTrack(
            track,
            [[page, ["scale", "translate"]]],
            ({ expansion }) => sink(Math.max(expansion, ...others)),
          );
        },
        apply: () => sink(sunk),
      });

      if (sunk > 0 || !isActive) return;
      // This makes `position: fixed` in the page follow the page, so it ends
      // with the animation.
      const animations = page.getAnimations?.() ?? [];
      void Promise.allSettled(animations.map(({ finished }) => finished)).then(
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
    // Only while it shows, since the whole page inherits these.
    const handleResize = (): void => {
      if (rootRef.current?.hasAttribute("data-active")) measure();
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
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
