import * as React from "react";
import { flushSync } from "react-dom";

/** Smaller differences are the browser's own bars, not a keyboard. */
const MIN_KEYBOARD_HEIGHT = 100;
/** How long a panning page has to hold still before the drawer follows it. */
const SETTLE_DELAY = 80;

export interface KeyboardInset {
  /** Height of the software keyboard in px, or 0 while it's closed. */
  height: number;
  /** Height of the page left above the keyboard in px, or 0 while it's closed. */
  room: number;
  /**
   * How much of the layout viewport's bottom the keyboard covers. Less than
   * `height` when the browser has panned the page to reveal the focused field.
   */
  inset: number;
}

const CLOSED: KeyboardInset = { height: 0, room: 0, inset: 0 };

/** How many open drawers have the keyboard overlay the page. */
let overlayCount = 0;
let restoreViewport: (() => void) | undefined;

/**
 * Has the keyboard cover the page without resizing it or panning it to the
 * focused field. The viewport tag does what `navigator.virtualKeyboard` would,
 * but works without HTTPS too.
 */
function overlayKeyboard(): () => void {
  overlayCount++;
  if (overlayCount === 1) {
    const meta = document.querySelector<HTMLMetaElement>("meta[name=viewport]");
    if (meta) {
      const { content } = meta;
      meta.content = `${content}, interactive-widget=overlays-content`;
      restoreViewport = () => {
        meta.content = content;
      };
    }
  }
  return () => {
    overlayCount--;
    if (overlayCount > 0) return;
    restoreViewport?.();
    restoreViewport = undefined;
  };
}

/**
 * An element as tall as the keyboard that overlays the page, or null in browsers
 * that don't share its height (anything but Chromium).
 */
function createKeyboardProbe(): HTMLElement | null {
  const probe = document.createElement("div");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText =
    "position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:env(keyboard-inset-height,1px)";
  document.body.append(probe);
  // Unsupported, it falls back to 1px.
  if (probe.offsetHeight !== 1) return probe;
  probe.remove();
  return null;
}

/**
 * Tracks the software keyboard while the drawer is `open`, and keeps the last
 * values afterwards, so a closing drawer leaves from where it was.
 */
export function useKeyboardInset(
  enabled: boolean,
  open: boolean,
): KeyboardInset {
  const [keyboard, setKeyboard] = React.useState(CLOSED);
  const probeRef = React.useRef<HTMLElement | null>(null);

  // Otherwise the browser pans the page to the focused field while the drawer
  // moves, and the two add up. Lasts until the drawer has unmounted: handing the
  // keyboard back any sooner resizes the page while the drawer slides out.
  React.useEffect(() => {
    if (!enabled) return;
    const probe = createKeyboardProbe();
    if (!probe) return;
    probeRef.current = probe;
    const restore = overlayKeyboard();
    return () => {
      probeRef.current = null;
      probe.remove();
      restore();
    };
  }, [enabled]);

  React.useEffect(() => {
    const visualViewport = window.visualViewport;
    if (!enabled || !open || !visualViewport) return;
    const probe = probeRef.current;

    const { documentElement } = document;
    let closedHeight = documentElement.clientHeight;
    let closedWidth = window.innerWidth;

    const update = (): void => {
      // Pinch zoom shrinks the visual viewport too.
      if (visualViewport.scale > 1.01) return;

      const covered = Math.round(
        Math.max(
          window.innerHeight - visualViewport.height,
          probe?.offsetHeight ?? 0,
        ),
      );
      const isOpen = covered > MIN_KEYBOARD_HEIGHT;
      if (!isOpen || window.innerWidth !== closedWidth) {
        closedHeight = documentElement.clientHeight;
        closedWidth = window.innerWidth;
      }

      // Android Chrome: opening the keyboard brings a hidden toolbar back, but
      // every viewport size is still reported as if it were hidden. The page
      // growing taller than it was is the only sign of it, and by how much.
      const toolbar = Math.max(0, documentElement.clientHeight - closedHeight);
      const height = covered + toolbar;
      const next = isOpen
        ? {
            height,
            room: window.innerHeight - height,
            inset: Math.max(0, height - Math.round(visualViewport.offsetTop)),
          }
        : CLOSED;
      // In the same frame as the resize that caused it. A frame later, the drawer
      // would show up in between.
      flushSync(() => {
        setKeyboard((previous) =>
          previous.height === next.height &&
          previous.room === next.room &&
          previous.inset === next.inset
            ? previous
            : next,
        );
      });
    };

    // Everywhere else the browser pans in small steps while the keyboard opens,
    // and following each one would throw the drawer around.
    let timer: ReturnType<typeof setTimeout>;
    const handleChange = (): void => {
      clearTimeout(timer);
      if (probe) update();
      else timer = setTimeout(update, SETTLE_DELAY);
    };

    queueMicrotask(update);
    visualViewport.addEventListener("resize", handleChange);
    visualViewport.addEventListener("scroll", handleChange);
    const observer = probe && new ResizeObserver(update);
    if (probe) observer?.observe(probe);
    return () => {
      clearTimeout(timer);
      observer?.disconnect();
      visualViewport.removeEventListener("resize", handleChange);
      visualViewport.removeEventListener("scroll", handleChange);
    };
  }, [enabled, open]);

  return keyboard;
}
