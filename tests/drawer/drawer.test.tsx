import * as React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerFooter,
  DrawerHandle,
  DrawerIndent,
  DrawerTitle,
  DrawerTrigger,
  createDrawerHandle,
  type DrawerDirection,
  type DrawerProps,
  useDrawer,
  type SnapPoint,
} from "@/registry/default/drawer/drawer";

// jsdom has no layout, so give the drawer one: a 900px scrollport with a 500px
// drawer after it. Its snap markers read their offset from `--snap`.
const VIEWPORT = 900;
const DRAWER = 500;

let drawerSize = DRAWER;

function getSlot(element: Element): string | undefined {
  return (element as HTMLElement).dataset.slot;
}

function mockLayout(): void {
  const define = (
    name: "clientHeight" | "offsetHeight" | "offsetTop",
    get: (element: HTMLElement) => number,
  ): void => {
    vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return get(this);
    });
  };
  define("clientHeight", (element) =>
    getSlot(element) === "drawer-viewport" ? VIEWPORT : 0,
  );
  define("offsetHeight", (element) =>
    getSlot(element) === "drawer-slot" ? drawerSize : 0,
  );
  define("offsetTop", (element) => {
    if (getSlot(element) === "drawer-slot") return VIEWPORT + getRunway();
    if (getSlot(element) !== "drawer-snap") return 0;
    const snap = element.style.getPropertyValue("--snap");
    const fraction = /^calc\(([\d.]+) \*/.exec(snap);
    return fraction ? Number(fraction[1]) * drawerSize : parseFloat(snap);
  });
}

/** Every CSS feature, except for the one that tells iPhones and iPads apart. */
function stubSupport({ isMobileSafari = false } = {}): void {
  vi.stubGlobal("CSS", {
    supports: (property: string) =>
      property !== "-webkit-touch-callout" || isMobileSafari,
    escape: (value: string) => value,
  });
}

function getViewport(): HTMLElement {
  return document.querySelector<HTMLElement>("[data-slot=drawer-viewport]")!;
}

/** The hidden stretch past the screen edge, which closing scrolls into. */
function getRunway(): number {
  const scope = document.querySelector<HTMLElement>("[data-slot=drawer-scope]");
  return parseFloat(scope?.style.getPropertyValue("--drawer-runway") || "0");
}

/** Px of the drawer on screen. */
function getVisible(): number {
  return getViewport().scrollTop - getRunway();
}

/** Moves the drawer without letting it settle. */
function dragTo(visible: number): void {
  act(() => {
    const viewport = getViewport();
    viewport.scrollTop = getRunway() + visible;
    viewport.dispatchEvent(new Event("scroll"));
  });
}

/** Scrolls the way a finger would: position first, then the settling event. */
function swipeTo(visible: number): void {
  const viewport = getViewport();
  dragTo(visible);
  act(() => {
    viewport.dispatchEvent(new Event("scrollend"));
  });
}

/** The extra scroll range that a partly open drawer gives its body. */
function getReach(): string {
  const scope = document.querySelector<HTMLElement>("[data-slot=drawer-scope]");
  return scope!.style.getPropertyValue("--drawer-hidden");
}

function TestDrawer(props: DrawerProps): React.ReactElement {
  return (
    <Drawer {...props}>
      <DrawerTrigger>Open</DrawerTrigger>
      <DrawerContent>
        <DrawerHandle />
        <DrawerTitle>Title</DrawerTitle>
        <DrawerClose>Done</DrawerClose>
      </DrawerContent>
    </Drawer>
  );
}

