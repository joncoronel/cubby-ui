import { afterEach, describe, expect, it, vi } from "vitest";
import {
  followTrack,
  holdTransitions,
  mapTrack,
  splitTrack,
  unfollowTrack,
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

describe("holdTransitions", () => {
  function createTransition(): Animation {
    const transition = {
      transitionProperty: "scale",
      currentTime: 250,
      playState: "running",
      pause: () => (transition.playState = "paused"),
      play: () => (transition.playState = "running"),
    };
    return transition as unknown as Animation;
  }

  afterEach(() => vi.unstubAllGlobals());

  it("has new transitions wait at their start for the next frame", () => {
    const frames: (() => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: () => void) =>
      frames.push(callback),
    );
    const [before, started, canceled] = [1, 2, 3].map(createTransition);
    const other = { currentTime: 80, playState: "running" } as Animation;
    const element = document.createElement("div");
    element.getAnimations = () => [before, started, canceled, other];

    holdTransitions([element], [before]);
    expect(started.playState).toBe("paused");
    expect(started.currentTime).toBe(0);
    expect(before.currentTime).toBe(250);
    expect(other.currentTime).toBe(80);

    Object.assign(canceled, { playState: "idle" });
    frames.forEach((frame) => frame());
    expect(started.playState).toBe("running");
    expect(canceled.playState).toBe("idle");
  });
});

describe("splitTrack", () => {
  it("adds stops where something changes", () => {
    const track = {
      source: document.body,
      axis: "y" as const,
      stops: [
        { offset: 0, front: 100 },
        { offset: 0.2, front: 100 },
        { offset: 1, front: 300 },
      ],
    };
    const { stops } = splitTrack(track, 4);
    expect(stops.map(({ front }) => front)).toEqual([
      100, 100, 150, 200, 250, 300,
    ]);
    expect(stops.map(({ offset }) => Number(offset.toFixed(2)))).toEqual([
      0, 0.2, 0.4, 0.6, 0.8, 1,
    ]);
  });
});
