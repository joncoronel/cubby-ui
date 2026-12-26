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
const EDGES = ["top", "bottom"];
const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"];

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
  const sheetRef = React.useRef<HTMLDivElement>(null);
  const statesRef = React.useRef(new Map<string, IndentState>());
  const followerRef = React.useRef<Follower>({ track: null, animations: [] });

  const directionRef = React.useRef<DrawerDirection>("bottom");

  /** Only goes by the part of the page on screen. */
  const measure = React.useCallback((): void => {
    const root = rootRef.current;
    const page = sheetRef.current?.firstElementChild;
    if (!root || !page) return;
    const { top: y, bottom: end, width, height } = root.getBoundingClientRect();
    const top = Math.max(0, -y);
    const bottom = Math.max(0, end - window.innerHeight);
    const visible = height - top - bottom;

    // Shrinking toward a point half its width from the edge across from the
    // drawer gives that edge the same gap as the sides.
    const side = width / 2;
    const near = Math.min(side, visible);
    const above = {
      bottom: near,
      top: visible - near,
      left: Math.max(near, visible / 2),
      right: Math.max(near, visible / 2),
    }[directionRef.current];
    // In whole device pixels, or each piece around the page would be rounded on
    // its own.
    const snap = (length: number): number =>
      Math.ceil(length * window.devicePixelRatio) / window.devicePixelRatio;
    // `className` and `style` end up on the page.
    const settings = getComputedStyle(page);
    const amount = parseFloat(
      settings.getPropertyValue("--drawer-indent-shrink"),
    );
    const gap = snap(side * (Number.isNaN(amount) ? DEFAULT_SHRINK : amount));
    const shrink = side > 0 ? gap / side : 0;
    const values = {
      scale: 1 - shrink,
      top: `${top}px`,
      bottom: `${bottom}px`,
      origin: `${top + above}px`,
      corner: settings.getPropertyValue("--drawer-indent-radius"),
      // On a wide page, the edge pieces cover the rest.
      "gap-side": `${gap}px`,
      "gap-top": `${Math.max(gap, snap(shrink * above))}px`,
      "gap-bottom": `${Math.max(gap, snap(shrink * (visible - above)))}px`,
    };
    for (const [name, value] of Object.entries(values)) {
      root.style.setProperty(`--drawer-indent-${name}`, `${value}`);
    }
  }, []);

  const update = React.useCallback(
    (id: string, state: IndentState | null): void => {
      const root = rootRef.current;
      const sheet = sheetRef.current;
      if (!root || !sheet) return;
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
        sheet.getBoundingClientRect();
      }

      // The page, and the pieces that cover its edges and corners.
      const [, ...scaled] = Array.from(root.children) as HTMLElement[];
      // On each, since WebKit misses changes to a value they inherit.
      const sink = (value: number): void => {
        for (const element of scaled) {
          element.style.setProperty("--drawer-sunk", `${value}`);
        }
      };
      updateFollower(followerRef.current, scaled, {
        track,
        prepare: () => {
          root.toggleAttribute("data-moving", moving !== undefined);
        },
        follow: () => {
          if (!track) return [];
          const others = all
            .filter((other) => other !== moving)
            .map(({ expansion }) => expansion);
          return followTrack(
            track,
            scaled.map((element) => [element, ["scale"]]),
            ({ expansion }) => sink(Math.max(expansion, ...others)),
          );
        },
        apply: () => sink(sunk),
      });

      if (sunk > 0 || !isActive) return;
      // This makes `position: fixed` in the page follow the page, so it ends
      // with the animation.
      const animations = sheet.getAnimations?.() ?? [];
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
          aria-hidden
          data-slot="drawer-indent-background"
          className="absolute inset-0 bg-black"
        />
        <div
          ref={sheetRef}
          data-slot="drawer-indent-sheet"
          className="relative"
        >
          <div
            {...props}
            data-slot="drawer-indent-page"
            className={cn("bg-background relative", className)}
          >
            {children}
          </div>
        </div>
        {EDGES.map((edge) => (
          <div
            key={edge}
            aria-hidden
            data-slot="drawer-indent-edge"
            data-edge={edge}
          />
        ))}
        {CORNERS.map((corner) => (
          <div
            key={corner}
            aria-hidden
            data-slot="drawer-indent-corner"
            data-corner={corner}
          />
        ))}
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