beforeEach(() => {
  drawerSize = DRAWER;
  mockLayout();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  stubSupport();
  // Present in every current browser, but not in jsdom.
  vi.stubGlobal("onscrollend", null);
  Element.prototype.scrollTo = function (
    this: Element,
    options?: ScrollToOptions | number,
  ) {
    if (typeof options === "object") this.scrollTop = options.top ?? 0;
  } as typeof Element.prototype.scrollTo;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Drawer", () => {
  it("opens scrolled to its first snap point", () => {
    render(<TestDrawer defaultOpen snapPoints={["120px", 1]} />);
    expect(getVisible()).toBe(120);
  });

  it("closes with the reason `swipe` when dragged off screen", async () => {
    const onOpenChange = vi.fn();
    render(<TestDrawer defaultOpen onOpenChange={onOpenChange} />);

    swipeTo(0);

    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "swipe" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("passes its popup to a `ref`, and still uses it itself", async () => {
    const ref = vi.fn();
    const { unmount } = render(
      <Drawer defaultOpen>
        <DrawerContent ref={ref}>
          <DrawerTitle>Title</DrawerTitle>
        </DrawerContent>
      </Drawer>,
    );
    const popup = screen.getByRole("dialog");
    expect(ref).toHaveBeenLastCalledWith(popup);
    // It takes the initial focus.
    await waitFor(() => expect(popup).toHaveFocus());
    unmount();
    expect(ref).toHaveBeenLastCalledWith(null);
  });

  it("opens at the snap points it has by then", () => {
    const { rerender } = render(<TestDrawer snapPoints={["200px", 1]} />);
    rerender(<TestDrawer snapPoints={["300px", 1]} />);
    fireEvent.click(screen.getByText("Open"));
    expect(getVisible()).toBe(300);
  });

  it("stays at its snap point when another one ends up in the same place", () => {
    const onSnap = vi.fn();
    render(
      <TestDrawer
        defaultOpen
        snapPoints={["800px", 1]}
        defaultSnapPoint={1}
        onActiveSnapPointChange={onSnap}
      />,
    );
    swipeTo(DRAWER);
    expect(onSnap).not.toHaveBeenCalled();
  });

  it("counts as expanded at a lower snap point that is just as far open", () => {
    function State(): string {
      return useDrawer().isExpanded ? "Expanded" : "Partly open";
    }
    const renderAt = (snapPoint: SnapPoint): void => {
      const { unmount } = render(
        <Drawer defaultOpen snapPoints={[snapPoint, 1]}>
          <DrawerContent>
            <DrawerTitle>Title</DrawerTitle>
            <State />
          </DrawerContent>
        </Drawer>,
      );
      screen.getByText(snapPoint === "800px" ? "Expanded" : "Partly open");
      unmount();
    };
    renderAt("800px");
    renderAt("400px");
  });

  it("moves to a snap point that was set while a finger was down", () => {
    const touch = (type: "touchStart" | "touchEnd", target: Element): void => {
      const touches = [{ identifier: 0, target }];
      fireEvent[type](target, {
        touches: type === "touchStart" ? touches : [],
      });
    };
    const { rerender } = render(
      <TestDrawer defaultOpen snapPoints={[0.4, 1]} activeSnapPoint={0.4} />,
    );
    const title = screen.getByText("Title");
    const scrollTo = vi.fn();
    getViewport().scrollTo = scrollTo;

    touch("touchStart", title);
    rerender(
      <TestDrawer defaultOpen snapPoints={[0.4, 1]} activeSnapPoint={1} />,
    );
    expect(scrollTo).not.toHaveBeenCalled();
    // Gone before the finger is lifted, so the drawer itself hears nothing of that.
    title.remove();
    touch("touchEnd", title);
    expect(scrollTo).toHaveBeenCalledWith(
      expect.objectContaining({ top: getRunway() + DRAWER }),
    );
  });

  it("opens far enough to show what Tab moves to", async () => {
    const onSnap = vi.fn();
    render(
      <TestDrawer
        defaultOpen
        snapPoints={[0.4, 1]}
        onActiveSnapPointChange={onSnap}
      />,
    );
    const button = screen.getByText("Done");
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 280, 100, 40),
    );
    act(() => button.focus());
    await new Promise(requestAnimationFrame);
    expect(onSnap).not.toHaveBeenCalled();

    act(() => button.blur());
    fireEvent.keyDown(document.body, { key: "Tab" });
    act(() => button.focus());
    await waitFor(() => expect(onSnap).toHaveBeenCalledWith(1));
  });

  it("only hides the page's scrollbar for a modal side drawer", () => {
    const { dataset } = document.documentElement;
    const { unmount } = render(<TestDrawer defaultOpen direction="right" />);
    expect(dataset.sideDrawers).toBe("1");
    unmount();
    render(<TestDrawer defaultOpen direction="right" modal={false} />);
    expect(dataset.sideDrawers).toBeUndefined();
  });

  it("closes the front drawer with Android's back button", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Android");
    const watchers = new Set<EventTarget>();
    vi.stubGlobal(
      "CloseWatcher",
      class extends EventTarget {
        constructor() {
          super();
          watchers.add(this);
        }
        destroy(): void {
          watchers.delete(this);
        }
      },
    );
    const goBack = (): void => {
      expect(watchers.size).toBe(1);
      const [watcher] = watchers;
      watchers.delete(watcher);
      act(() => {
        watcher.dispatchEvent(new Event("close"));
      });
    };

    const onOpenChange = vi.fn();
    const onNestedOpenChange = vi.fn((open: boolean, details) => {
      if (onNestedOpenChange.mock.calls.length === 1) details.cancel();
    });
    render(
      <Drawer defaultOpen onOpenChange={onOpenChange}>
        <DrawerContent>
          <TestDrawer defaultOpen onOpenChange={onNestedOpenChange} />
        </DrawerContent>
      </Drawer>,
    );

    // It refuses to close, and then lets the browser go back until the next tap.
    goBack();
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(watchers.size).toBe(0);
    fireEvent.pointerUp(document.body);
    goBack();
    expect(onNestedOpenChange).toHaveBeenCalledTimes(2);
    expect(onNestedOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "escape-key" }),
    );
    expect(onOpenChange).not.toHaveBeenCalled();

    goBack();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(watchers.size).toBe(0));
  });

  describe("in Firefox on Android", () => {
    beforeEach(() => {
      vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
        "Mozilla/5.0 (Android 17; Mobile; rv:162.0) Gecko/162.0 Firefox/162.0",
      );
    });
    const getLocks = (): string | undefined =>
      document.documentElement.dataset.touchLocks;

    it("only locks the page to touch until a text field gets focus", () => {
      const { rerender } = render(
        <Drawer open>
          <DrawerContent>
            <button>Button</button>
            <input aria-label="Name" />
          </DrawerContent>
        </Drawer>,
      );
      expect(getLocks()).toBe("1");
      act(() => screen.getByText("Button").focus());
      expect(getLocks()).toBe("1");
      act(() => screen.getByLabelText("Name").focus());
      expect(getLocks()).toBeUndefined();

      rerender(<TestDrawer open={false} />);
      expect(getLocks()).toBeUndefined();
    });

    it("counts nested drawers, and leaves non-modal ones out", () => {
      vi.useFakeTimers();
      const { unmount } = render(
        <Drawer defaultOpen>
          <DrawerContent>
            <TestDrawer defaultOpen />
            <TestDrawer defaultOpen modal={false} />
          </DrawerContent>
        </Drawer>,
      );
      expect(getLocks()).toBe("2");

      // Until Base UI has unlocked the page.
      unmount();
      act(() => void vi.advanceTimersByTime(20));
      expect(document.body.style.overflow).not.toBe("hidden");
      expect(getLocks()).toBe("2");
      act(() => void vi.advanceTimersByTime(200));
      expect(getLocks()).toBeUndefined();
      vi.useRealTimers();
    });

    it("goes back to its snap point without a `scrollend`", () => {
      vi.useFakeTimers();
      render(<TestDrawer defaultOpen />);
      act(() => void vi.advanceTimersByTime(1000));
      const touch = { touches: [{ clientX: 0, clientY: 0 }] };
      fireEvent.touchStart(getViewport(), touch);
      dragTo(DRAWER + 80);
      fireEvent.touchEnd(getViewport(), { touches: [] });
      act(() => void vi.advanceTimersByTime(1000));
      expect(getVisible()).toBe(DRAWER);
      vi.useRealTimers();
    });
  });

  it("measures its track again when Firefox sized it for an old padding", () => {
    const types: string[] = [];
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
      function (this: HTMLElement) {
        if (getSlot(this) === "drawer-viewport") {
          types.push(this.style.containerType);
        }
        return getSlot(this) === "drawer-slot" ? drawerSize : 0;
      },
    );
    const { unmount } = render(<TestDrawer defaultOpen />);
    expect(types).not.toContain("normal");
    unmount();

    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
      VIEWPORT - 300,
    );
    render(<TestDrawer defaultOpen />);
    expect(types).toContain("normal");
    expect(getViewport().style.containerType).toBe("");
  });

  it("has room to keep moving once it's off screen", () => {
    const { rerender } = render(<TestDrawer defaultOpen />);
    expect(getRunway()).toBeGreaterThan(0);
    expect(getVisible()).toBe(DRAWER);

    rerender(<TestDrawer defaultOpen dismissible={false} />);
    expect(getRunway()).toBe(0);
    expect(getVisible()).toBe(DRAWER);
  });

  it("carries on to where a swipe was headed when the keyboard resizes it", () => {
    let resize = (): void => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    render(<TestDrawer defaultOpen snapPoints={[0.4, 1]} />);
    const scope = document.querySelector("[data-slot=drawer-scope]")!;
    // Let go already, and still on its way up.
    dragTo(DRAWER - 150);
    act(() => resize());
    // Nothing changed size, as when a drawer has just opened.
    expect(scope).not.toHaveAttribute("data-caught");

    dragTo(DRAWER - 150);
    dragTo(DRAWER - 100);
    drawerSize = 300;
    act(() => resize());
    expect(getVisible()).toBe(300);
    // No range for overscrolling, which the swipe would carry on into.
    expect(scope).toHaveAttribute("data-caught");
    fireEvent.touchMove(getViewport());
    expect(scope).not.toHaveAttribute("data-caught");
    expect(
      screen.getByRole("button", { name: "Collapse drawer" }),
    ).toBeInTheDocument();
  });

  it("only marks a resting drawer once a text field had focus", () => {
    render(
      <Drawer defaultOpen>
        <DrawerContent>
          <DrawerTitle>Title</DrawerTitle>
          <button>Tap</button>
          <input aria-label="Name" />
        </DrawerContent>
      </Drawer>,
    );
    const scope = document.querySelector("[data-slot=drawer-scope]")!;
    act(() => screen.getByText("Tap").focus());
    expect(scope.hasAttribute("data-resting")).toBe(false);
    act(() => screen.getByLabelText("Name").focus());
    expect(scope.hasAttribute("data-resting")).toBe(true);
    // A tap leaves it alone, and a finger that moves on doesn't.
    fireEvent.touchStart(getViewport());
    expect(scope.hasAttribute("data-resting")).toBe(true);
    fireEvent.touchMove(getViewport());
    expect(scope.hasAttribute("data-resting")).toBe(false);
  });

  it("sets the backdrop itself in mobile Safari, which paints it wrong", () => {
    const getBackdrop = (name: string): string =>
      document
        .querySelector<HTMLElement>("[data-slot=drawer-overlay]")!
        .style.getPropertyValue(name);
    stubSupport({ isMobileSafari: true });
    render(<TestDrawer defaultOpen snapPoints={[0.4, 1]} />);
    // Only blurs past the second-to-last snap point.
    expect(getBackdrop("--drawer-tint")).toBe("0.400");
    expect(getBackdrop("--drawer-blur")).toBe("0.000");
    dragTo(DRAWER * 0.7);
    expect(getBackdrop("--drawer-tint")).toBe("0.700");
    expect(getBackdrop("--drawer-blur")).toBe("0.500");
    dragTo(DRAWER * 0.1);
    expect(getBackdrop("--drawer-tint")).toBe("0.100");
    dragTo(DRAWER);
    expect(getBackdrop("--drawer-tint")).toBe("1.000");
    expect(getBackdrop("--drawer-blur")).toBe("1.000");
  });

  it("scrolls back right on release in mobile Safari, which would jump", () => {
    stubSupport({ isMobileSafari: true });
    render(<TestDrawer defaultOpen />);
    const viewport = getViewport();
    const scrollTo = vi.spyOn(viewport, "scrollTo");
    fireEvent.touchStart(viewport);
    dragTo(DRAWER + 60);
    expect(viewport.style.scrollSnapType).toBe("none");
    expect(scrollTo).not.toHaveBeenCalled();
    fireEvent.touchEnd(viewport);
    expect(scrollTo).toHaveBeenCalledWith({
      top: getRunway() + DRAWER,
      behavior: "smooth",
    });
    swipeTo(DRAWER);
    expect(viewport.style.scrollSnapType).toBe("");
  });

  it("leaves that to snapping once it's back below full size", () => {
    stubSupport({ isMobileSafari: true });
    render(<TestDrawer defaultOpen />);
    const viewport = getViewport();
    fireEvent.touchStart(viewport);
    dragTo(DRAWER + 60);
    dragTo(DRAWER - 40);
    expect(viewport.style.scrollSnapType).toBe("");
    const scrollTo = vi.spyOn(viewport, "scrollTo");
    fireEvent.touchEnd(viewport);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "restarts the resistance after a resize only in mobile Safari (%s)",
    async (isMobileSafari) => {
      let resize = (): void => {};
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(callback: () => void) {
            resize = callback;
          }
          observe(): void {}
          unobserve(): void {}
          disconnect(): void {}
        },
      );
      stubSupport({ isMobileSafari });
      render(<TestDrawer defaultOpen />);
      const { style } = document.querySelector<HTMLElement>(
        "[data-slot=drawer-panel]",
      )!;
      drawerSize = 300;
      act(() => resize());
      const band = "--drawer-band-y";
      expect(style.getPropertyValue(band)).toBe(isMobileSafari ? "0" : "");
      await waitFor(() => expect(style.getPropertyValue(band)).toBe(""));
    },
  );

  it("leaves the bounce to the browser everywhere else", () => {
    render(<TestDrawer defaultOpen />);
    fireEvent.touchStart(getViewport());
    dragTo(DRAWER + 60);
    expect(getViewport().style.scrollSnapType).toBe("");
  });

  it("leaves a swiped side drawer alone when only its height changes", () => {
    let resize = (): void => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    render(<TestDrawer defaultOpen direction="right" />);
    const scrollTo = vi.spyOn(getViewport(), "scrollTo");
    // Android Chrome's toolbar slides in on the downward part of a swipe.
    getViewport().scrollLeft = 80;
    act(() => resize());
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("springs back when a controlled parent refuses to close", () => {
    const onOpenChange = vi.fn();
    render(<TestDrawer open onOpenChange={onOpenChange} />);

    swipeTo(0);

    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(getVisible()).toBe(DRAWER);
  });

  it("doesn't take a resize that scrolls it to the end for a swipe", () => {
    const onOpenChange = vi.fn();
    const onSnapChange = vi.fn();
    render(
      <TestDrawer
        defaultOpen
        snapPoints={[0.4, 1]}
        defaultSnapPoint={1}
        onOpenChange={onOpenChange}
        onActiveSnapPointChange={onSnapChange}
      />,
    );

    // What Chrome does when the keyboard resizes the drawer.
    drawerSize = 300;
    swipeTo(0);

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onSnapChange).not.toHaveBeenCalled();
  });

  it("springs back when `onOpenChange` cancels", () => {
    render(
      <TestDrawer
        defaultOpen
        onOpenChange={(open, details) => {
          if (!open) details.cancel();
        }}
      />,
    );

    swipeTo(0);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(getVisible()).toBe(DRAWER);
  });

  it("reports the snap point a swipe settles on", () => {
    const onChange = vi.fn();
    render(
      <TestDrawer
        defaultOpen
        snapPoints={[0.4, 1]}
        onActiveSnapPointChange={onChange}
      />,
    );

    swipeTo(480);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(1);
  });

  it("fits the body's scroll range to a drawer that is still moving", () => {
    render(
      <TestDrawer defaultOpen snapPoints={[0.4, 1]} defaultSnapPoint={1} />,
    );
    // On the way down, so that the content scrolls before the drawer settles.
    dragTo(400);
    expect(getReach()).toBe("300px");
    // On the way up, so that it can't scroll into range that is about to go.
    dragTo(450);
    expect(getReach()).toBe("0px");
  });

  it("only gives the body the range of the next snap point down", () => {
    render(
      <TestDrawer
        defaultOpen
        snapPoints={["100px", "300px", 1]}
        defaultSnapPoint={1}
      />,
    );
    dragTo(400);
    expect(getReach()).toBe("200px");
    dragTo(250);
    expect(getReach()).toBe("400px");
  });

  it("keeps the backdrop's tint while the keyboard squeezes the drawer", () => {
    const { rerender } = render(
      <TestDrawer defaultOpen snapPoints={["150px", 1]} />,
    );
    const { style } = document.querySelector<HTMLElement>(
      "[data-slot=drawer-scope]",
    )!;
    style.setProperty("--drawer-full-size", `${DRAWER}px`);
    drawerSize = 250;
    rerender(<TestDrawer defaultOpen snapPoints={["200px", 1]} />);
    // As dark as 200 of the 500px it had before, though 80% of it is showing.
    expect(style.getPropertyValue("--drawer-tint-stop")).toBe("0.4 80%");
  });

  describe("touched while it moves to another snap point", () => {
    function openHalfway(): ReturnType<typeof vi.fn> {
      const scrollTo = vi.fn();
      render(<TestDrawer defaultOpen snapPoints={[0.4, 1]} />);
      getViewport().scrollTo = scrollTo;
      fireEvent.click(screen.getByRole("button", { name: "Expand drawer" }));
      dragTo(300);
      expect(scrollTo).toHaveBeenLastCalledWith({
        top: getRunway() + DRAWER,
        behavior: "smooth",
      });
      return scrollTo;
    }

    it("stops, and carries on after a tap", () => {
      const scrollTo = openHalfway();
      fireEvent.touchStart(getViewport());
      expect(scrollTo).toHaveBeenLastCalledWith({
        top: getRunway() + 300,
        behavior: "instant",
      });
      fireEvent.touchEnd(getViewport());
      expect(scrollTo).toHaveBeenLastCalledWith({
        top: getRunway() + DRAWER,
        behavior: "smooth",
      });
    });

    it("lets the finger take over", () => {
      const scrollTo = openHalfway();
      const now = performance.now();
      fireEvent.touchStart(getViewport());
      vi.spyOn(performance, "now").mockReturnValue(now + 1000);
      dragTo(250);
      expect(getViewport().style.scrollSnapType).toBe("");
      scrollTo.mockClear();
      fireEvent.touchEnd(getViewport());
      expect(scrollTo).not.toHaveBeenCalled();
    });
  });

  it("returns to a controlled snap point that didn't change", () => {
    render(
      <TestDrawer defaultOpen snapPoints={[0.4, 1]} activeSnapPoint={0.4} />,
    );

    swipeTo(500);

    expect(getVisible()).toBe(200);
  });

  it("starts from the default snap point each time it opens", async () => {
    render(<TestDrawer snapPoints={[0.4, 1]} />);
    fireEvent.click(screen.getByText("Open"));
    swipeTo(500);
    fireEvent.click(screen.getByText("Done"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(screen.getByText("Open"));

    expect(getVisible()).toBe(200);
  });

  it("calls the consumer's `onOpenChangeComplete`", async () => {
    const onComplete = vi.fn();
    render(<TestDrawer defaultOpen onOpenChangeComplete={onComplete} />);
    fireEvent.click(screen.getByText("Done"));
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith(false));
  });

  it("passes the trigger's payload to its render function", async () => {
    const handle = createDrawerHandle<string>();
    render(
      <>
        <DrawerTrigger handle={handle} payload="Ada">
          Open
        </DrawerTrigger>
        <Drawer handle={handle}>
          {({ payload }) => (
            <DrawerContent>
              <DrawerTitle>{payload}</DrawerTitle>
            </DrawerContent>
          )}
        </Drawer>
      </>,
    );
    fireEvent.click(screen.getByText("Open"));
    expect(await screen.findByText("Ada")).toBeInTheDocument();
  });

  it("keeps scroll keys from dragging the drawer", () => {
    render(<TestDrawer defaultOpen />);
    const press = (key: string): boolean =>
      fireEvent.keyDown(screen.getByRole("dialog"), { key });
    // `false` means the browser's own scroll was prevented.
    expect(press("Home")).toBe(false);
    expect(press("ArrowUp")).toBe(false);
    expect(press("a")).toBe(true);
    const shiftKey = true;
    expect(
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "End", shiftKey }),
    ).toBe(true);
  });

  describe("wheel", () => {
    /** Returns whether the browser's own scroll was left alone. */
    const wheel = (deltaY: number, target?: Element): boolean =>
      fireEvent.wheel(target ?? screen.getByRole("dialog"), { deltaY });

    it("steps up to the next snap point", () => {
      const onSnap = vi.fn();
      render(
        <TestDrawer
          defaultOpen
          snapPoints={[0.4, 1]}
          activeSnapPoint={0.4}
          onActiveSnapPointChange={onSnap}
        />,
      );
      expect(wheel(100)).toBe(false);
      expect(onSnap).toHaveBeenLastCalledWith(1);
    });

    it("steps back down", () => {
      const onSnap = vi.fn();
      const onOpenChange = vi.fn();
      render(
        <TestDrawer
          defaultOpen
          snapPoints={[0.4, 1]}
          activeSnapPoint={1}
          onActiveSnapPointChange={onSnap}
          onOpenChange={onOpenChange}
        />,
      );
      wheel(-100);
      expect(onSnap).toHaveBeenLastCalledWith(0.4);
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    /** Where the wheel sent the drawer, or undefined if it stayed put. */
    function getWheelTarget(
      props: React.ComponentProps<typeof TestDrawer>,
      scroll: () => void,
    ): number | undefined {
      render(<TestDrawer defaultOpen {...props} />);
      const scrollTo = vi.fn();
      getViewport().scrollTo = scrollTo;
      scroll();
      return scrollTo.mock.lastCall?.[0].top;
    }

    it("closes from the lowest snap point", () => {
      expect(getWheelTarget({}, () => wheel(-100))).toBe(0);
    });

    it("ignores the small movements of a resting finger", () => {
      expect(getWheelTarget({}, () => wheel(-5))).toBeUndefined();
    });

    it("doesn't close a drawer that isn't dismissible", () => {
      const props = { dismissible: false };
      expect(getWheelTarget(props, () => wheel(-100))).toBeUndefined();
    });

    it("doesn't move with `wheelSnap={false}`", () => {
      const props = { wheelSnap: false };
      expect(getWheelTarget(props, () => wheel(-100))).toBeUndefined();
    });

    it("doesn't close with the rest of a swipe through the content", () => {
      const target = getWheelTarget({}, () => {
        const content = document.createElement("div");
        content.style.overflowY = "auto";
        vi.spyOn(content, "clientHeight", "get").mockReturnValue(100);
        vi.spyOn(content, "scrollHeight", "get").mockReturnValue(300);
        screen.getByRole("dialog").append(content);
        content.scrollTop = 50;
        expect(wheel(-100, content)).toBe(true);
        content.scrollTop = 0;
        expect(wheel(-100, content)).toBe(false);
      });
      expect(target).toBeUndefined();
    });

    /** Moves the clock that wheel events are timed by. */
    function wheelAfter(pause: number, deltaY: number, target?: Element): void {
      const event = new WheelEvent("wheel", {
        deltaY,
        bubbles: true,
        cancelable: true,
      });
      wheelTime += pause;
      Object.defineProperty(event, "timeStamp", { value: wheelTime });
      fireEvent(target ?? screen.getByRole("dialog"), event);
    }
    let wheelTime = 0;

    it("takes one step per swipe, and doesn't close with the rest of it", () => {
      const onSnap = vi.fn();
      const onOpenChange = vi.fn();
      // Without a smooth scroll that would keep it from going on.
      vi.stubGlobal("matchMedia", () => ({ matches: true }));
      render(
        <TestDrawer
          defaultOpen
          snapPoints={[0.3, 0.6, 1]}
          defaultSnapPoint={1}
          onActiveSnapPointChange={onSnap}
          onOpenChange={onOpenChange}
        />,
      );
      for (let i = 0; i < 5; i++) wheelAfter(i === 0 ? 1000 : 16, -50);
      expect(onSnap.mock.calls).toEqual([[0.6]]);
      for (let i = 0; i < 5; i++) wheelAfter(i === 0 ? 200 : 16, -50);
      expect(onSnap.mock.calls).toEqual([[0.6], [0.3]]);
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("doesn't close right after a slow wheel scrolled the content", () => {
      const target = getWheelTarget({}, () => {
        const content = document.createElement("div");
        content.style.overflowY = "auto";
        vi.spyOn(content, "clientHeight", "get").mockReturnValue(100);
        vi.spyOn(content, "scrollHeight", "get").mockReturnValue(300);
        screen.getByRole("dialog").append(content);
        content.scrollTop = 50;
        wheelAfter(1000, -100, content);
        content.scrollTop = 0;
        wheelAfter(300, -100, content);
        wheelAfter(300, -100, content);
        expect(getViewport().scrollTo).not.toHaveBeenCalled();
        wheelAfter(700, -100, content);
      });
      expect(target).toBe(0);
    });

    it("closes with one step of a mouse that scrolls by lines", () => {
      const target = getWheelTarget({}, () =>
        fireEvent.wheel(screen.getByRole("dialog"), {
          deltaY: -3,
          deltaMode: WheelEvent.DOM_DELTA_LINE,
        }),
      );
      expect(target).toBe(0);
    });

    it("leaves a slightly slanted swipe to content that scrolls across", () => {
      render(<TestDrawer defaultOpen />);
      const table = document.createElement("div");
      table.style.overflowX = "auto";
      vi.spyOn(table, "clientWidth", "get").mockReturnValue(100);
      vi.spyOn(table, "scrollWidth", "get").mockReturnValue(300);
      screen.getByRole("dialog").append(table);

      expect(fireEvent.wheel(table, { deltaX: 60, deltaY: 4 })).toBe(true);
      expect(fireEvent.wheel(table, { deltaX: 4, deltaY: 60 })).toBe(false);
      // Nothing left to scroll that way, so it would move the drawer.
      expect(fireEvent.wheel(table, { deltaX: -60, deltaY: 4 })).toBe(false);
    });

    it("ignores a wheel that something in the drawer handled", () => {
      const target = getWheelTarget({}, () => {
        const map = document.createElement("div");
        map.addEventListener("wheel", (event) => event.preventDefault());
        screen.getByRole("dialog").append(map);
        wheel(-100, map);
      });
      expect(target).toBeUndefined();
    });
  });
});

describe("nested drawers", () => {
  it("stay in front of their parent until the last one is closed", async () => {
    render(
      <Drawer defaultOpen>
        <DrawerContent>
          <DrawerTitle>Parent</DrawerTitle>
          <TestDrawer defaultOpen />
          <Drawer defaultOpen>
            <DrawerContent>
              <DrawerTitle>Second</DrawerTitle>
              <DrawerClose>Close second</DrawerClose>
            </DrawerContent>
          </Drawer>
        </DrawerContent>
      </Drawer>,
    );
    const parent = screen
      .getByText("Parent")
      .closest("[data-slot=drawer-content]");
    await waitFor(() => expect(parent).toHaveAttribute("data-stacked"));
    fireEvent.click(screen.getByText("Close second"));
    await waitFor(() => expect(screen.queryByText("Second")).toBeNull());
    expect(parent).toHaveAttribute("data-stacked");

    fireEvent.click(screen.getByText("Done"));
    await waitFor(() => expect(parent).not.toHaveAttribute("data-stacked"));
  });

  it("makes way for a new drawer only once that slides in", async () => {
    render(
      <Drawer defaultOpen>
        <DrawerContent>
          <DrawerTitle>Behind</DrawerTitle>
          <TestDrawer />
        </DrawerContent>
      </Drawer>,
    );
    fireEvent.click(screen.getByText("Open"));
    const [behind, front] = document.querySelectorAll(
      "[data-slot=drawer-content]",
    );
    expect(front).toHaveAttribute("data-starting-style");
    expect(behind).not.toHaveAttribute("data-stacked");
    await waitFor(() => expect(behind).toHaveAttribute("data-stacked"));
    expect(front).not.toHaveAttribute("data-starting-style");
  });

  function renderNested(...directions: DrawerDirection[]): HTMLElement[] {
    render(
      directions.reduceRight<React.ReactElement | null>(
        (nested, direction) => (
          <Drawer defaultOpen direction={direction}>
            <DrawerContent>{nested}</DrawerContent>
          </Drawer>
        ),
        null,
      )!,
    );
    return Array.from(
      document.querySelectorAll<HTMLElement>("[data-slot=drawer-content]"),
    );
  }

  function getDepth(popup: HTMLElement): string {
    return popup.style.getPropertyValue("--drawer-depth");
  }

  it("counts the drawers in front", () => {
    const popups = renderNested("bottom", "bottom", "bottom");
    expect(popups.map(getDepth)).toEqual(["2", "1", ""]);
    expect(popups[0]).toHaveAttribute("data-stacked");
    expect(popups[2]).not.toHaveAttribute("data-stacked");
  });

  /** Moves the front drawer without letting it settle. */
  function dragFront(popup: HTMLElement, visible: number): void {
    const front = popup.closest<HTMLElement>("[data-slot=drawer-viewport]")!;
    const scope = front.closest<HTMLElement>("[data-slot=drawer-scope]")!;
    const runway = parseFloat(scope.style.getPropertyValue("--drawer-runway"));
    act(() => {
      front.scrollTop = runway + visible;
      front.dispatchEvent(new Event("scroll"));
    });
  }

  it("follows the front drawer as it is swiped away", () => {
    const popups = renderNested("bottom", "bottom", "bottom");
    dragFront(popups[2], DRAWER / 2);
    expect(popups.map(getDepth)).toEqual(["1.5", "0.5", ""]);
    // Only the one right behind it comes into view.
    expect(popups[0]).not.toHaveAttribute("data-revealed");
    expect(popups[1]).toHaveAttribute("data-revealed");
  });

  it("follows it all the way back, so nothing moves once it rests", () => {
    const popups = renderNested("bottom", "bottom", "bottom");
    dragFront(popups[2], DRAWER - 20);
    dragFront(popups[2], DRAWER - 1);
    dragFront(popups[2], DRAWER);
    expect(popups.map(getDepth)).toEqual(["2", "1", ""]);
  });

  it.each([
    [
      "starts slowly up to its own size behind a shorter one",
      400,
      200,
      "-150px",
    ],
    ["comes down evenly behind a taller one", 200, 400, "100px"],
  ])("%s", async (_, behindSize, frontSize, ahead) => {
    drawerSize = behindSize;
    render(
      <Drawer defaultOpen>
        <DrawerContent>
          <DrawerTitle>Behind</DrawerTitle>
          <TestDrawer />
        </DrawerContent>
      </Drawer>,
    );
    drawerSize = frontSize;
    fireEvent.click(screen.getByText("Open"));
    const [behind, front] = document.querySelectorAll<HTMLElement>(
      "[data-slot=drawer-content]",
    );
    await waitFor(() => expect(behind).toHaveAttribute("data-stacked"));
    dragFront(front, frontSize / 2);
    expect(behind.style.getPropertyValue("--drawer-ahead")).toBe(ahead);
  });

  it("doesn't stack drawers from different edges", () => {
    const popups = renderNested("bottom", "right");
    expect(popups.map(getDepth)).toEqual(["", ""]);
    expect(popups[0]).not.toHaveAttribute("data-stacked");
  });
});

describe("overscroll", () => {
  it.each([
    [true, true, ""],
    [120, true, "120px"],
    [0, false, "0px"],
    [false, false, ""],
  ])("takes %s", (overscroll, isOn, size) => {
    render(<TestDrawer defaultOpen overscroll={overscroll} />);
    const scope = document.querySelector<HTMLElement>(
      "[data-slot=drawer-scope]",
    )!;
    expect(scope.hasAttribute("data-overscroll")).toBe(isOn);
    expect(scope.style.getPropertyValue("--drawer-overscroll-size")).toBe(size);
  });
});

describe("DrawerIndent", () => {
  function getSunk(): string {
    return document
      .querySelector<HTMLElement>("[data-slot=drawer-indent-page]")!
      .style.getPropertyValue("--drawer-sunk");
  }

  it("follows the drawer, and lets go of the page once it's closed", async () => {
    render(
      <DrawerIndent>
        <TestDrawer defaultOpen />
      </DrawerIndent>,
    );
    const indent = document.querySelector("[data-slot=drawer-indent]");
    expect(getSunk()).toBe("1");
    expect(indent).toHaveAttribute("data-active");

    dragTo(DRAWER / 2);
    expect(getSunk()).toBe("0.5");
    expect(indent).toHaveAttribute("data-moving");

    fireEvent.click(screen.getByText("Done"));
    expect(getSunk()).toBe("0");
    await waitFor(() => expect(indent).not.toHaveAttribute("data-active"));
  });

  it("only sinks on the way to the last snap point", () => {
    render(
      <DrawerIndent>
        <TestDrawer defaultOpen snapPoints={["100px", "300px", 1]} />
      </DrawerIndent>,
    );
    expect(getSunk()).toBe("0");
    dragTo(300);
    expect(getSunk()).toBe("0");
    dragTo(400);
    expect(getSunk()).toBe("0.5");
  });

  it("stays sunk once a swipe settles on the last snap point", () => {
    render(
      <DrawerIndent>
        <TestDrawer defaultOpen snapPoints={[0.4, 1]} />
      </DrawerIndent>,
    );
    swipeTo(DRAWER);
    expect(getSunk()).toBe("1");
    expect(
      document.querySelector("[data-slot=drawer-indent]"),
    ).not.toHaveAttribute("data-moving");
    swipeTo(DRAWER * 0.4);
    expect(getSunk()).toBe("0");
  });

  it("stays put for a drawer that isn't modal", () => {
    render(
      <DrawerIndent>
        <TestDrawer defaultOpen modal={false} />
      </DrawerIndent>,
    );
    expect(getSunk()).toBe("");
  });

  it("flattens its corners before the drawer is gone", () => {
    render(
      <DrawerIndent>
        <TestDrawer defaultOpen />
      </DrawerIndent>,
    );
    const indent = document.querySelector("[data-slot=drawer-indent]");
    expect(indent).toHaveAttribute("data-round");
    dragTo(DRAWER / 2);
    expect(indent).toHaveAttribute("data-round");
    dragTo(DRAWER / 5);
    expect(indent).not.toHaveAttribute("data-round");
  });

  it("shrinks and moves by its own styles", () => {
    const style = { "--drawer-indent-shrink": 0.2 } as React.CSSProperties;
    render(
      <DrawerIndent style={style}>
        <TestDrawer defaultOpen />
      </DrawerIndent>,
    );
    const indent = document.querySelector<HTMLElement>(
      "[data-slot=drawer-indent]",
    )!;
    vi.spyOn(indent, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 400, 600),
    );
    fireEvent(window, new Event("resize"));

    const page = indent.querySelector<HTMLElement>(
      "[data-slot=drawer-indent-page]",
    )!;
    const get = (name: string): string =>
      page.style.getPropertyValue(`--drawer-indent-${name}`);
    expect(Number(get("scale"))).toBeCloseTo(0.8);
    // Half its width from the top, for the same gap there as at the sides.
    expect(get("origin")).toBe("200px 200px");

    // The page can scroll while the drawer is still closing.
    vi.spyOn(indent, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, -100, 400, 600),
    );
    fireEvent.scroll(window);
    expect(get("origin")).toBe("200px 300px");
    expect(get("inset")).toMatch(/^100px 0px /);
  });
});

