import { describe, it, expect } from "vitest";
import {
  collectVisibleIds,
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

const {
  visibleNodeIds: visible,
  disabledNodesMap: disabled,
  visibleNames: names,
} = collectVisibleIds(tree, new Set(["src"]));

function match(currentId: string, query: string): string | undefined {
  return findTypeaheadMatch(visible, names, disabled, currentId, query);
}

describe("collectVisibleIds", () => {
  it("lists visible nodes in order, with their names", () => {
    expect(visible).toEqual([
      "src",
      "components",
      "hooks",
      "lib",
      "package",
      "readme",
      "readme-old",
      "public",
    ]);
    expect(names.get("readme")).toBe("README.md");
    expect(disabled.has("readme-old")).toBe(true);
  });

  it("leaves out nodes inside collapsed folders", () => {
    const collapsed = collectVisibleIds(tree, new Set());
    expect(collapsed.visibleNodeIds).not.toContain("hooks");
    expect(collapsed.visibleNames.has("hooks")).toBe(false);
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
