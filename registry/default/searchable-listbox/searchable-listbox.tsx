"use client";

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";

import { cn } from "@/lib/utils";
import { useControllableState } from "@/registry/default/hooks/use-controllable-state";
import { useFuzzyFilter } from "@/registry/default/hooks/use-fuzzy-filter";
import { highlightText } from "@/registry/default/lib/highlight-text";
import {
  POPUP_SEARCH_CLEAR,
  POPUP_SEARCH_FIELD,
  POPUP_SEARCH_ICON,
  POPUP_SEARCH_INPUT,
  POPUP_SEARCH_MENU_FIELD,
} from "@/registry/default/lib/popup-search";
import {
  Listbox,
  ListboxItem,
  ListboxLabel,
  ListboxList,
} from "@/registry/default/listbox/listbox";

export interface SearchableListboxItem {
  value: string;
  /** Plain text: what the search matches and type-ahead jumps to. */
  label: string;
  /** Other words the search should match, e.g. a country's code. */
  keywords?: string[];
  disabled?: boolean;
}

type SingleValueProps = {
  multiple?: false;
  /** The selected value. Use when controlled. */
  value?: string | null;
  /** The initially selected value. Use when uncontrolled. */
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
};

type MultipleValueProps = {
  /** Let several items be selected. The value becomes an array. */
  multiple: true;
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
};

export type SearchableListboxProps<
  Item extends SearchableListboxItem = SearchableListboxItem,
> = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "children"
> &
  (SingleValueProps | MultipleValueProps) & {
    /** Every item, in the order the list shows them before a search. */
    items: readonly Item[];
    /** Names the list. The search field's name is built from it. */
    label: string;
    /** Placeholder for the search field. */
    placeholder?: string;
    /** Row content. Gets the current query, e.g. for `highlightText`. Defaults to the label with the match in bold. */
    renderItem?: (item: Item, query: string) => React.ReactNode;
    /** Shown under the search field when nothing matches. */
    emptyText?: React.ReactNode;
    /** Classes for the panel, e.g. a different height. */
    panelClassName?: string;
    disabled?: boolean;
  };

const FOCUSABLE_OPTION = "[role=option]:not([aria-disabled=true])";

function SearchableListbox<
  Item extends SearchableListboxItem = SearchableListboxItem,
>({
  items,
  label,
  placeholder = "Search…",
  renderItem,
  emptyText = "No results",
  panelClassName,
  disabled = false,
  multiple = false,
  value: valueProp,
  defaultValue,
  onValueChange,
  className,
  ...props
}: SearchableListboxProps<Item>) {
  const [value, setValue] = useControllableState<string | string[] | null>({
    value: valueProp,
    defaultValue: defaultValue ?? (multiple ? [] : null),
    onValueChange: onValueChange as
      | ((value: string | string[] | null) => void)
      | undefined,
  });
  const [query, setQuery] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const listId = React.useId();

  const { filter } = useFuzzyFilter<Item>({ keys: ["label", "keywords"] });
  // A search ranks the best match first; with no query, `items` order stands.
  const results = filter([...items], query.trim());
  const [announcement, setAnnouncement] = React.useState("");

  // Every query change announces its result count. A trailing space on every
  // other message keeps the text changing, so the same count twice in a row
  // (a pasted query, say) is still read.
  function changeQuery(next: string): void {
    setQuery(next);
    const trimmed = next.trim();
    if (!trimmed) {
      setAnnouncement("");
      return;
    }
    const count = filter([...items], trimmed).length;
    const message = `${count} ${count === 1 ? "result" : "results"}`;
    setAnnouncement((previous) =>
      previous.endsWith("\u00a0") ? message : `${message}\u00a0`,
    );
  }
  const selectedCount = Array.isArray(value) ? value.length : 0;

  function handleInputKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>,
  ): void {
    if (event.key === "ArrowDown") {
      // Into the list at the best match, the way a combobox would.
      const first =
        listRef.current?.querySelector<HTMLElement>(FOCUSABLE_OPTION);
      if (first) {
        event.preventDefault();
        first.focus();
      }
    } else if (event.key === "Escape" && query) {
      // Clears the search, and leaves Escape to a dialog around it otherwise.
      event.stopPropagation();
      changeQuery("");
    }
  }

  function handleListKeyDown(event: React.KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== "ArrowUp") return;
    // Up from the first row goes back to the field it came from.
    const first = listRef.current?.querySelector(FOCUSABLE_OPTION);
    if (first && event.target === first) {
      event.preventDefault();
      inputRef.current?.focus();
    }
  }

  const header = (
    <>
      <div
        data-slot="searchable-listbox-field"
        className={cn(
          POPUP_SEARCH_FIELD,
          POPUP_SEARCH_MENU_FIELD,
          disabled && "pointer-events-none",
        )}
      >
        <HugeiconsIcon
          icon={Search01Icon}
          strokeWidth={2}
          className={POPUP_SEARCH_ICON}
          aria-hidden
        />
        <input
          ref={inputRef}
          data-slot="searchable-listbox-input"
          type="text"
          role="searchbox"
          aria-label={`Search ${label}`}
          aria-controls={listId}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          disabled={disabled}
          value={query}
          onChange={(event) => changeQuery(event.target.value)}
          onKeyDown={handleInputKeyDown}
          className={POPUP_SEARCH_INPUT}
        />
        {query && (
          <button
            type="button"
            data-slot="searchable-listbox-clear"
            aria-label="Clear search"
            disabled={disabled}
            className={POPUP_SEARCH_CLEAR}
            onClick={() => {
              changeQuery("");
              inputRef.current?.focus();
            }}
          >
            <HugeiconsIcon
              icon={Cancel01Icon}
              strokeWidth={2}
              className="size-4"
            />
          </button>
        )}
      </div>
      {results.length === 0 && (
        // In the panel, not the listbox, which holds only options.
        <div
          data-slot="searchable-listbox-empty"
          className="text-muted-foreground px-3.5 py-2.5 text-sm"
        >
          {emptyText}
        </div>
      )}
    </>
  );

  return (
    <Listbox<string, boolean>
      multiple={multiple}
      disabled={disabled}
      value={value}
      onValueChange={(next) => setValue(next as string | string[] | null)}
    >
      <div
        data-slot="searchable-listbox"
        className={cn("flex w-full flex-col gap-2", className)}
        {...props}
      >
        <div className="flex items-baseline justify-between gap-3">
          <ListboxLabel>{label}</ListboxLabel>
          {multiple && (
            <span className="text-muted-foreground text-sm tabular-nums">
              {selectedCount} selected
            </span>
          )}
        </div>
        <ListboxList
          ref={listRef}
          id={listId}
          header={header}
          className={cn("h-72", panelClassName)}
          onKeyDown={handleListKeyDown}
        >
          {results.map((item) => (
            <ListboxItem
              key={item.value}
              value={item.value}
              label={item.label}
              disabled={item.disabled}
            >
              {renderItem
                ? renderItem(item, query)
                : highlightText(item.label, query)}
            </ListboxItem>
          ))}
        </ListboxList>
        <span aria-live="polite" className="sr-only">
          {announcement}
        </span>
      </div>
    </Listbox>
  );
}

export { SearchableListbox };