describe("DrawerBody", () => {
  function scrollBody(scrollTop: number): string {
    const body = document.querySelector<HTMLElement>(
      "[data-slot=scroll-area-viewport]",
    )!;
    const reach = body.querySelector("[data-slot=drawer-reach]")!;
    const getReachHeight = (): number => parseFloat(getReach()) || 0;
    Object.defineProperties(body, {
      clientHeight: { value: 200, configurable: true },
      scrollHeight: { get: () => 500 + getReachHeight(), configurable: true },
    });
    Object.defineProperty(reach.parentElement, "offsetHeight", {
      value: 500,
      configurable: true,
    });
    body.scrollTop = scrollTop;
    fireEvent.scroll(body);
    return body.style.overscrollBehaviorY;
  }

  function renderBody(expandAtEnd?: boolean): void {
    render(
      <Drawer defaultOpen snapPoints={[0.4, 1]}>
        <DrawerContent>
          <DrawerHandle />
          <DrawerTitle>Title</DrawerTitle>
          <DrawerBody expandAtEnd={expandAtEnd}>Content</DrawerBody>
        </DrawerContent>
      </Drawer>,
    );
  }

  describe("pressed with a mouse", () => {
    const EMPTY = "[data-slot=scroll-area-viewport], [data-native-scroll]";
    const TALL = { scrollHeight: 500 };
    const WIDE = { scrollWidth: 500 };

    /** Whether a drag from `y` in a body of 200 by 200px moves the drawer. */
    async function dragFrom(
      selector: string,
      y: number,
      content: { scrollWidth?: number; scrollHeight?: number } = {},
      props?: React.ComponentProps<typeof DrawerBody>,
    ): Promise<boolean> {
      const sizes = {
        clientWidth: 200,
        clientHeight: 200,
        scrollWidth: 200,
        scrollHeight: 200,
        ...content,
      };
      // Before it renders, or it would leave out its scrollbars.
      for (const name of Object.keys(sizes) as (keyof typeof sizes)[]) {
        vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(
          function (this: HTMLElement) {
            if (this.matches(EMPTY)) return sizes[name];
            return getSlot(this) === "drawer-viewport" ? VIEWPORT : 0;
          },
        );
      }
      Element.prototype.setPointerCapture = vi.fn();
      render(
        <Drawer defaultOpen>
          <DrawerContent>
            <DrawerTitle>Title</DrawerTitle>
            <DrawerBody {...props}>Content</DrawerBody>
          </DrawerContent>
        </Drawer>,
      );
      await act(async () => {});

      const mouse = { button: 0, pointerId: 1, pointerType: "mouse" };
      const target = document.querySelector(selector)!;
      fireEvent.pointerDown(target, { ...mouse, clientY: y });
      fireEvent.pointerMove(window, { ...mouse, clientY: y - 50 });
      const isDragging = "dragging" in getViewport().dataset;
      fireEvent.pointerUp(window, mouse);
      // A release ignores the click that follows it, until the next task.
      await new Promise((resolve) => setTimeout(resolve));
      return isDragging;
    }

    it.each([false, true])(
      "drags the drawer by its empty space, with `nativeScroll={%s}`",
      async (nativeScroll) => {
        expect(await dragFrom(EMPTY, 100, {}, { nativeScroll })).toBe(true);
      },
    );

    it("doesn't by its content", async () => {
      expect(await dragFrom("[data-slot=drawer-body-content]", 100)).toBe(
        false,
      );
    });

    it("doesn't by its empty space with `data-drawer-no-drag`", async () => {
      const props = { nativeScroll: false, "data-drawer-no-drag": "" };
      expect(await dragFrom(EMPTY, 100, {}, props)).toBe(false);
    });

    it("doesn't by a native scrollbar", async () => {
      const props = { nativeScroll: true };
      expect(await dragFrom(EMPTY, 100, TALL, props)).toBe(false);
      cleanup();
      expect(await dragFrom(EMPTY, 195, WIDE, props)).toBe(false);
      cleanup();
      // Above the one at the bottom.
      expect(await dragFrom(EMPTY, 100, WIDE, props)).toBe(true);
    });

    it.each(["scrollbar", "corner"])("doesn't by its own %s", async (part) => {
      const selector = `[data-slot=scroll-area-${part}]`;
      expect(await dragFrom(selector, 100, { ...TALL, ...WIDE })).toBe(false);
    });
  });

  it("hands a swipe past its end to the drawer", () => {
    renderBody();
    expect(scrollBody(600)).toBe("");
  });

  it("keeps it with `expandAtEnd={false}`, but only at the end", () => {
    renderBody(false);
    // 300px of its own, and 300 that the drawer has off screen.
    expect(scrollBody(600)).toBe("contain");
    expect(scrollBody(150)).toBe("");
    expect(scrollBody(0)).toBe("");
  });

  it.each([
    [0, "0px"],
    // 1px past its own end, which is only rounding.
    [301, "0px"],
    // 100px past its own end, and 1 for rounding.
    [400, "101px"],
  ])("scrolled to %s, keeps %s of extra range on the way up", (top, reach) => {
    renderBody();
    expect(getReach()).toBe("300px");
    scrollBody(top);
    dragTo(300);
    expect(getReach()).toBe(reach);
  });

  it("doesn't hold content that bounces past its range on iOS", () => {
    renderBody();
    const content = document.querySelector<HTMLElement>(
      "[data-slot=drawer-body-content]",
    )!;
    scrollBody(601);
    const excess = content.style.getPropertyValue("--drawer-excess");
    scrollBody(640);
    expect(content.style.getPropertyValue("--drawer-excess")).toBe(excess);

    swipeTo(DRAWER);
    scrollBody(340);
    expect(content.style.getPropertyValue("--drawer-excess")).toBe("0px");
  });

  it("scrolls from its own end when touched while the drawer bounces back", () => {
    renderBody();
    scrollBody(400);
    dragTo(DRAWER + 60);
    dragTo(DRAWER + 20);
    fireEvent.touchStart(getViewport());
    expect(
      document.querySelector("[data-slot=scroll-area-viewport]")!.scrollTop,
    ).toBe(300);
  });

  it.each([
    // The 500px drawer is 200px open. Its body ends 76px before it does, and
    // keeps 16px clear of the screen edge.
    ["", "240px"],
    ["sticky", "300px"],
  ])("with a footer (%s), gives the body %s of extra range", (style, reach) => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const isBody = /^(scroll-area-viewport|drawer-body)$/.test(
          getSlot(this) ?? "",
        );
        return { bottom: isBody ? 424 : 500, height: 0 } as DOMRect;
      },
    );
    render(
      <Drawer defaultOpen snapPoints={[0.4, 1]}>
        <DrawerContent>
          <DrawerTitle>Title</DrawerTitle>
          <DrawerBody>Content</DrawerBody>
          <DrawerFooter style={{ position: style as "sticky" }}>
            Done
          </DrawerFooter>
        </DrawerContent>
      </Drawer>,
    );
    expect(getReach()).toBe(reach);
  });

  it("keeps the padding below its content without a footer", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const isScroller = getSlot(this) === "scroll-area-viewport";
        return { bottom: isScroller ? 480 : 500, height: 0 } as DOMRect;
      },
    );
    render(
      <Drawer defaultOpen snapPoints={[0.4, 1]}>
        <DrawerContent>
          <DrawerTitle>Title</DrawerTitle>
          <DrawerBody>Content</DrawerBody>
        </DrawerContent>
      </Drawer>,
    );
    expect(getReach()).toBe("300px");
  });

  it.each([
    // Its own size, and 1 for rounding.
    ["sticky", "0px", "77px"],
    ["sticky", "16px", "93px"],
    ["static", "0px", ""],
  ])("limits a %s footer, %s above the edge, by %s", (style, bottom, size) => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(76);
    render(
      <Drawer defaultOpen>
        <DrawerContent>
          <DrawerTitle>Title</DrawerTitle>
          <DrawerFooter style={{ position: style as "sticky", bottom }}>
            Done
          </DrawerFooter>
        </DrawerContent>
      </Drawer>,
    );
    const footer = screen.getByText("Done");
    expect(footer.previousElementSibling!.hasAttribute("data-sticky")).toBe(
      style === "sticky",
    );
    expect(footer.style.getPropertyValue("--drawer-footer-size")).toBe(size);
  });

  it.each([
    [true, "Collapse drawer"],
    [false, "Expand drawer"],
  ])("`expandAtEnd={%s}` also decides for the wheel", (expandAtEnd, label) => {
    renderBody(expandAtEnd);
    scrollBody(300);
    fireEvent.wheel(screen.getByText("Content"), { deltaY: 100 });
    expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
  });
});

