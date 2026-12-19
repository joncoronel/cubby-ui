"use client";

import * as React from "react";
import { TransferList } from "@/registry/default/transfer-list/transfer-list";

const people = [
  { value: "ada", label: "Ada Lovelace", email: "ada@example.com" },
  { value: "grace", label: "Grace Hopper", email: "grace@example.com" },
  {
    value: "linus",
    label: "Linus Torvalds",
    email: "linus@example.com",
    disabled: true,
  },
  { value: "margaret", label: "Margaret Hamilton", email: "mh@example.com" },
  { value: "alan", label: "Alan Turing", email: "alan@example.com" },
  { value: "katherine", label: "Katherine Johnson", email: "kj@example.com" },
  { value: "tim", label: "Tim Berners-Lee", email: "tim@example.com" },
];

export default function TransferListCustom() {
  const [members, setMembers] = React.useState<string[]>(["linus", "grace"]);

  return (
    <div className="grid w-full max-w-xl gap-3">
      <TransferList
        items={people}
        value={members}
        onValueChange={setMembers}
        sourceLabel="People"
        targetLabel="Team"
        emptyText="Nobody yet"
        panelClassName="h-72"
        renderItem={(person) => (
          <span className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden
              className="bg-muted text-muted-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-[0.625rem] font-medium"
            >
              {person.label
                .split(" ")
                .map((part) => part[0])
                .join("")}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate">{person.label}</span>
              <span className="text-muted-foreground truncate text-xs">
                {person.email}
              </span>
            </span>
          </span>
        )}
      />
      <p className="text-muted-foreground text-sm">
        Linus owns the team, so he can&apos;t be removed.
      </p>
    </div>
  );
}
