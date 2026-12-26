import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useKeyboardInset } from "@/registry/default/drawer/hooks/use-keyboard-inset";

interface Viewport {
  /** `window.innerHeight` */
  inner?: number;
  /** `documentElement.clientHeight` */
  client?: number;
  /** `visualViewport.height` */
  visual?: number;
  offsetTop?: number;
  scale?: number;
}

// Heights are the ones a Galaxy S25 Ultra reports in Chrome.
const TOOLBAR_SHOWN = { inner: 727, client: 727, visual: 727 };
const TOOLBAR_HIDDEN = { inner: 798, client: 727, visual: 798 };

let visualViewport: EventTarget & {
  height: number;
  offsetTop: number;
  scale: number;
};

function apply({ inner, client, visual, offsetTop = 0, scale = 1 }: Viewport) {
  if (inner !== undefined) vi.stubGlobal("innerHeight", inner);
  if (client !== undefined) {
    vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(
      client,
    );
  }
  if (visual !== undefined) visualViewport.height = visual;
  visualViewport.offsetTop = offsetTop;
  visualViewport.scale = scale;
}

function step(viewport: Viewport): void {
  act(() => {
    apply(viewport);
    visualViewport.dispatchEvent(new Event("resize"));
  });
}

/** Resizes, then waits for the viewport to count as settled. */
function resizeTo(viewport: Viewport): void {
  step(viewport);
  act(() => {
    vi.advanceTimersByTime(100);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  visualViewport = Object.assign(new EventTarget(), {
    height: 0,
    offsetTop: 0,
    scale: 1,
  });
  vi.stubGlobal("visualViewport", visualViewport);
  apply(TOOLBAR_SHOWN);
  const input = document.createElement("input");
  document.body.append(input);
  input.focus();
  // Not Chromium: the probe for the keyboard's height keeps its 1px fallback.
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(1);
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("useKeyboardInset", () => {
  it("notices the keyboard in Safari, where `innerHeight` shrinks too", () => {
    apply({ inner: 714, client: 714, visual: 714 });
    const { result } = renderHook(() => useKeyboardInset(true, true));
    // An iPhone 18 Pro that panned the page all the way up.
    resizeTo({ inner: 411, client: 714, visual: 411, offsetTop: 303 });
    expect(result.current).toEqual({ height: 303, room: 411, inset: 0 });
    // Only as far as the focused field needs.
    resizeTo({ inner: 437, client: 714, visual: 411, offsetTop: 277 });
    expect(result.current).toEqual({ height: 303, room: 411, inset: 26 });
    resizeTo({ inner: 714, client: 714, visual: 714 });
    expect(result.current).toEqual({ height: 0, room: 0, inset: 0 });
  });

  it("counts it as closed once no field has focus, before Safari says so", () => {
    const { result } = renderHook(() => useKeyboardInset(true, true));
    resizeTo({ inner: 411, client: 727, visual: 411, offsetTop: 303 });
    expect(result.current.height).toBe(316);
    act(() => document.querySelector("input")!.blur());
    // The page is back down, but the keyboard still on screen.
    resizeTo({ inner: 727, client: 727, visual: 411, offsetTop: 0 });
    expect(result.current).toEqual({ height: 0, room: 0, inset: 0 });
  });

  it("goes down along with a closing keyboard, which Safari only reports later", () => {
    const { result } = renderHook(() => useKeyboardInset(true, true));
    // Without a panned page, there is nothing to wait for.
    step({ inner: 714, client: 714, visual: 411 });
    expect(result.current).toEqual({ height: 303, room: 411, inset: 303 });
    act(() => {
      document.querySelector("input")!.blur();
      vi.advanceTimersByTime(20);
    });
    expect(result.current).toEqual({ height: 0, room: 0, inset: 0 });
  });

  it("stays up while the focus moves on to another field", () => {
    const other = document.createElement("input");
    document.body.append(other);
    const { result } = renderHook(() => useKeyboardInset(true, true));
    step({ inner: 714, client: 714, visual: 411 });
    act(() => {
      other.focus();
      vi.advanceTimersByTime(20);
    });
    expect(result.current.height).toBe(303);
  });

  it("reports the keyboard once it opens", () => {
    const { result } = renderHook(() => useKeyboardInset(true, true));
    expect(result.current).toEqual({ height: 0, room: 0, inset: 0 });

    resizeTo({ visual: 383 });
    expect(result.current).toEqual({ height: 344, room: 383, inset: 344 });

    resizeTo({ visual: 727 });
    expect(result.current).toEqual({ height: 0, room: 0, inset: 0 });
  });

  it("ignores the browser's own bars and pinch zoom", () => {
    const { result } = renderHook(() => useKeyboardInset(true, true));
    resizeTo({ visual: 660 });
    expect(result.current.height).toBe(0);
    resizeTo({ visual: 300, scale: 2 });
    expect(result.current.height).toBe(0);
  });

  it("only lifts by what a panned page leaves covered", () => {
    const { result } = renderHook(() => useKeyboardInset(true, true));
    // Less than the keyboard threshold, but still covered.
    resizeTo({ visual: 383, offsetTop: 284 });
    expect(result.current).toEqual({ height: 344, room: 383, inset: 60 });
    resizeTo({ visual: 383, offsetTop: 344 });
    expect(result.current).toEqual({ height: 344, room: 383, inset: 0 });
  });

  it("adds the toolbar that Android Chrome brings back unreported", () => {
    apply(TOOLBAR_HIDDEN);
    const { result } = renderHook(() => useKeyboardInset(true, true));
    resizeTo({ visual: 792 });
    expect(result.current.height).toBe(0);

    resizeTo({ inner: 798, client: 798, visual: 454, offsetTop: 344 });
    expect(result.current).toEqual({ height: 415, room: 383, inset: 71 });
  });

  describe("when the keyboard can overlay the page", () => {
    const VIEWPORT = "width=device-width, initial-scale=1";
    let keyboardHeight = 0;
    let notify: () => void;
    let meta: HTMLMetaElement;

    beforeEach(() => {
      keyboardHeight = 0;
      // Chromium resolves env(keyboard-inset-height), so the probe has its height.
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
        () => keyboardHeight,
      );
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(callback: () => void) {
            notify = callback;
          }
          observe() {}
          disconnect() {}
        },
      );
      meta = document.createElement("meta");
      meta.name = "viewport";
      meta.content = VIEWPORT;
      document.head.append(meta);
    });

    afterEach(() => {
      meta.remove();
    });

    it("takes over from the browser until the drawer has unmounted", () => {
      const { rerender, unmount } = renderHook(
        ({ open }) => useKeyboardInset(true, open),
        { initialProps: { open: true } },
      );
      expect(meta.content).toBe(
        `${VIEWPORT}, interactive-widget=overlays-content`,
      );
      rerender({ open: false });
      expect(meta.content).toContain("overlays-content");
      unmount();
      expect(meta.content).toBe(VIEWPORT);
      expect(document.querySelector("[style*=keyboard-inset]")).toBeNull();
    });

    it("hands back once the last drawer closes, in any order", () => {
      const first = renderHook(() => useKeyboardInset(true, true));
      const second = renderHook(() => useKeyboardInset(true, true));
      first.unmount();
      expect(meta.content).toContain("overlays-content");
      second.unmount();
      expect(meta.content).toBe(VIEWPORT);
    });

    it("ignores the height left over from an earlier keyboard", () => {
      keyboardHeight = 342;
      const { result } = renderHook(() => useKeyboardInset(true, true));
      act(() => notify());
      expect(result.current.height).toBe(0);

      for (const height of [0, 342]) {
        act(() => {
          keyboardHeight = height;
          notify();
        });
        expect(result.current.height).toBe(height);
      }
    });

    it("follows the keyboard without waiting", () => {
      const { result } = renderHook(() => useKeyboardInset(true, true));
      act(() => {
        keyboardHeight = 342;
        notify();
      });
      expect(result.current).toEqual({ height: 342, room: 385, inset: 342 });
    });
  });

  it("waits for a panning page to stop", () => {
    apply(TOOLBAR_HIDDEN);
    let renders = 0;
    const { result } = renderHook(() => {
      renders++;
      return useKeyboardInset(true, true);
    });
    const before = renders;
    for (const offsetTop of [8, 24, 92, 257]) {
      step({ client: 798, visual: 401, offsetTop });
      act(() => {
        vi.advanceTimersByTime(16);
      });
    }
    expect(renders).toBe(before);
    expect(result.current.height).toBe(0);

    resizeTo({ visual: 454, offsetTop: 344 });
    expect(result.current).toEqual({ height: 415, room: 383, inset: 71 });
  });

  it("keeps its last values once closed", () => {
    const { result, rerender } = renderHook(
      ({ open }) => useKeyboardInset(true, open),
      { initialProps: { open: true } },
    );
    resizeTo({ visual: 383 });
    rerender({ open: false });
    resizeTo({ visual: 727 });
    expect(result.current).toEqual({ height: 344, room: 383, inset: 344 });
  });

  it("waits for Firefox to pan the page after the keyboard opened", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (Android 17; Mobile; rv:162.0) Gecko/162.0 Firefox/162.0",
    );
    const { result } = renderHook(() => useKeyboardInset(true, true));
    step({ visual: 410 });
    expect(result.current.height).toBe(0);

    // The page moved up by all of it, so there's nothing left to lift.
    resizeTo({ visual: 410, offsetTop: 317 });
    expect(result.current).toEqual({ height: 317, room: 410, inset: 0 });
  });
});
