"use client";

import * as React from "react";
import {
  Listbox,
  ListboxItem,
  ListboxLabel,
  ListboxList,
} from "@/registry/default/listbox/listbox";

const labels = [
  { label: "Bug", value: "bug", color: "bg-red-500" },
  { label: "Design", value: "design", color: "bg-violet-500" },
  { label: "Docs", value: "docs", color: "bg-sky-500" },
  { label: "Feature", value: "feature", color: "bg-emerald-500" },
  { label: "Good first issue", value: "good-first-issue", color: "bg-teal-500" },
  { label: "Performance", value: "performance", color: "bg-amber-500" },
  { label: "Question", value: "question", color: "bg-pink-500" },
  { label: "Security", value: "security", color: "bg-orange-500" },
  { label: "Tests", value: "tests", color: "bg-lime-500" },
];

export default function ListboxMultiple() {
  const [value, setValue] = React.useState<string[]>(["bug", "performance"]);

  return (
    <Listbox multiple value={value} onValueChange={setValue}>
      <div className="grid w-64 gap-2">
        <div className="flex items-baseline justify-between">
          <ListboxLabel>Labels</ListboxLabel>
          <span className="text-muted-foreground text-sm tabular-nums">
            {value.length} of {labels.length} selected
          </span>
        </div>
        <ListboxList className="max-h-64">
          {labels.map((item) => (
            <ListboxItem key={item.value} value={item.value}>
              <span
                aria-hidden
                className={`size-2 shrink-0 rounded-full ${item.color}`}
              />
              {item.label}
            </ListboxItem>
          ))}
        </ListboxList>
      </div>
    </Listbox>
  );
}
