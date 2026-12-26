import { describe, it, expect, afterEach } from "vitest";
import {
  canScrollWithin,
  findNearestIndex,
  createGlide,
  findReleaseIndex,
  findSnapPointIndex,
  getKeyScrollDelta,
  opensKeyboard,
  snapPointToLength,
} from "@/registry/default/drawer/lib/drawer-utils";

describe("snap points", () => {
  it("measures fractions against the drawer and keeps pixels", () => {
    expect(snapPointToLength(0.4)).toBe(
      "calc(0.4 * var(--drawer-full-size, 100%))",
    );
    expect(snapPointToLength("92px")).toBe("92px");
  });

  it("falls back to the last snap point for null and unknown values", () => {
    expect(findSnapPointIndex(["92px", 1], "92px")).toBe(0);
    expect(findSnapPointIndex(["92px", 1], null)).toBe(1);
    expect(findSnapPointIndex(["92px", 1], 0.5)).toBe(1);
  });

  it("finds the nearest position", () => {
    expect(findNearestIndex([0, 300, 800], 140)).toBe(0);
    expect(findNearestIndex([0, 300, 800], 160)).toBe(1);
    expect(findNearestIndex([0, 300, 800], 900)).toBe(2);
  });
});

describe("createGlide", () => {
  /** px per ms over the first ms. */
  const getSpeed = (glide: (elapsed: number) => number): number =>
    glide(1) - glide(0);

  it("starts where it was let go, at the same speed", () => {
    const glide = createGlide(100, 400, 1);
    expect(glide(0)).toBe(100);
    expect(getSpeed(glide)).toBeCloseTo(1, 1);
    expect(glide(1000)).toBeCloseTo(400, 1);
  });

  it("never shoots past the target, however hard the flick", () => {
    const glide = createGlide(390, 400, 5);
    for (let elapsed = 0; elapsed < 500; elapsed += 4) {
      expect(glide(elapsed)).toBeLessThanOrEqual(400);
    }
    expect(glide(500)).toBeCloseTo(400, 1);
  });

  it("turns around when let go while moving away", () => {
    const glide = createGlide(350, 400, -0.5);
    expect(glide(16)).toBeLessThan(350);
    expect(glide(1000)).toBeCloseTo(400, 1);
  });

  it("stays put when it's already there", () => {
    expect(createGlide(400, 400, 1)(16)).toBe(400);
  });
});

describe("findNearestIndex", () => {
  it("picks the preferred one of several in the same place, or the last", () => {
    expect(findNearestIndex([200, 400, 400], 390)).toBe(2);
    expect(findNearestIndex([200, 400, 400], 390, 1)).toBe(1);
    expect(findNearestIndex([200, 400, 400], 210, 1)).toBe(0);
  });
});

describe("opensKeyboard", () => {
  it.each([
    ["<input>", true],
    ["<textarea></textarea>", true],
    ['<input type="range">', false],
    ['<input type="checkbox">', false],
    ["<select></select>", false],
    ["<input disabled>", false],
  ])("%s", (html, expected) => {
    const parent = document.createElement("div");
    parent.innerHTML = html;
    // jsdom has no `isContentEditable`.
    expect(Boolean(opensKeyboard(parent.firstElementChild))).toBe(expected);
  });
});

describe("findReleaseIndex", () => {
  const base = {
    positions: [0, 300, 800],
    velocity: 0,
    sequential: false,
  };

  it("settles on the nearest stop when released at rest", () => {
    expect(findReleaseIndex({ ...base, position: 320 })).toBe(1);
  });

  it("carries a flick to the next stop", () => {
    expect(findReleaseIndex({ ...base, position: 350, velocity: 2 })).toBe(2);
    expect(findReleaseIndex({ ...base, position: 250, velocity: -2 })).toBe(0);
  });

  it("stops a flick at the first stop it reaches when sequential", () => {
    const down = { ...base, position: 600, velocity: -5 };
    expect(findReleaseIndex(down)).toBe(0);
    expect(findReleaseIndex({ ...down, sequential: true })).toBe(1);

    const up = { ...base, position: 20, velocity: 5 };
    expect(findReleaseIndex(up)).toBe(2);
    expect(findReleaseIndex({ ...up, sequential: true })).toBe(1);
  });

  it("settles where it was dragged to when sequential", () => {
    const drag = { ...base, sequential: true };
    expect(findReleaseIndex({ ...drag, position: 850 })).toBe(2);
    expect(findReleaseIndex({ ...drag, position: 40 })).toBe(0);
  });
});

describe("canScrollWithin", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  function setup(scrollTop: number): { boundary: Element; target: Element } {
    document.body.innerHTML =
      '<div id="boundary"><div id="list" style="overflow-y: auto"><p id="target"></p></div></div>';
    const list = document.getElementById("list")!;
    Object.defineProperties(list, {
      scrollHeight: { value: 500 },
      clientHeight: { value: 200 },
    });
    list.scrollTop = scrollTop;
    return {
      boundary: document.getElementById("boundary")!,
      target: document.getElementById("target")!,
    };
  }

  it("is true while an inner scroller has room in that direction", () => {
    const { boundary, target } = setup(100);
    expect(canScrollWithin(target, boundary, "y", 1)).toBe(true);
    expect(canScrollWithin(target, boundary, "y", -1)).toBe(true);
  });

  it("is false once the inner scroller reaches that end", () => {
    const top = setup(0);
    expect(canScrollWithin(top.target, top.boundary, "y", -1)).toBe(false);
    const end = setup(300);
    expect(canScrollWithin(end.target, end.boundary, "y", 1)).toBe(false);
  });

  it("counts sideways from the right on right-to-left pages", () => {
    const { boundary, target } = setup(0);
    const list = document.getElementById("list")!;
    list.style.cssText = "overflow-x: auto; direction: rtl";
    Object.defineProperties(list, {
      scrollWidth: { value: 500 },
      clientWidth: { value: 200 },
    });
    expect(canScrollWithin(target, boundary, "x", -1)).toBe(true);
    expect(canScrollWithin(target, boundary, "x", 1)).toBe(false);
    list.scrollLeft = -300;
    expect(canScrollWithin(target, boundary, "x", -1)).toBe(false);
    expect(canScrollWithin(target, boundary, "x", 1)).toBe(true);
  });

  it("ignores scrollers on the other axis and the boundary itself", () => {
    const { boundary, target } = setup(100);
    expect(canScrollWithin(target, boundary, "x", 1)).toBe(false);
    expect(canScrollWithin(boundary, boundary, "y", 1)).toBe(false);
  });
});

describe("getKeyScrollDelta", () => {
  const press = (key: string, init: KeyboardEventInit = {}): KeyboardEvent =>
    new KeyboardEvent("keydown", { key, ...init });

  it("reads the direction of vertical scroll keys", () => {
    expect(getKeyScrollDelta(press("Home"), "y")).toBe(-1);
    expect(getKeyScrollDelta(press("PageDown"), "y")).toBe(1);
    expect(getKeyScrollDelta(press(" "), "y")).toBe(1);
    expect(getKeyScrollDelta(press(" ", { shiftKey: true }), "y")).toBe(-1);
  });

  it("only counts left and right arrows on the x axis", () => {
    expect(getKeyScrollDelta(press("ArrowRight"), "x")).toBe(1);
    expect(getKeyScrollDelta(press("Home"), "x")).toBe(0);
  });

  it("ignores other keys and shortcuts", () => {
    expect(getKeyScrollDelta(press("a"), "y")).toBe(0);
    expect(getKeyScrollDelta(press("ArrowUp", { ctrlKey: true }), "y")).toBe(0);
  });
});
