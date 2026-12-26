import * as React from "react";
import { flushSync } from "react-dom";

import { isMobileFirefox, TYPING_SELECTOR } from "../lib/drawer-utils";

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

interface KeyboardProbe {
  /** As tall as the keyboard that overlays the page. */
  element: HTMLElement;
  getHeight: () => number;
}

/**
 * Measures the keyboard that overlays the page. Null in browsers that don't
 * share its height (anything but Chromium).
 */
function createKeyboardProbe(): KeyboardProbe | null {
  const element = document.createElement("div");
  element.setAttribute("aria-hidden", "true");
  element.style.cssText =
    "position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:env(keyboard-inset-height,1px)";
  document.body.append(element);
  // Unsupported, it falls back to 1px.
  if (element.offsetHeight === 1) {
    element.remove();
    return null;
  }

  // Chrome only updates the height while the keyboard overlays the page. After a
  // drawer that closed along with its keyboard, it's left over until it changes.
  let leftover = overlayCount > 0 ? 0 : element.offsetHeight;
  const getHeight = (): number => {
    const height = element.offsetHeight;
    if (height === leftover) return 0;
    leftover = 0;
    return height;
  };
  return { element, getHeight };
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
  const probeRef = React.useRef<KeyboardProbe | null>(null);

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
      probe.element.remove();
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

      // Safari on iPhones shrinks `innerHeight` along with the visual viewport.
      const pageHeight = probe
        ? window.innerHeight
        : Math.max(window.innerHeight, documentElement.clientHeight);
      const covered = Math.round(
        Math.max(pageHeight - visualViewport.height, probe?.getHeight() ?? 0),
      );
      // When it closes, Safari moves the page back down right away, but reports the
      // keyboard's height until it's gone. The drawer would go up once more.
      const isClosing =
        !probe && !document.activeElement?.matches(TYPING_SELECTOR);
      const isOpen = covered > MIN_KEYBOARD_HEIGHT && !isClosing;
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
            room: pageHeight - height,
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

    // Everywhere else the browser can pan the page in small steps while the keyboard
    // opens, and following each one would throw the drawer around. Firefox starts to
    // pan a moment after the keyboard, so even without a pan it has to wait.
    let timer: ReturnType<typeof setTimeout>;
    const handleChange = (): void => {
      clearTimeout(timer);
      const isStill = visualViewport.offsetTop < 1 && !isMobileFirefox();
      if (probe || isStill) update();
      else timer = setTimeout(update, SETTLE_DELAY);
    };

    // Safari only reports a closing keyboard once it's gone. The drawer goes down
    // along with it, as soon as no field has focus anymore.
    let frame = 0;
    const handleFocusChange = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(handleChange);
    };

    queueMicrotask(update);
    visualViewport.addEventListener("resize", handleChange);
    visualViewport.addEventListener("scroll", handleChange);
    const observer = probe && new ResizeObserver(update);
    if (probe) {
      observer?.observe(probe.element);
    } else {
      document.addEventListener("focusin", handleFocusChange);
      document.addEventListener("focusout", handleFocusChange);
    }
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", handleFocusChange);
      document.removeEventListener("focusout", handleFocusChange);
      observer?.disconnect();
      visualViewport.removeEventListener("resize", handleChange);
      visualViewport.removeEventListener("scroll", handleChange);
    };
  }, [enabled, open]);

  return keyboard;
}
