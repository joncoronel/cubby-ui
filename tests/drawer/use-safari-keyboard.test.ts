import { act, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  useSafariKeyboard,
  useStillFocus,
} from "@/registry/default/drawer/hooks/use-safari-keyboard";

let popup: HTMLElement;
let backing: HTMLDivElement;
let visualViewport: EventTarget & {
  height: number;
  pageTop: number;
  scale: number;
};

function stubSafari(isMobileSafari: boolean): void {
  vi.stubGlobal("CSS", { supports: () => isMobileSafari });
}

function renderKeyboard(isPageLocked = true) {
  const popupRef = { current: popup };
  return renderHook(
    ({ enabled }) => {
      const ref = useSafariKeyboard({ popupRef, isPageLocked, enabled });
      ref.current = backing;
    },
    { initialProps: { enabled: true } },
  );
}

function getInput(): HTMLInputElement {
  return popup.querySelector("input")!;
}

/** Moves the page, and sets how much of it the keyboard leaves visible. */
function setViewport(height: number, scrollY: number): void {
  act(() => {
    vi.stubGlobal("scrollY", scrollY);
    visualViewport.height = height;
    visualViewport.pageTop = scrollY;
    visualViewport.dispatchEvent(new Event("resize"));
  });
}

beforeEach(() => {
  document.body.innerHTML = "<div><input></div><div hidden></div>";
  [popup, backing] = Array.from(document.body.children) as HTMLDivElement[];
  visualViewport = Object.assign(new EventTarget(), {
    height: 700,
    pageTop: 100,
    scale: 1,
  });
  vi.stubGlobal("visualViewport", visualViewport);
  vi.stubGlobal("innerHeight", 700);
  vi.stubGlobal("scrollY", 100);
  vi.stubGlobal("scrollTo", vi.fn());
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ top: -window.scrollY }) as DOMRect,
  );
  stubSafari(true);
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("useSafariKeyboard", () => {
  it("continues the drawer behind the keyboard", () => {
    renderKeyboard();
    expect(backing.hidden).toBe(true);
    // Right below the screen, before the keyboard comes up.
    act(() => getInput().focus());
    expect(backing.hidden).toBe(false);
    expect(backing.style.top).toBe("800px");
    setViewport(400, 380);
    expect(backing.style.top).toBe("780px");
    // It still ends in the same place, so the page doesn't get shorter.
    expect(backing.style.height).toBe("370px");
  });

  it("doesn't stick out above a drawer that is lower than the keyboard", () => {
    renderKeyboard();
    act(() => getInput().focus());
    // The page doesn't move, and the keyboard's edge is 400px down the screen.
    popup.getBoundingClientRect = () => ({ top: 440 }) as DOMRect;
    popup.style.borderTopLeftRadius = "20px";
    setViewport(400, 100);
    expect(backing.style.top).toBe("560px");
    popup.getBoundingClientRect = () => ({ top: 140 }) as DOMRect;
    setViewport(400, 100);
    expect(backing.style.top).toBe("500px");
  });

  it("puts the page back once the keyboard has closed", () => {
    renderKeyboard();
    act(() => getInput().focus());
    setViewport(400, 380);
    act(() => getInput().blur());
    setViewport(400, 380);
    expect(backing.hidden).toBe(false);
    expect(window.scrollTo).not.toHaveBeenCalled();
    setViewport(700, 380);
    expect(backing.hidden).toBe(true);
    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 100,
      behavior: "instant",
    });
  });

  it("puts it back as soon as Safari moves the drawer back down", () => {
    renderKeyboard();
    act(() => getInput().focus());
    Object.assign(visualViewport, { offsetTop: 280 });
    setViewport(400, 380);
    act(() => getInput().blur());
    expect(window.scrollTo).not.toHaveBeenCalled();
    // The keyboard is still on its way out.
    Object.assign(visualViewport, { offsetTop: 0 });
    setViewport(400, 380);
    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 100,
      behavior: "instant",
    });
    expect(backing.hidden).toBe(false);
  });

  it("puts it back when the drawer closes along with the keyboard", () => {
    const { rerender } = renderKeyboard();
    act(() => getInput().focus());
    setViewport(400, 380);
    rerender({ enabled: false });
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
  });

  it("leaves a page alone that can be scrolled meanwhile", () => {
    renderKeyboard(false);
    act(() => getInput().focus());
    setViewport(400, 380);
    act(() => getInput().blur());
    setViewport(700, 380);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("ignores a keyboard that opened for another drawer", () => {
    renderKeyboard();
    setViewport(400, 380);
    expect(backing.hidden).toBe(true);
    setViewport(700, 380);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("does nothing in other browsers", () => {
    stubSafari(false);
    renderKeyboard();
    act(() => getInput().focus());
    setViewport(400, 380);
    expect(backing.hidden).toBe(true);
  });
});

describe("useStillFocus", () => {
  const scrollIntoView = vi.fn();
  /** Where each field was when it got focus, and with which options. */
  let focused: [id: string, transform: string, options?: FocusOptions][];

  function renderStillFocus(): void {
    renderHook(() => useStillFocus({ current: popup }, true));
  }

  function getField(id: string): HTMLElement {
    return document.getElementById(id)!;
  }

  beforeEach(() => {
    popup.innerHTML = `
      <label for="name" id="label">Name</label>
      <input id="name" style="opacity: 0.9">
      <textarea id="notes"></textarea>
      <input id="terms" type="checkbox">
    `;
    focused = [];
    scrollIntoView.mockClear();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    const focus = HTMLElement.prototype.focus;
    vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (
      this: HTMLElement,
      options,
    ) {
      focused.push([this.id, this.style.transform, options]);
      focus.call(this, options);
    });
  });

  it("focuses a tapped field off screen, so Safari doesn't move the page", () => {
    renderStillFocus();
    // False once the default is prevented.
    expect(fireEvent.mouseDown(getField("name"))).toBe(false);
    expect(focused).toEqual([
      ["name", "translateY(-2000px)", { preventScroll: true }],
    ]);
    expect(document.activeElement).toBe(getField("name"));
    expect(getField("name").style.transform).toBe("");
    expect(getField("name").style.opacity).toBe("0.9");
    // A second tap is Safari's, to place the cursor.
    expect(fireEvent.mouseDown(getField("name"))).toBe(true);
    expect(focused).toHaveLength(1);
  });

  it("does the same for a tapped label", () => {
    renderStillFocus();
    fireEvent.click(getField("label"));
    expect(focused[0][1]).toBe("translateY(-2000px)");
    expect(document.activeElement).toBe(getField("name"));
  });

  it("does the same for the keyboard's arrows, and reveals the field", () => {
    renderStillFocus();
    fireEvent.mouseDown(getField("name"));
    expect(scrollIntoView).not.toHaveBeenCalled();
    setViewport(400, 100);
    fireEvent.focusOut(getField("name"), { relatedTarget: getField("notes") });
    expect(focused[1][0]).toBe("notes");
    expect(document.activeElement).toBe(getField("notes"));
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
  });

  it("leaves everything alone that doesn't open the keyboard", () => {
    renderStillFocus();
    expect(fireEvent.mouseDown(getField("terms"))).toBe(true);
    expect(focused).toEqual([]);
  });

  it("leaves taps to other browsers", () => {
    stubSafari(false);
    renderStillFocus();
    expect(fireEvent.mouseDown(getField("name"))).toBe(true);
    expect(focused).toEqual([]);
  });
});
