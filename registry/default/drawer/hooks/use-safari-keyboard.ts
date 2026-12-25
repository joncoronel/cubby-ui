import * as React from "react";

import { isMobileSafari, TYPING_SELECTOR } from "../lib/drawer-utils";

/** Smaller differences are the browser's own bars, not a keyboard. */
const MIN_KEYBOARD_HEIGHT = 100;
/** Longer than the drawer takes to slide to its new place, in ms. */
const SLIDE_TIME = 500;
/** Input types that don't bring up the keyboard. */
const NO_KEYBOARD_TYPES =
  /^(button|checkbox|color|date|datetime-local|file|image|month|radio|range|reset|submit|time|week)$/;

function opensKeyboard(target: EventTarget | null): target is HTMLElement {
  if (target instanceof HTMLInputElement) {
    return !target.disabled && !NO_KEYBOARD_TYPES.test(target.type);
  }
  if (target instanceof HTMLTextAreaElement) return !target.disabled;
  return target instanceof HTMLElement && target.isContentEditable;
}

/** How much of the screen the open keyboard covers, or 0. */
function getCovered(visualViewport: VisualViewport): number {
  const pageHeight = Math.max(
    window.innerHeight,
    document.documentElement.clientHeight,
  );
  const covered = pageHeight - visualViewport.height;
  const isOpen = visualViewport.scale <= 1.01 && covered > MIN_KEYBOARD_HEIGHT;
  return isOpen ? covered : 0;
}

/**
 * Keeps Safari from moving the page up to a field that gets focus, for a drawer
 * that makes room for the keyboard itself. The drawer would shoot up along with the
 * page, and then slide back down.
 */
export function useStillFocus(
  popupRef: React.RefObject<HTMLElement | null>,
  enabled: boolean,
): void {
  React.useEffect(() => {
    const popup = popupRef.current;
    const { visualViewport } = window;
    if (!enabled || !popup || !visualViewport || !isMobileSafari()) return;

    let isFocusing = false;

    // Gives a field focus before Safari does. `preventScroll` alone isn't enough:
    // Safari also goes by where the field is at that moment, and only leaves the page
    // alone if that is nowhere near the screen.
    const takeFocus = (field: EventTarget | null): boolean => {
      if (isFocusing || visualViewport.scale > 1.01) return false;
      if (!opensKeyboard(field) || !popup.contains(field)) return false;
      if (field === document.activeElement) return false;

      const { transition, opacity, transform } = field.style;
      isFocusing = true;
      field.style.transition = "none";
      field.style.opacity = "0";
      field.style.transform = "translateY(-2000px)";
      field.focus({ preventScroll: true });
      Object.assign(field.style, { transition, opacity, transform });
      isFocusing = false;

      // If the keyboard still has to open, the drawer does this once it has made
      // room.
      if (getCovered(visualViewport) > 0) {
        field.scrollIntoView({ block: "nearest" });
      }
      return true;
    };

    // The tap itself would still move the page afterwards.
    const handleMouseDown = (event: MouseEvent): void => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      if (takeFocus(event.target.closest(TYPING_SELECTOR))) {
        event.preventDefault();
      }
    };
    const handleClick = (event: MouseEvent): void => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const label = event.target.closest(
        `label, button, a, ${TYPING_SELECTOR}`,
      );
      if (label instanceof HTMLLabelElement && takeFocus(label.control)) {
        event.preventDefault();
      }
    };
    // The keyboard's arrows.
    const handleFocusOut = (event: FocusEvent): void => {
      takeFocus(event.relatedTarget);
    };

    popup.addEventListener("mousedown", handleMouseDown);
    popup.addEventListener("click", handleClick);
    popup.addEventListener("focusout", handleFocusOut);
    return () => {
      popup.removeEventListener("mousedown", handleMouseDown);
      popup.removeEventListener("click", handleClick);
      popup.removeEventListener("focusout", handleFocusOut);
    };
  }, [popupRef, enabled]);
}

export interface UseSafariKeyboardOptions {
  popupRef: React.RefObject<HTMLElement | null>;
  /** For an open drawer at the bottom of the screen. */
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
 * It has to be `position: absolute`, and gets the ref that this returns. A drawer
 * that keeps clear of the screen edge has no use for one.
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
    if (!enabled || !visualViewport || !isMobileSafari()) return;

    const popup = popupRef.current;
    // Where it ends, in page coordinates. It can make a short page taller, and if
    // that got shorter again, Safari would move the page back down.
    let end = 0;
    // Set as long as this drawer is the one with the keyboard.
    let scrollBefore: number | null = null;

    const restoreScroll = (): void => {
      if (!isPageLocked || scrollBefore === null) return;
      if (Math.abs(window.scrollY - scrollBefore) < 1) return;
      window.scrollTo({ top: scrollBefore, behavior: "instant" });
    };

    const update = (): void => {
      if (!popup) return;
      const pageHeight = Math.max(
        window.innerHeight,
        document.documentElement.clientHeight,
      );
      const isKeyboardOpen = getCovered(visualViewport) > 0;
      // Safari moves the page up along with the keyboard, before it tells. So this
      // waits right below the screen as soon as a text field has focus.
      const focused = document.activeElement;
      const isTyping =
        popup.contains(focused) && focused?.matches(TYPING_SELECTOR);
      if (isTyping) {
        scrollBefore ??= window.scrollY;
      } else {
        // Safari moves the drawer back down as soon as the keyboard starts to close.
        // The page has to go along, and not once the keyboard is gone.
        if (!isKeyboardOpen || visualViewport.offsetTop < 1) restoreScroll();
        if (!isKeyboardOpen) scrollBefore = null;
      }
      const backing = backingRef.current;
      if (!backing) return;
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
      const edge = isKeyboardOpen
        ? Math.floor(visualViewport.pageTop + visualViewport.height)
        : window.scrollY + pageHeight;
      // It would stick out above a drawer whose top is further down, now or at the
      // end of its slide. Safari can hold up this script until then.
      const top = popup.getBoundingClientRect().top + window.scrollY;
      const frame = popup.closest("[data-slot=drawer-frame]");
      const slide = frame
        ? getComputedStyle(frame).translate.split(" ")[1]
        : "";
      const lowest = top + Math.max(0, -(parseFloat(slide) || 0));
      const radius = parseFloat(getComputedStyle(popup).borderTopLeftRadius);
      const start = Math.max(edge, Math.ceil(lowest + (radius || 0)));
      end = Math.max(end, start + pageHeight / 2);
      backing.style.top = `${start - origin}px`;
      backing.style.height = `${end - start}px`;
    };

    let request = 0;
    const handleChange = (): void => {
      const start = performance.now();
      const follow = (): void => {
        update();
        const isSliding = performance.now() - start < SLIDE_TIME;
        if (scrollBefore !== null && isSliding) {
          request = requestAnimationFrame(follow);
        }
      };
      cancelAnimationFrame(request);
      follow();
    };

    handleChange();
    popup?.addEventListener("focusin", handleChange);
    popup?.addEventListener("focusout", handleChange);
    visualViewport.addEventListener("resize", handleChange);
    visualViewport.addEventListener("scroll", handleChange);
    return () => {
      cancelAnimationFrame(request);
      popup?.removeEventListener("focusin", handleChange);
      popup?.removeEventListener("focusout", handleChange);
      visualViewport.removeEventListener("resize", handleChange);
      visualViewport.removeEventListener("scroll", handleChange);
      restoreScroll();
    };
  }, [popupRef, enabled, isPageLocked]);

  return backingRef;
}
