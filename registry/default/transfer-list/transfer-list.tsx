"use client";

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeft01Icon,
  ArrowLeftDoubleIcon,
  ArrowRight01Icon,
  ArrowRightDoubleIcon,
} from "@hugeicons/core-free-icons";

import { cn } from "@/lib/utils";
import { useControllableState } from "@/registry/default/hooks/use-controllable-state";
import { Button } from "@/registry/default/button/button";
import {
  Listbox,
  ListboxItem,
  ListboxLabel,
  ListboxList,
} from "@/registry/default/listbox/listbox";

export interface TransferListItem {
  value: string;
  /** Plain text, also used to type-ahead to the item. */
  label: string;
  /** A disabled item can't be selected or moved. */
  disabled?: boolean;
}

export interface TransferListProps<
  Item extends TransferListItem = TransferListItem,
> extends Omit<React.ComponentProps<"div">, "defaultValue" | "onChange"> {
  /** Every item, in the order both lists show them. */
  items: readonly Item[];
  /** Values of the items in the target list. Use when controlled. */
  value?: string[];
  /** Values of the items initially in the target list. Use when uncontrolled. */
  defaultValue?: string[];
  /** Called with the target list's values after a move. */
  onValueChange?: (value: string[]) => void;
  /** Label of the list items start in. */
  sourceLabel?: string;
  /** Label of the list items move to. */
  targetLabel?: string;
  /** Row content. Defaults to the item's label. */
  renderItem?: (item: Item) => React.ReactNode;
  /** Shown in a list with no items. */
  emptyText?: React.ReactNode;
  /** Classes for both lists' panels, e.g. a different height. */
  panelClassName?: string;
  disabled?: boolean;
}

type Side = "source" | "target";

