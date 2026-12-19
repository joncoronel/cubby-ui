import { describe, it, expect } from "vitest";
import {
  buildNameMap,
  findTypeaheadMatch,
} from "@/registry/default/tree/lib/tree-utils";
import type { TreeNode } from "@/registry/default/tree/tree";

// src/ (expanded) > components/, hooks/, lib/ ; package.json ; README.md ; readme-old.md (disabled)
const tree: TreeNode[] = [
  {
    id: "src",
    name: "src",
    children: [
      { id: "components", name: "components" },
      { id: "hooks", name: "hooks" },
      { id: "lib", name: "lib" },
    ],
  },
  { id: "package", name: "package.json" },
  { id: "readme", name: "README.md" },
  { id: "readme-old", name: "readme-old.md", disabled: true },
  { id: "public", name: "public" },
];

const visible = [
  "src",
  "components",
  "hooks",
  "lib",
  "package",
  "readme",
  "readme-old",
  "public",
];
const names = buildNameMap(tree);
const disabled = new Map([["readme-old", true]]);

function match(currentId: string, query: string): string | undefined {
  return findTypeaheadMatch(visible, names, disabled, currentId, query);
}

describe("buildNameMap", () => {
  it("maps every node, nested ones included, to its name", () => {
    expect(names.get("src")).toBe("src");
    expect(names.get("hooks")).toBe("hooks");
    expect(names.get("readme")).toBe("README.md");
    expect(names.size).toBe(8);
  });
});

describe("findTypeaheadMatch", () => {
  it("jumps to the next name starting with a letter, ignoring case", () => {
    expect(match("src", "r")).toBe("readme");
    expect(match("src", "h")).toBe("hooks");
  });

  it("matches a longer query against the start of the name", () => {
    expect(match("src", "pa")).toBe("package");
    expect(match("src", "pu")).toBe("public");
  });

  it("stays on the current node while a longer query still matches it", () => {
    expect(match("package", "pac")).toBe("package");
  });

  it("cycles through names with a repeated letter, starting after the current node", () => {
    expect(match("package", "p")).toBe("public");
    expect(match("public", "p")).toBe("package");
    expect(match("package", "pp")).toBe("public");
  });

  it("wraps around to the top of the tree", () => {
    expect(match("public", "s")).toBe("src");
  });

  it("skips disabled nodes", () => {
    // "readme-old" also starts with "readme", but it's disabled.
    expect(match("readme", "r")).toBe("readme");
    expect(match("src", "readme-")).toBeUndefined();
  });

  it("returns undefined when nothing matches or the query is empty", () => {
    expect(match("src", "z")).toBeUndefined();
    expect(match("src", "")).toBeUndefined();
  });

  it("starts from the top when the current node isn't visible", () => {
    expect(match("missing", "l")).toBe("lib");
  });
});
