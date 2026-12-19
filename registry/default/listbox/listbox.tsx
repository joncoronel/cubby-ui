"use client";

import * as React from "react";
import { ListboxPreview as BaseListbox } from "@base-ui/react/listbox";
import { HugeiconsIcon } from "@hugeicons/react";
import { CheckIcon } from "@hugeicons/core-free-icons";

import { cn } from "@/lib/utils";
import { POPUP_ITEM } from "@/registry/default/lib/popup-search";
import {
  elevatedSurface,
  type SurfaceLevel,
} from "@/registry/default/lib/elevated";
import {
  ScrollArea,
  type ScrollAreaProps,
} from "@/registry/default/scroll-area/scroll-area";

// Listbox is a preview API in Base UI and may change in a minor release.
const Listbox = BaseListbox.Root;

function ListboxLabel({ className, ...props }: BaseListbox.Label.Props) {
  return (
    <BaseListbox.Label
      data-slot="listbox-label"
      className={cn(
        "text-foreground text-sm leading-5 font-medium select-none",
        className,
      )}
      {...props}
    />
  );
}

interface ListboxListProps
  extends
    Omit<BaseListbox.List.Props, "className">,
    Pick<
      ScrollAreaProps,
      | "fadeEdges"
      | "scrollbarGutter"
      | "persistScrollbar"
      | "hideScrollbar"
      | "nativeScroll"
    > {
  /** Styles the panel, e.g. its width or a `max-h-*` cap the list scrolls under. */
  className?: string;
  /** Class applied to the list inside the scroll area. */
  listClassName?: string;
  /** Content pinned in the panel above the rows, which scroll under it, e.g. a search field. */
  header?: React.ReactNode;
  /** Surface elevation level for the panel bg (1-8). Defaults to 1. */
  level?: SurfaceLevel;
  /** Shadow weight (1-8). Defaults to `level`. */
  shadowLevel?: SurfaceLevel;
}

function ListboxList({
  className,
  listClassName,
  fadeEdges = true,
  scrollbarGutter = false,
  persistScrollbar,
  hideScrollbar,
  nativeScroll = false,
  level = 1,
  shadowLevel,
  header,
  ...props
}: ListboxListProps) {
  return (
    <div
      data-slot="listbox"
      data-level={level}
      className={cn(
        // A panel that holds its rows like a popup does, so a list on the
        // page reads as the same family as Select's and the menus'.
        "relative flex flex-col overflow-hidden rounded-xl",
        elevatedSurface(level, shadowLevel ?? level),
        // Rows take focus as the arrow keys move, and ring themselves. The
        // panel rings only when the list itself has focus, e.g. while empty.
        "outline-0 -outline-offset-1 outline-transparent transition-[outline-width,outline-color] duration-100 ease-out outline-solid",
        "has-[[role=listbox]:focus-visible]:outline-ring has-[[role=listbox]:focus-visible]:outline-2",
        "has-[[data-slot=listbox-list][data-disabled]]:opacity-60",
        className,
      )}
    >
      {header}
      <ScrollArea
        fadeEdges={fadeEdges}
        scrollbarGutter={scrollbarGutter}
        persistScrollbar={persistScrollbar}
        hideScrollbar={hideScrollbar}
        nativeScroll={nativeScroll}
        className="min-h-0 flex-1"
      >
        <BaseListbox.List
          data-slot="listbox-list"
          className={cn(
            "flex flex-col p-1 outline-none data-[orientation=horizontal]:flex-row",
            listClassName,
          )}
          {...props}
        />
      </ScrollArea>
    </div>
  );
}

interface ListboxItemProps extends BaseListbox.Item.Props {
  /**
   * What marks the row while it's selected, at the end of the row: a check by
   * default, or your own icon. With `false` the selected row is filled instead.
   */
  indicator?: boolean | React.ReactNode;
}

function ListboxItem({
  className,
  children,
  indicator = true,
  ...props
}: ListboxItemProps) {
  const marked = indicator !== false && indicator != null;
  return (
    <BaseListbox.Item
      data-slot="listbox-item"
      className={cn(
        POPUP_ITEM,
        "relative grid cursor-default grid-cols-[1fr_auto] items-center gap-2 select-none",
        "[&_svg:not([class*='text-'])]:text-muted-foreground",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        // The pointer and the keyboard each get their own state: hover fills
        // the row under the pointer, and the row the arrow keys reached gets a
        // ring, so it still shows among several selected rows.
        "focus-visible:outline-ring -outline-offset-2 outline-transparent outline-solid focus-visible:outline-2",
        // Selection shows one way: the indicator, like Select's check, or a
        // fill when there's none, as in a file manager's opt-in selection.
        marked
          ? "hover:bg-surface-hover"
          : "hover:not-data-selected:bg-surface-hover data-selected:bg-surface-selected data-selected:text-foreground",
        // Disabled
        "data-disabled:pointer-events-none data-disabled:opacity-60",
        className,
      )}
      {...props}
    >
      <span className="flex min-w-0 items-center gap-2">{children}</span>
      {marked && (
        <ListboxItemIndicator>
          {indicator === true ? undefined : indicator}
        </ListboxItemIndicator>
      )}
    </BaseListbox.Item>
  );
}

function ListboxItemIndicator({
  className,
  children,
  ...props
}: BaseListbox.ItemIndicator.Props) {
  return (
    <BaseListbox.ItemIndicator
      data-slot="listbox-item-indicator"
      className={cn(
        "flex",
        // Pops in from the row, and leaves without the pop. Reduced motion
        // keeps the fade and drops the scale.
        "ease-out-expo transition-[scale,opacity] duration-150",
        "data-starting-style:scale-50 data-starting-style:opacity-0",
        "data-ending-style:scale-75 data-ending-style:opacity-0 data-ending-style:duration-100",
        "motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100",
        className,
      )}
      {...props}
    >
      {children ?? (
        <HugeiconsIcon
          strokeWidth={2}
          icon={CheckIcon}
          className="text-foreground"
        />
      )}
    </BaseListbox.ItemIndicator>
  );
}

function ListboxGroup({ className, ...props }: BaseListbox.Group.Props) {
  return (
    <BaseListbox.Group
      data-slot="listbox-group"
      className={cn("flex flex-col", className)}
      {...props}
    />
  );
}

function ListboxGroupLabel({
  className,
  ...props
}: BaseListbox.GroupLabel.Props) {
  return (
    <BaseListbox.GroupLabel
      data-slot="listbox-group-label"
      className={cn(
        "text-muted-foreground px-2.5 pt-2.5 pb-1 text-xs font-semibold select-none",
        className,
      )}
      {...props}
    />
  );
}

export {
  Listbox,
  ListboxLabel,
  ListboxList,
  ListboxItem,
  ListboxItemIndicator,
  ListboxGroup,
  ListboxGroupLabel,
};

export type { ListboxListProps, ListboxItemProps };