function TransferList<Item extends TransferListItem = TransferListItem>({
  items,
  value: valueProp,
  defaultValue = [],
  onValueChange,
  sourceLabel = "Available",
  targetLabel = "Selected",
  renderItem,
  emptyText = "No items",
  panelClassName,
  disabled = false,
  className,
  ...props
}: TransferListProps<Item>) {
  const [value, setValue] = useControllableState<string[]>({
    value: valueProp,
    defaultValue,
    onValueChange,
  });
  // What's picked in each list, waiting to move.
  const [picked, setPicked] = React.useState<Record<Side, string[]>>({
    source: [],
    target: [],
  });
  const [announcement, setAnnouncement] = React.useState("");

  const inTarget = React.useMemo(() => new Set(value), [value]);
  const lists: Record<Side, Item[]> = {
    source: items.filter((item) => !inTarget.has(item.value)),
    target: items.filter((item) => inTarget.has(item.value)),
  };
  const labels: Record<Side, string> = {
    source: sourceLabel,
    target: targetLabel,
  };
  const movable = (side: Side): Item[] =>
    lists[side].filter((item) => !item.disabled);
  // Picks still in their list: a value moved from outside drops out.
  const pickedIn = (side: Side): string[] =>
    picked[side].filter((v) => lists[side].some((item) => item.value === v));

  function move(from: Side, values: string[]): void {
    if (disabled) return;
    const moving = new Set(
      movable(from)
        .filter((item) => values.includes(item.value))
        .map((item) => item.value),
    );
    if (moving.size === 0) return;
    const to: Side = from === "source" ? "target" : "source";
    // Keep `items` order in the target list, whatever order things moved in.
    const ordered = items
      .filter((item) =>
        from === "source"
          ? inTarget.has(item.value) || moving.has(item.value)
          : inTarget.has(item.value) && !moving.has(item.value),
      )
      .map((item) => item.value);
    // Values `items` doesn't hold right now (another page, say) stay put.
    const unknown = value.filter(
      (v) => !items.some((item) => item.value === v),
    );
    setValue([...ordered, ...unknown]);
    // The moved items stay picked where they land, so they're easy to find
    // and to send back. Picks that didn't move stay picked too.
    setPicked({
      [from]: pickedIn(from).filter((v) => !moving.has(v)),
      [to]: [...moving],
    } as Record<Side, string[]>);
    // A trailing space on every other message, so the same move twice in a
    // row still changes the live region's text and is read again.
    const message = `Moved ${moving.size} ${moving.size === 1 ? "item" : "items"} to ${labels[to]}.`;
    setAnnouncement((previous) =>
      previous.endsWith("\u00a0") ? message : `${message}\u00a0`,
    );
  }

  function renderList(side: Side): React.ReactNode {
    const list = lists[side];
    const sidePicked = pickedIn(side);
    const count = sidePicked.length;
    return (
      <Listbox
        multiple
        disabled={disabled}
        value={sidePicked}
        onValueChange={(next) =>
          setPicked((current) => ({ ...current, [side]: next }))
        }
      >
        <div
          data-slot="transfer-list-side"
          className="flex min-w-0 flex-1 flex-col gap-2"
        >
          <div className="flex items-baseline justify-between gap-3">
            <ListboxLabel>{labels[side]}</ListboxLabel>
            <span className="text-muted-foreground text-sm tabular-nums">
              {count > 0 ? `${count} of ${list.length} selected` : list.length}
            </span>
          </div>
          <div className="relative flex">
            <ListboxList className={cn("h-64 flex-1", panelClassName)}>
              {list.map((item) => (
                <ListboxItem
                  key={item.value}
                  value={item.value}
                  label={item.label}
                  disabled={item.disabled}
                  // The second click of a double-click doesn't toggle the row
                  // back off; the double-click then moves it straight across,
                  // as in a desktop app.
                  onClick={(event) => {
                    if (event.detail > 1) event.preventBaseUIHandler();
                  }}
                  onDoubleClick={() => move(side, [item.value])}
                >
                  {renderItem ? renderItem(item) : item.label}
                </ListboxItem>
              ))}
            </ListboxList>
            {list.length === 0 && (
              // Over the panel, not in the listbox, which holds only options.
              <div
                data-slot="transfer-list-empty"
                className="text-muted-foreground pointer-events-none absolute inset-0 flex items-center justify-center text-sm"
              >
                {emptyText}
              </div>
            )}
          </div>
        </div>
      </Listbox>
    );
  }

  const controls: {
    label: string;
    icon: typeof ArrowRight01Icon;
    enabled: boolean;
    onClick: () => void;
  }[] = [
    {
      label: `Move all to ${targetLabel}`,
      icon: ArrowRightDoubleIcon,
      enabled: movable("source").length > 0,
      onClick: () =>
        move(
          "source",
          movable("source").map((item) => item.value),
        ),
    },
    {
      label: `Move selected to ${targetLabel}`,
      icon: ArrowRight01Icon,
      enabled: pickedIn("source").length > 0,
      onClick: () => move("source", pickedIn("source")),
    },
    {
      label: `Move selected to ${sourceLabel}`,
      icon: ArrowLeft01Icon,
      enabled: pickedIn("target").length > 0,
      onClick: () => move("target", pickedIn("target")),
    },
    {
      label: `Move all to ${sourceLabel}`,
      icon: ArrowLeftDoubleIcon,
      enabled: movable("target").length > 0,
      onClick: () =>
        move(
          "target",
          movable("target").map((item) => item.value),
        ),
    },
  ];

  return (
    <div
      data-slot="transfer-list"
      className={cn(
        // Side by side from sm; stacked below it, where the arrows turn to
        // point down and up.
        "flex w-full flex-col gap-3 sm:flex-row sm:items-center",
        className,
      )}
      {...props}
    >
      {renderList("source")}
      <div
        data-slot="transfer-list-controls"
        role="group"
        aria-label="Move items"
        className="flex shrink-0 justify-center gap-1.5 sm:flex-col sm:pt-7"
      >
        {controls.map((control) => (
          <Button
            key={control.label}
            variant="outline"
            size="icon_sm"
            aria-label={control.label}
            disabled={disabled || !control.enabled}
            // A button that just moved the last item disables itself, and
            // would otherwise drop keyboard focus to the page.
            focusableWhenDisabled
            onClick={control.onClick}
          >
            <HugeiconsIcon
              icon={control.icon}
              strokeWidth={2}
              className="max-sm:rotate-90"
            />
          </Button>
        ))}
      </div>
      {renderList("target")}
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}

export { TransferList };
