"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import type { DrawerScrollState } from "./hooks/use-drawer-scroll";
import {
  followTrack,
  getTransitions,
  holdTransitions,
  unfollowTrack,
} from "./lib/drawer-track";

type IndentState = Pick<DrawerScrollState, "expansion" | "track">;

const DrawerIndentContext = React.createContext<
  ((id: string, state: IndentState | null) => void) | null
>(null);

const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"];

/**
 * Wraps the page, and lets it sink back behind the drawers opened from inside
 * it. Runs on every scroll frame of a drawer, so it writes to the element
 * directly instead of rendering.
 */
function DrawerIndent({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "ref">) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const sheetRef = React.useRef<HTMLDivElement>(null);
  const statesRef = React.useRef(new Map<string, IndentState>());
  const followRef = React.useRef<{
    track: IndentState["track"];
    animations: Animation[];
  }>({ track: null, animations: [] });

  /** Keeps to the part of the page on screen, however far that is scrolled. */
  const measure = React.useCallback((): void => {
    const root = rootRef.current;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    const top = Math.max(0, -rect.top);
    const bottom = Math.max(0, rect.bottom - window.innerHeight);
    root.style.setProperty("--drawer-indent-top", `${top}px`);
    root.style.setProperty("--drawer-indent-bottom", `${bottom}px`);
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
      // The page has no styles to follow with until it's active.
      const track = sunk > 0 || isActive ? (moving?.track ?? null) : null;
      const follow = followRef.current;
      const isNewTrack = follow.track !== track;
      if (isNewTrack) unfollowTrack(follow.animations);
      root.toggleAttribute("data-moving", moving !== undefined);

      if (sunk > 0 && !isActive) {
        measure();
        root.setAttribute("data-active", "");
        // So that the page starts out at its full size, and slides from there.
        sheet.getBoundingClientRect();
      }

      const corners = sheet.querySelectorAll<HTMLElement>(
        ":scope > [data-slot=drawer-indent-corner]",
      );
      const scaled = [sheet, ...corners];
      // On each of them, since WebKit misses changes to a value they inherit.
      const sink = (value: number): void => {
        for (const element of scaled) {
          element.style.setProperty("--drawer-sunk", `${value}`);
        }
      };
      if (isNewTrack) {
        const others = all
          .filter((other) => other !== moving)
          .map(({ expansion }) => expansion);
        followRef.current = {
          track,
          animations: track
            ? followTrack(
                track,
                scaled.map((element) => [element, ["scale"]]),
                ({ expansion }) => sink(Math.max(expansion, ...others)),
              )
            : [],
        };
      }
      const before = track ? null : getTransitions(scaled);
      sink(sunk);
      if (before) holdTransitions(scaled, before);

      if (sunk > 0 || !isActive) return;
      // Anything `position: fixed` in the page follows the page while this is
      // on, so it's only on for as long as it shows.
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
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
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
          {CORNERS.map((corner) => (
            <div
              key={corner}
              aria-hidden
              data-slot="drawer-indent-corner"
              data-corner={corner}
            />
          ))}
        </div>
      </div>
    </DrawerIndentContext.Provider>
  );
}

/** Reports a drawer to the `DrawerIndent` around it, if there is one. */
function useDrawerIndent(
  open: boolean,
  isModal: boolean,
): {
  isIndented: boolean;
  reportIndent: (state: IndentState) => void;
} {
  const update = React.useContext(DrawerIndentContext);
  const id = React.useId();
  const isActive = open && isModal && update !== null;
  const isActiveRef = React.useRef(isActive);

  const reportIndent = React.useCallback(
    (state: IndentState) => {
      if (isActiveRef.current) update?.(id, state);
    },
    [update, id],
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
