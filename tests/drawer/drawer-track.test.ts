import { afterEach, describe, expect, it, vi } from "vitest";
import {
  followTrack,
  mapTrack,
  unfollowTrack,
  watchTransitions,
  type DrawerTrack,
} from "@/registry/default/drawer/lib/drawer-track";

function createTrack(): DrawerTrack<{ shown: number }> {
  return {
    source: document.createElement("div"),
    axis: "y",
    stops: [
      { offset: 0, shown: 0 },
      { offset: 0.5, shown: 1 },
    ],
  };
}

describe("mapTrack", () => {
  it("keeps each stop's offset", () => {
    const track = createTrack();
    const mapped = mapTrack(track, ({ shown }) => ({ hidden: 1 - shown }));
    expect(mapped).toEqual({
      source: track.source,
      axis: "y",
      stops: [
        { offset: 0, hidden: 1 },
        { offset: 0.5, hidden: 0 },
      ],
    });
  });
});

describe("followTrack", () => {
  const element = document.createElement("div");
  const apply = ({ shown }: { shown: number }): void => {
    element.style.opacity = `${shown}`;
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    element.remove();
  });

  it("animates between the styles at each stop", () => {
    document.body.append(element);
    const timelines: unknown[] = [];
    vi.stubGlobal(
      "ScrollTimeline",
      class {
        constructor(options: unknown) {
          timelines.push(options);
        }
      },
    );
    const animate = vi.fn(() => ({}) as Animation);
    element.animate = animate;

    const track = createTrack();
    const animations = followTrack(track, [[element, ["opacity"]]], apply);
    expect(animations).toHaveLength(1);
    expect(timelines).toEqual([{ source: track.source, axis: "y" }]);
    expect(animate).toHaveBeenCalledWith(
      [
        { offset: 0, opacity: "0" },
        { offset: 0.5, opacity: "1" },
      ],
      expect.objectContaining({ fill: "both" }),
    );
  });

  it("does nothing without scroll timelines", () => {
    expect(followTrack(createTrack(), [[element, ["opacity"]]], apply)).toEqual(
      [],
    );
  });
});

describe("unfollowTrack", () => {
  it("reads each element's style once all animations are canceled", () => {
    const calls: string[] = [];
    class FakeEffect {
      target = document.createElement("div");
    }
    vi.stubGlobal("KeyframeEffect", FakeEffect);
    vi.stubGlobal("getComputedStyle", () => {
      calls.push("read");
      return {};
    });
    const animations = [new FakeEffect(), new FakeEffect()].map(
      (effect) =>
        ({
          effect,
          cancel: () => calls.push("cancel"),
        }) as unknown as Animation,
    );
    unfollowTrack(animations);
    vi.unstubAllGlobals();
    expect(calls).toEqual(["cancel", "cancel", "read", "read"]);
  });
});

describe("watchTransitions", () => {
  function createTransition(currentTime: number): Animation {
    return { transitionProperty: "scale", currentTime } as unknown as Animation;
  }

  it("rewinds new transitions to their start, and leaves others alone", () => {
    let frame = (): void => {};
    vi.stubGlobal("requestAnimationFrame", (callback: () => void) => {
      frame = callback;
    });
    const element = document.createElement("div");
    const running = createTransition(120);
    const animation = { currentTime: 80 } as Animation;
    let animations = [running, animation];
    element.getAnimations = () => animations;

    const play = watchTransitions([element]);
    const started = createTransition(250);
    animations = [running, animation, started];
    play();
    // Safari has already counted what the page needed until this frame.
    frame();
    expect(started.currentTime).toBe(0);
    expect(running.currentTime).toBe(120);
    expect(animation.currentTime).toBe(80);
    vi.unstubAllGlobals();
  });
});
