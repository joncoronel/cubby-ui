"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Select as BaseSelect } from "@base-ui/react/select";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Cancel01Icon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  Search01Icon,
  UnfoldMoreIcon,
} from "@hugeicons/core-free-icons";

import { cn } from "@/lib/utils";
import {
  POPUP_ITEM,
  POPUP_SEARCH_CLEAR,
  POPUP_SEARCH_FIELD,
  POPUP_SEARCH_ICON,
  POPUP_SEARCH_INPUT,
  POPUP_SEARCH_MENU_FIELD,
} from "@/registry/default/lib/popup-search";
import {
  elevatedSurface,
  type SurfaceLevel,
} from "@/registry/default/lib/elevated";
import {
  ScrollArea,
  type ScrollAreaProps,
} from "@/registry/default/scroll-area/scroll-area";

const Select = BaseSelect.Root;

// Set by SelectFilter. A filterable popup lays out its own field and list, so
// SelectContent stops wrapping its children in one.
const SelectFilterContext = React.createContext(false);

function SelectGroup({ ...props }: BaseSelect.Group.Props) {
  return <BaseSelect.Group data-slot="select-group" {...props} />;
}

function SelectBackdrop({ ...props }: BaseSelect.Backdrop.Props) {
  return <BaseSelect.Backdrop data-slot="select-backdrop" {...props} />;
}

function SelectPortal({ ...props }: BaseSelect.Portal.Props) {
  return <BaseSelect.Portal data-slot="select-portal" {...props} />;
}

function SelectValue({ className, ...props }: BaseSelect.Value.Props) {
  return (
    <BaseSelect.Value
      data-slot="select-value"
      className={className}
      {...props}
    />
  );
}

