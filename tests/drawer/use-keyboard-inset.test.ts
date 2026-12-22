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

function resizeTo(viewport: Viewport): void {
  act(() => {
    apply(viewport);
    visualViewport.dispatchEvent(new Event("resize"));
  });
}

beforeEach(() => {
  visualViewport = Object.assign(new EventTarget(), {
    height: 0,
    offsetTop: 0,
    scale: 1,
  });
  vi.stubGlobal("visualViewport", visualViewport);
  apply(TOOLBAR_SHOWN);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("useKeyboardInset", () => {
  it("reports the keyboard once it opens", () => {
    const { result } = renderHook(() => useKeyboardInset(true));
    expect(result.current).toEqual({ height: 0, inset: 0 });

    resizeTo({ visual: 383 });
    expect(result.current).toEqual({ height: 344, inset: 344 });

    resizeTo({ visual: 727 });
    expect(result.current).toEqual({ height: 0, inset: 0 });
  });

  it("ignores the browser's own bars and pinch zoom", () => {
    const { result } = renderHook(() => useKeyboardInset(true));
    resizeTo({ visual: 660 });
    expect(result.current.height).toBe(0);
    resizeTo({ visual: 300, scale: 2 });
    expect(result.current.height).toBe(0);
  });

  it("only lifts by what a panned page leaves covered", () => {
    const { result } = renderHook(() => useKeyboardInset(true));
    // Less than the keyboard threshold, but still covered.
    resizeTo({ visual: 383, offsetTop: 284 });
    expect(result.current).toEqual({ height: 344, inset: 60 });
    resizeTo({ visual: 383, offsetTop: 344 });
    expect(result.current).toEqual({ height: 344, inset: 0 });
  });

  it("adds the toolbar that Android Chrome brings back unreported", () => {
    apply(TOOLBAR_HIDDEN);
    const { result } = renderHook(() => useKeyboardInset(true));
    resizeTo({ visual: 792 });
    expect(result.current.height).toBe(0);

    resizeTo({ inner: 798, client: 798, visual: 454, offsetTop: 344 });
    expect(result.current).toEqual({ height: 415, inset: 71 });
  });

  it("keeps the height but drops the lift once disabled", () => {
    const { result, rerender } = renderHook(
      ({ enabled }) => useKeyboardInset(enabled),
      { initialProps: { enabled: true } },
    );
    resizeTo({ visual: 383 });
    rerender({ enabled: false });
    expect(result.current).toEqual({ height: 344, inset: 0 });
  });
});
