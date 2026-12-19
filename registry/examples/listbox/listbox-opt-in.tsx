"use client";

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  File01Icon,
  Folder01Icon,
  Image01Icon,
} from "@hugeicons/core-free-icons";
import {
  Listbox,
  ListboxItem,
  ListboxList,
} from "@/registry/default/listbox/listbox";

const files = [
  { name: "Brand", value: "brand", icon: Folder01Icon },
  { name: "Invoices", value: "invoices", icon: Folder01Icon },
  { name: "cover.png", value: "cover", icon: Image01Icon },
  { name: "hero-dark.png", value: "hero-dark", icon: Image01Icon },
  { name: "notes.md", value: "notes", icon: File01Icon },
  { name: "proposal.pdf", value: "proposal", icon: File01Icon },
  { name: "roadmap.md", value: "roadmap", icon: File01Icon },
];

export default function ListboxOptIn() {
  const [value, setValue] = React.useState<string[]>(["cover"]);

  return (
    <Listbox
      multiple="opt-in"
      activateOnFocus
      value={value}
      onValueChange={setValue}
    >
      <div className="grid w-64 gap-2">
        <ListboxList aria-label="Files">
          {files.map((file) => (
            <ListboxItem key={file.value} value={file.value} indicator={false}>
              <HugeiconsIcon icon={file.icon} strokeWidth={2} />
              {file.name}
            </ListboxItem>
          ))}
        </ListboxList>
        <p className="text-muted-foreground text-sm tabular-nums">
          {value.length === 1 ? "1 item" : `${value.length} items`} selected
        </p>
      </div>
    </Listbox>
  );
}