const selectTriggerVariants = cva(
  [
    // Layout — w-fit by default since selects size to their value, not full-width
    "group/select-trigger relative inline-flex w-fit items-center justify-between gap-2.5 rounded-lg border border-transparent",
    // Focus ring
    "focus-visible:outline-ring ease-out-expo outline-0 -outline-offset-1 outline-transparent transition-[outline-width,outline-color] duration-100 outline-solid focus-visible:outline-2 focus-visible:-outline-offset-1",
    // Invalid state
    "aria-invalid:outline-destructive aria-invalid:outline-2 aria-invalid:-outline-offset-1 aria-invalid:outline-solid",
    // Text + placeholder + icon
    "text-base font-normal whitespace-nowrap sm:not-pointer-coarse:text-sm",
    "data-placeholder:text-muted-foreground",
    "[&_svg:not([class*='text-'])]:text-muted-foreground",
    "*:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-2 *:data-[slot=select-value]:overflow-hidden",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
    // Disabled
    "data-disabled:pointer-events-none data-disabled:opacity-60",
    // Interaction
    "cursor-pointer select-none",
  ],
  {
    variants: {
      variant: {
        // Filled: a translucent tint on any surface; hover deepens it.
        default: "bg-input hover:bg-input-hover data-popup-open:bg-input-hover",
        // Outline: the outline Button's fill and edge.
        outline:
          "bg-(--outline) border-(--outline-border) bg-clip-padding hover:bg-(--outline-hover) data-popup-open:bg-(--outline-hover)",
        // Chromeless — mirrors the button's ghost variant for use in toolbars
        // and inline next to ghost buttons. Chevron follows the text on hover.
        ghost:
          "border-transparent bg-transparent text-muted-foreground hover:bg-surface-hover hover:text-foreground data-popup-open:bg-surface-hover data-popup-open:text-foreground group-hover/select-trigger:[&_svg:not([class*='text-'])]:text-foreground",
      },
      size: {
        default: "h-10 px-3.5 pr-2.5 py-2 sm:not-pointer-coarse:h-9",
        // Compact trigger. Note: tighter than the Button sm size (px-3), so
        // ghost triggers in toolbars pair best with icon-size ghost buttons,
        // which carry no horizontal padding.
        sm: "h-9 px-3 pr-2 py-1.5 sm:not-pointer-coarse:h-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type SelectTriggerProps = BaseSelect.Trigger.Props &
  VariantProps<typeof selectTriggerVariants> & {
    hideChevronRotation?: boolean;
  };

function SelectTrigger({
  className,
  children,
  size,
  variant,
  hideChevronRotation = false,
  ...props
}: SelectTriggerProps) {
  return (
    <BaseSelect.Trigger
      data-slot="select-trigger"
      // Unset when no variant is passed, like Button, so a Button Group still
      // treats a plain trigger as one of its quiet items.
      data-variant={variant ?? undefined}
      className={cn(selectTriggerVariants({ size, variant }), className)}
      {...props}
    >
      {children}
      <BaseSelect.Icon>
        <HugeiconsIcon strokeWidth={2} icon={UnfoldMoreIcon} />
      </BaseSelect.Icon>
    </BaseSelect.Trigger>
  );
}

interface SelectContentProps
  extends
    Omit<BaseSelect.Positioner.Props, "render">,
    Pick<
      ScrollAreaProps,
      | "fadeEdges"
      | "scrollbarGutter"
      | "persistScrollbar"
      | "hideScrollbar"
      | "nativeScroll"
    > {
  className?: string;
  size?: "default" | "sm";
  /** Surface elevation level for the popup bg (1-8). Bump when nesting inside a Dialog or other elevated container. Defaults to 3. */
  level?: SurfaceLevel;
  /** Shadow weight (1-8). Pinned to 3 by default so the dropdown reads the same regardless of nesting depth. */
  shadowLevel?: SurfaceLevel;
}

function SelectContent({
  className,
  sideOffset = 4,
  alignItemWithTrigger: alignItemWithTriggerProp = false,
  nativeScroll = false,
  fadeEdges = true,
  scrollbarGutter = false,
  persistScrollbar,
  hideScrollbar,
  size,
  level = 3,
  shadowLevel = 3,
  children,
  ...props
}: SelectContentProps) {
  const filterable = React.useContext(SelectFilterContext);
  // Base UI ignores it in a filterable select, so don't draw its arrows either.
  const alignItemWithTrigger = alignItemWithTriggerProp && !filterable;

  return (
    <SelectPortal>
      <SelectBackdrop />
      <BaseSelect.Positioner
        data-slot="select-positioner"
        sideOffset={sideOffset}
        alignItemWithTrigger={alignItemWithTrigger}
        className="z-50 select-none"
        {...props}
      >
        <BaseSelect.Popup
          data-slot="select-content"
          data-size={size}
          data-level={level}
          className={cn(
            // Combobox-style popup
            "text-popover-foreground relative flex flex-col overflow-clip rounded-xl",
            // Surface elevation — bg tracks `level`, shadow weight tracks `shadowLevel` (defaults to `level`)
            elevatedSurface(level, shadowLevel),
            // Size constraints
            "max-w-(--available-width)",
            "min-w-(--anchor-width)",
            // when data side does not equal none
            "not-data-[side=none]:max-h-(--available-height)",
            // Animation (disabled for alignItemWithTrigger via data-[side=none] to prevent Firefox jiggle)
            "ease-out-expo origin-(--transform-origin) transition-[transform,scale,opacity] duration-100 data-[side=none]:duration-50",
            "data-ending-style:scale-97 data-ending-style:opacity-0 data-starting-style:scale-97 data-starting-style:opacity-0",
            // A filterable popup has no scroll area of its own (SelectList
            // carries it), so the class styles the popup, e.g. its width.
            filterable && className,
          )}
        >
          {alignItemWithTrigger && (
            <BaseSelect.ScrollUpArrow
              data-slot="select-scroll-up-arrow"
              className="top-0 z-1 flex w-full cursor-default items-center justify-center rounded-t-xl bg-linear-to-b from-(--popup-surface,var(--popover)) from-50% to-transparent py-0.5"
            >
              <HugeiconsIcon
                className="size-4"
                strokeWidth={2}
                icon={ChevronUpIcon}
              />
            </BaseSelect.ScrollUpArrow>
          )}
          {filterable ? (
            // SelectInput, SelectEmpty and SelectList, laid out by the caller.
            children
          ) : (
            <ScrollArea
              fadeEdges={fadeEdges}
              scrollbarGutter={scrollbarGutter}
              persistScrollbar={persistScrollbar}
              hideScrollbar={hideScrollbar}
              nativeScroll={nativeScroll}
              className={cn(
                "max-h-80 in-data-[side=none]:max-h-full",
                className,
              )}
              // With alignItemWithTrigger (data-side="none") Base UI makes the
              // List the scroller via an inline `max-height: 100%`, which only
              // resolves against a definite parent height — pin the content
              // wrapper to the viewport so the List clips and scrolls itself.
              // Withheld under nativeScroll, which has no content wrapper to pin
              // and warns about the prop it cannot honour.
              contentClassName={
                nativeScroll ? undefined : "in-data-[side=none]:h-full"
              }
            >
              <BaseSelect.List
                data-slot="select-list"
                className={cn("rounded-xl")}
              >
                {children}
              </BaseSelect.List>
            </ScrollArea>
          )}
          {alignItemWithTrigger && (
            <BaseSelect.ScrollDownArrow
              data-slot="select-scroll-down-arrow"
              className="bottom-0 z-1 flex w-full cursor-default items-center justify-center rounded-b-xl bg-linear-to-t from-(--popup-surface,var(--popover)) from-50% to-transparent py-0.5"
            >
              <HugeiconsIcon
                className="size-4"
                strokeWidth={2}
                icon={ChevronDownIcon}
              />
            </BaseSelect.ScrollDownArrow>
          )}
        </BaseSelect.Popup>
      </BaseSelect.Positioner>
    </SelectPortal>
  );
}

function SelectItem({ className, children, ...props }: BaseSelect.Item.Props) {
  return (
    <BaseSelect.Item
      data-slot="select-item"
      className={cn(
        // Combobox-style item with grid layout
        POPUP_ITEM,
        "relative grid cursor-default grid-cols-[1fr_1rem] items-center gap-2 outline-none select-none in-data-[side=none]:min-w-[calc(var(--anchor-width))]",
        // Over the trigger (alignItemWithTrigger), rows take its height, text
        // size and inset plus 1px, so the popup covers the trigger's edge.
        "in-data-[side=none]:min-h-(--anchor-height) in-data-[side=none]:px-3 in-data-[side=none]:py-0 in-data-[side=none]:pointer-coarse:py-0 [[data-side=none]_[data-size=sm]_&]:px-2.5",
        "in-data-[side=none]:text-base in-data-[side=none]:sm:not-pointer-coarse:text-sm",
        // Spacing from list edges
        "mx-1 first:mt-1 last:mb-1",
        // Hover and highlight states — uses --surface-hover overlay so the
        // delta is the same regardless of the popup's surface level.
        "data-highlighted:text-accent-foreground data-highlighted:bg-surface-hover",
        // Icon and text styling
        "[&_svg:not([class*='text-'])]:text-muted-foreground",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        // Disabled state
        "data-disabled:pointer-events-none data-disabled:opacity-60",
        className,
      )}
      {...props}
    >
      <BaseSelect.ItemText className="break-all">
        {children}
      </BaseSelect.ItemText>
      <BaseSelect.ItemIndicator>
        <HugeiconsIcon strokeWidth={2} icon={CheckIcon} />
      </BaseSelect.ItemIndicator>
    </BaseSelect.Item>
  );
}

function SelectGroupLabel({
  className,
  ...props
}: BaseSelect.GroupLabel.Props) {
  return (
    <BaseSelect.GroupLabel
      data-slot="select-group-label"
      className={cn(
        "text-muted-foreground bg-(--popup-surface,var(--popover)) px-3.5 py-1.5 pt-2.5 text-xs font-semibold",
        className,
      )}
      {...props}
    />
  );
}

function SelectSeparator({ className, ...props }: BaseSelect.Separator.Props) {
  return (
    <BaseSelect.Separator
      data-slot="select-separator"
      className={cn("bg-border mx-1 my-1 h-px min-h-px", className)}
      {...props}
    />
  );
}

function SelectLabel({ className, ...props }: BaseSelect.Label.Props) {
  return (
    <BaseSelect.Label
      data-slot="select-label"
      className={cn(
        "text-foreground text-sm leading-5 font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-60 peer-disabled:cursor-not-allowed peer-disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

// Filtering (Base UI preview API). Wrap `Select` in the provider, then put a
// `SelectInput` and `SelectEmpty` above a `SelectList` inside `SelectContent`.
function SelectFilter({
  autoHighlight = true,
  ...props
}: BaseSelect.FilterProvider.Props) {
  return (
    <SelectFilterContext.Provider value>
      {/* Highlight the top match while typing, so Enter picks it. */}
      <BaseSelect.FilterProvider autoHighlight={autoHighlight} {...props} />
    </SelectFilterContext.Provider>
  );
}

function SelectInput({
  className,
  inputClassName,
  showClear = true,
  clearLabel,
  "aria-label": ariaLabel = "Search",
  ...props
}: BaseSelect.Input.Props & {
  /** Class applied to the inner `<input>`. `className` styles the field. */
  inputClassName?: string;
  /** Show a clear button while the query has text. */
  showClear?: boolean;
  /** Accessible name of the clear button. Defaults to "Clear search". */
  clearLabel?: string;
}) {
  return (
    <div
      data-slot="select-input-group"
      // Outside the list's scroll, so it stays put. The first row's top
      // margin is the gap below it.
      className={cn(POPUP_SEARCH_FIELD, POPUP_SEARCH_MENU_FIELD, className)}
    >
      <HugeiconsIcon
        icon={Search01Icon}
        strokeWidth={2}
        className={POPUP_SEARCH_ICON}
      />
      <BaseSelect.Input
        data-slot="select-input"
        // w-0: an input's default width (20 characters) would size the popup
        // past the trigger. The field fills whatever width the popup has.
        className={cn(POPUP_SEARCH_INPUT, "w-0", inputClassName)}
        // The placeholder isn't a name; pass a specific label when you can.
        aria-label={ariaLabel}
        {...props}
      />
      {showClear && <SelectClear aria-label={clearLabel} />}
    </div>
  );
}

function SelectClear({
  className,
  children,
  "aria-label": ariaLabel = "Clear search",
  ...props
}: BaseSelect.Clear.Props) {
  return (
    <BaseSelect.Clear
      data-slot="select-clear"
      aria-label={ariaLabel}
      className={cn(POPUP_SEARCH_CLEAR, className)}
      {...props}
    >
      {children ?? (
        <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-4" />
      )}
    </BaseSelect.Clear>
  );
}

function SelectEmpty({ className, ...props }: BaseSelect.Empty.Props) {
  return (
    <BaseSelect.Empty
      data-slot="select-empty"
      // Lines up with the item labels.
      className={cn(
        "text-muted-foreground shrink-0 px-3.5 py-2.5 text-sm",
        className,
      )}
      {...props}
    />
  );
}

function SelectList({
  className,
  fadeEdges = true,
  scrollbarGutter = false,
  persistScrollbar,
  hideScrollbar,
  nativeScroll = false,
  ...props
}: Omit<BaseSelect.List.Props, "className"> &
  Pick<
    ScrollAreaProps,
    | "fadeEdges"
    | "scrollbarGutter"
    | "persistScrollbar"
    | "hideScrollbar"
    | "nativeScroll"
  > & {
    /** Styles the scroll area around the list, e.g. to change its height cap. */
    className?: string;
  }) {
  return (
    // The list of a filterable select. Scrolls on its own so the field stays
    // put; capped at 20rem and shrinks to fit a short screen.
    <ScrollArea
      fadeEdges={fadeEdges}
      scrollbarGutter={scrollbarGutter}
      persistScrollbar={persistScrollbar}
      hideScrollbar={hideScrollbar}
      nativeScroll={nativeScroll}
      className={cn("max-h-80 min-h-0", className)}
    >
      <BaseSelect.List data-slot="select-list" {...props} />
    </ScrollArea>
  );
}

const useSelectFilter = BaseSelect.useFilter;

export {
  Select,
  SelectTrigger,
  selectTriggerVariants,
  SelectContent,
  SelectItem,
  SelectValue,
  SelectGroup,
  SelectGroupLabel,
  SelectSeparator,
  SelectBackdrop,
  SelectLabel,
  SelectList,
  SelectFilter,
  SelectInput,
  SelectClear,
  SelectEmpty,
  useSelectFilter,
};
