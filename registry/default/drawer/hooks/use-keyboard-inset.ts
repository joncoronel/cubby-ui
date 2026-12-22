import * as React from "react";

/** Smaller differences are the browser's own bars, not a keyboard. */
const MIN_KEYBOARD_HEIGHT = 100;

export interface KeyboardInset {
  /** Height of the software keyboard in px, or 0 while it's closed. */
  height: number;
  /**
   * How much of the layout viewport's bottom the keyboard covers. Less than
   * `height` when the browser has panned the page to reveal the focused field.
   */
  inset: number;
}

const CLOSED: KeyboardInset = { height: 0, inset: 0 };

/**
 * Tracks the software keyboard while `enabled`. Afterwards the height stays, so
 * a closing drawer keeps its size, and the inset is released.
 */
export function useKeyboardInset(enabled: boolean): KeyboardInset {
  const [keyboard, setKeyboard] = React.useState(CLOSED);

  React.useEffect(() => {
    const visualViewport = window.visualViewport;
    if (!enabled || !visualViewport) return;

    const { documentElement } = document;
    let closedHeight = documentElement.clientHeight;
    let closedWidth = window.innerWidth;

    const update = (): void => {
      // Pinch zoom shrinks the visual viewport too.
      if (visualViewport.scale > 1.01) return;

      const covered = Math.round(window.innerHeight - visualViewport.height);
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
            inset: Math.max(0, height - Math.round(visualViewport.offsetTop)),
          }
        : CLOSED;
      setKeyboard((previous) =>
        previous.height === next.height && previous.inset === next.inset
          ? previous
          : next,
      );
    };

    update();
    visualViewport.addEventListener("resize", update);
    visualViewport.addEventListener("scroll", update);
    return () => {
      visualViewport.removeEventListener("resize", update);
      visualViewport.removeEventListener("scroll", update);
    };
  }, [enabled]);

  return enabled ? keyboard : { height: keyboard.height, inset: 0 };
}
