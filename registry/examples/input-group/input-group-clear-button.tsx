"use client";

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/registry/default/input-group/input-group";

export default function InputGroupClearButton() {
  const [query, setQuery] = React.useState("Quarterly report");
  const inputRef = React.useRef<HTMLInputElement>(null);

  return (
    <InputGroup className="max-w-sm">
      <InputGroupAddon>
        <HugeiconsIcon icon={Search01Icon} strokeWidth={2} aria-hidden />
      </InputGroupAddon>
      <InputGroupInput
        ref={inputRef}
        aria-label="Search files"
        placeholder="Search files…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {query && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon"
            variant="ghost"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              // Back to the field, so the next keystroke starts a new search.
              inputRef.current?.focus();
            }}
          >
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} aria-hidden />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}
