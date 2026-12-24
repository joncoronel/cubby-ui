import * as React from "react";

import { TYPING_SELECTOR } from "../lib/drawer-utils";

/** Smaller differences are the browser's own bars, not a keyboard. */
const MIN_KEYBOARD_HEIGHT = 100;

export interface UseSafariKeyboardOptions {
  popupRef: React.RefObject<HTMLElement | null>;
  /** For an open drawer that touches the bottom of the screen. */
  enabled: boolean;
  /** Whether the page can't be scrolled meanwhile. */
  isPageLocked: boolean;
}

/**
 * Makes up for two things that Safari does on iPhones and iPads when the keyboard
 * opens.
 *
 * It cuts anything `position: fixed` off right above the keyboard. That has
 * see-through edges, where the page would show. Only something that belongs to the
 * page itself gets drawn that far down, so an element there continues the drawer.
 * It has to be `position: absolute`, and gets the ref that this returns.
 *
 * And it scrolls the page to reveal the field, even while that is locked, and
 * leaves it there.
 */
export function useSafariKeyboard({
  popupRef,
  enabled,
  isPageLocked,
}: UseSafariKeyboardOptions): React.RefObject<HTMLDivElement | null> {
  const backingRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const { visualViewport } = window;
    const isMobileSafari = CSS.supports("-webkit-touch-callout", "none");
    if (!enabled || !visualViewport || !isMobileSafari) return;

    const popup = popupRef.current;
    // Where it ends, in page coordinates. It can make a short page taller, and if
    // that got shorter again, Safari would move the page back down.
    let end = 0;
    // Set as long as this drawer is the one with the keyboard.
    let scrollBefore: number | null = null;

    const restoreScroll = (): void => {
      if (isPageLocked && scrollBefore !== null) {
        window.scrollTo({ top: scrollBefore, behavior: "instant" });
      }
      scrollBefore = null;
    };

    const update = (): void => {
      const backing = backingRef.current;
      if (!backing || !popup) return;
      const pageHeight = Math.max(
        window.innerHeight,
        document.documentElement.clientHeight,
      );
      const covered = pageHeight - visualViewport.height;
      const isKeyboardOpen =
        visualViewport.scale <= 1.01 && covered > MIN_KEYBOARD_HEIGHT;
      // Safari moves the page up along with the keyboard, before it tells. So this
      // waits right below the screen as soon as a text field has focus.
      const focused = document.activeElement;
      const isTyping =
        popup.contains(focused) && focused?.matches(TYPING_SELECTOR);
      if (isTyping) scrollBefore ??= window.scrollY;
      else if (!isKeyboardOpen) restoreScroll();
      backing.hidden = scrollBefore === null;
      if (backing.hidden) {
        end = 0;
        return;
      }

      backing.style.background = getComputedStyle(popup).backgroundColor;
      const origin =
        backing.getBoundingClientRect().top +
        window.scrollY -
        backing.offsetTop;
      const start = isKeyboardOpen
        ? Math.floor(visualViewport.pageTop + visualViewport.height)
        : window.scrollY + pageHeight;
      end = Math.max(end, start + pageHeight / 2);
      backing.style.top = `${start - origin}px`;
      backing.style.height = `${end - start}px`;
    };

    update();
    popup?.addEventListener("focusin", update);
    visualViewport.addEventListener("resize", update);
    visualViewport.addEventListener("scroll", update);
    return () => {
      popup?.removeEventListener("focusin", update);
      visualViewport.removeEventListener("resize", update);
      visualViewport.removeEventListener("scroll", update);
      restoreScroll();
    };
  }, [popupRef, enabled, isPageLocked]);

  return backingRef;
}
