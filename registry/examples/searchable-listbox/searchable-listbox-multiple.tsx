"use client";

import * as React from "react";
import { highlightText } from "@/registry/default/lib/highlight-text";
import { SearchableListbox } from "@/registry/default/searchable-listbox/searchable-listbox";

const labels = [
  { value: "bug", label: "Bug", color: "bg-red-500" },
  { value: "design", label: "Design", color: "bg-violet-500" },
  { value: "docs", label: "Docs", color: "bg-sky-500" },
  { value: "feature", label: "Feature", color: "bg-emerald-500" },
  {
    value: "good-first-issue",
    label: "Good first issue",
    color: "bg-teal-500",
  },
  { value: "help-wanted", label: "Help wanted", color: "bg-cyan-500" },
  { value: "performance", label: "Performance", color: "bg-amber-500" },
  { value: "question", label: "Question", color: "bg-pink-500" },
  { value: "refactor", label: "Refactor", color: "bg-indigo-500" },
  { value: "security", label: "Security", color: "bg-orange-500" },
  { value: "tests", label: "Tests", color: "bg-lime-500" },
  {
    value: "wontfix",
    label: "Won't fix",
    color: "bg-zinc-500",
    disabled: true,
  },
];

export default function SearchableListboxMultiple() {
  const [value, setValue] = React.useState<string[]>(["bug", "performance"]);

  return (
    <SearchableListbox
      multiple
      label="Labels"
      placeholder="Filter labels…"
      items={labels}
      value={value}
      onValueChange={setValue}
      className="w-72"
      panelClassName="h-80"
      renderItem={(item, query) => (
        <>
          <span
            aria-hidden
            className={`size-2 shrink-0 rounded-full ${item.color}`}
          />
          <span className="truncate">{highlightText(item.label, query)}</span>
        </>
      )}
    />
  );
}
