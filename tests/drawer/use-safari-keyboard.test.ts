import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSafariKeyboard } from "@/registry/default/drawer/hooks/use-safari-keyboard";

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
