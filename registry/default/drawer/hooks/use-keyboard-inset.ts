import * as React from "react";
import { flushSync } from "react-dom";

import {
  getPageHeight,
  isMobileFirefox,
  MIN_KEYBOARD_HEIGHT,
  opensKeyboard,
} from "../lib/drawer-utils";

/** How long a panning page has to hold still before the drawer follows it. */
const SETTLE_DELAY = 80;

interface KeyboardInset {
  /** Height of the software keyboard in px, or 0 while it's closed. */
  height: number;
  /** Height of the page above the keyboard in px, or 0 while it's closed. */
  room: number;
  /**
   * How much of the layout viewport's bottom the keyboard covers. Less than
   * `height` once the browser has panned the page to the focused field.
   */
  inset: number;
}

const CLOSED: KeyboardInset = { height: 0, room: 0, inset: 0 };

/** How many open drawers have the keyboard overlay the page. */
let overlayCount = 0;
let restoreViewport: (() => void) | undefined;

/**
 * Has the keyboard cover the page without resizing or panning it. Unlike
 * `navigator.virtualKeyboard`, the viewport tag works without HTTPS.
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

/** Measures the keyboard that overlays the page. Null outside of Chromium. */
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

  // Chrome only updates the height while the keyboard overlays the page, so it
  // can be left over from a drawer that closed along with it.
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
 * values for its exit.
 */
export function useKeyboardInset(
  enabled: boolean,
  open: boolean,
): KeyboardInset {
  const [keyboard, setKeyboard] = React.useState(CLOSED);
  const probeRef = React.useRef<KeyboardProbe | null>(null);

  // Otherwise the browser pans the page while the drawer moves, and the two add
  // up. Lasts until the drawer has unmounted, or the page would resize during
  // its exit.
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

      const pageHeight = probe ? window.innerHeight : getPageHeight();
      const covered = Math.round(
        Math.max(pageHeight - visualViewport.height, probe?.getHeight() ?? 0),
      );
      // Safari moves the page back down as the keyboard starts to close, but
      // reports its height until it's gone. The drawer would go up once more.
      const isClosing = !probe && !opensKeyboard(document.activeElement);
      const isOpen = covered > MIN_KEYBOARD_HEIGHT && !isClosing;
      if (!isOpen || window.innerWidth !== closedWidth) {
        closedHeight = documentElement.clientHeight;
        closedWidth = window.innerWidth;
      }

      // Android Chrome: the keyboard brings a hidden toolbar back, but every
      // viewport size is still reported without it. The only sign is the page
      // growing taller.
      const toolbar = Math.max(0, documentElement.clientHeight - closedHeight);
      const height = covered + toolbar;
      const next = isOpen
        ? {
            height,
            room: pageHeight - height,
            inset: Math.max(0, height - Math.round(visualViewport.offsetTop)),
          }
        : CLOSED;
      // A frame after the resize, the drawer would show up in between.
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

    // Other browsers can pan the page in small steps while the keyboard opens,
    // and following each would throw the drawer around. Firefox only starts a
    // moment later, so it has to wait even without a pan.
    let timer: ReturnType<typeof setTimeout>;
    const handleChange = (): void => {
      clearTimeout(timer);
      const isStill = visualViewport.offsetTop < 1 && !isMobileFirefox();
      if (probe || isStill) update();
      else timer = setTimeout(update, SETTLE_DELAY);
    };

    // Safari only reports a closing keyboard once it's gone. The drawer goes
    // down as soon as no field has focus.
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