describe("DrawerHandle", () => {
  it("steps through the snap points and starts over, without closing", () => {
    const onOpenChange = vi.fn();
    render(
      <TestDrawer
        defaultOpen
        snapPoints={["120px", 0.5, 1]}
        onOpenChange={onOpenChange}
      />,
    );
    const handle = screen.getByRole("button", { name: "Expand drawer" });

    fireEvent.click(handle);
    expect(getVisible()).toBe(250);
    fireEvent.click(handle);
    expect(getVisible()).toBe(500);
    expect(handle).toHaveAccessibleName("Collapse drawer");
    fireEvent.click(handle);
    expect(getVisible()).toBe(120);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("moves between snap points with the arrow keys", () => {
    render(<TestDrawer defaultOpen snapPoints={["120px", 0.5, 1]} />);
    const handle = screen.getByRole("button", { name: "Expand drawer" });

    fireEvent.keyDown(handle, { key: "ArrowUp" });
    expect(getVisible()).toBe(250);
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    expect(getVisible()).toBe(120);
  });

  it("is only decoration with a single snap point", () => {
    const onOpenChange = vi.fn();
    render(<TestDrawer defaultOpen onOpenChange={onOpenChange} />);
    const handle = document.querySelector("[data-slot=drawer-handle]")!;

    expect(handle.tagName).toBe("DIV");
    expect(handle).toHaveAttribute("aria-hidden", "true");
    fireEvent.click(handle);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("close button", () => {
  function getCloseButton(): HTMLElement | null {
    return screen.queryByRole("button", { name: "Close" });
  }

  it("closes the drawer", () => {
    const onOpenChange = vi.fn();
    render(
      <Drawer defaultOpen onOpenChange={onOpenChange}>
        <DrawerContent showCloseButton />
      </Drawer>,
    );
    fireEvent.click(getCloseButton()!);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "close-press" }),
    );
  });

  it("is left to screen readers by default", () => {
    render(<TestDrawer defaultOpen />);
    expect(getCloseButton()).toHaveClass("sr-only");
    expect(getCloseButton()).toHaveAttribute("tabindex", "-1");
  });

  it("is left out of a drawer that isn't dismissible", () => {
    render(<TestDrawer defaultOpen dismissible={false} />);
    expect(getCloseButton()).toBeNull();
  });
});
