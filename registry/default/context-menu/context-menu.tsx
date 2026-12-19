"use client";

import * as React from "react";
import { ContextMenu as BaseContextMenu } from "@base-ui/react/context-menu";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { cn } from "@/lib/utils";
import {
  solidSurface,
  type SurfaceLevel,
} from "@/registry/default/lib/elevated";
import {
  POPUP_ITEM,
  POPUP_SEARCH_CLEAR,
  POPUP_SEARCH_FIELD,
  POPUP_SEARCH_ICON,
  POPUP_SEARCH_INPUT,
  POPUP_SEARCH_MENU_FIELD,
} from "@/registry/default/lib/popup-search";
import { ScrollArea } from "@/registry/default/scroll-area/scroll-area";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  Cancel01Icon,
  CheckIcon,
  ChevronRightIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import {
  SwitchVisual,
  type SwitchVisualProps,
} from "@/registry/default/switch/switch";

// Shared shell for checkbox and radio items. Padding matches the plain menu
// item so labels line up across every item type; the indicator lives in a
// reserved right-hand column so toggling never shifts the label.
const toggleItemClasses = [
  POPUP_ITEM,
  "group/switch data-highlighted:bg-surface-hover data-highlighted:text-accent-foreground grid cursor-default items-center outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-60 data-inset:pl-8 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
];

// The check draws itself in. `pathLength` restates the path as 1 unit
// long, so the dash values are fractions of the stroke and survive a HugeIcons
// reshape. Deriving the icon array is the only way to reach the path.
const checkIcon = CheckIcon.map(([tag, attrs]) => [
  tag,
  { ...attrs, pathLength: 1 },
]) as typeof CheckIcon;

const checkmarkClasses =
  "[&_path]:ease-out-expo [&_path]:transition-[stroke-dashoffset] [&_path]:duration-150 [&_path]:[stroke-dasharray:1] in-data-checked:[&_path]:[stroke-dashoffset:0] in-data-unchecked:[&_path]:[stroke-dashoffset:1] motion-reduce:[&_path]:transition-none" +
  // Fade the unchecked mark out to hide the round-cap dot an undrawn dash leaves.
  " transition-opacity duration-150 ease-out in-data-unchecked:opacity-0 motion-reduce:transition-none";

function ContextMenu({
  ...props
}: React.ComponentProps<typeof BaseContextMenu.Root>) {
  return <BaseContextMenu.Root data-slot="context-menu" {...props} />;
}

function ContextMenuTrigger({
  ...props
}: React.ComponentProps<typeof BaseContextMenu.Trigger>) {
  return (
    <BaseContextMenu.Trigger data-slot="context-menu-trigger" {...props} />
  );
}

function ContextMenuGroup({
  ...props
}: React.ComponentProps<typeof BaseContextMenu.Group>) {
  return <BaseContextMenu.Group data-slot="context-menu-group" {...props} />;
}

function ContextMenuPortal({
  ...props
}: React.ComponentProps<typeof BaseContextMenu.Portal>) {
  return <BaseContextMenu.Portal data-slot="context-menu-portal" {...props} />;
}

function ContextMenuPositioner({
  ...props
}: React.ComponentProps<typeof BaseContextMenu.Positioner>) {
  return (
    <BaseContextMenu.Positioner
      data-slot="context-menu-positioner"
      {...props}
    />
  );
}

// Generic like Base UI's, so `onValueChange` receives the type of `value`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches Base UI's default
function ContextMenuRadioGroup<Value = any>({
  ...props
}: BaseContextMenu.RadioGroup.Props<Value>) {
  return (
    <BaseContextMenu.RadioGroup
      data-slot="context-menu-radio-group"
      {...props}
    />
  );
}

// The level of the nearest menu popup, so a submenu defaults to its parent's.
const ContextMenuLevelContext = React.createContext<SurfaceLevel>(3);

function ContextMenuContent({
  className,
  positionerClassName,
  sideOffset = 4,
  align = "start",
  level = 3,
  shadowLevel = 3,
  children,
  ...props
}: React.ComponentProps<typeof BaseContextMenu.Popup> & {
  /** Classes for the positioner (the element Base UI moves into place), merged last. */
  positionerClassName?: string;
  align?: BaseContextMenu.Positioner.Props["align"];
  sideOffset?: BaseContextMenu.Positioner.Props["sideOffset"];
  /** Surface elevation level for the popup bg (1-8). Bump when nesting inside a Dialog or other elevated container. Defaults to 3. */
  level?: SurfaceLevel;
  /** Shadow weight (1-8). Pinned to 3 by default so the menu reads the same regardless of nesting depth. */
  shadowLevel?: SurfaceLevel;
}) {
  return (
    <ContextMenuPortal>
      <ContextMenuPositioner
        className={cn(
          "max-h-(--available-height) max-w-(--available-width)",
          positionerClassName,
        )}
        align={align}
        sideOffset={sideOffset}
      >
        <BaseContextMenu.Popup
          data-slot="context-menu-content"
          data-level={level}
          className={cn(
            // No Menu.Viewport here (ContextMenu has no trigger-swap morph to run
            // one for), so the popup is its own scroll container: capped at
            // --available-height, clipping on x for the rounded corners and
            // scrolling on y. Without the cap a tall menu runs off screen.
            "text-popover-foreground relative z-50 flex max-h-(--available-height) max-w-(--available-width) min-w-[12rem] origin-(--transform-origin) flex-col overflow-x-hidden overflow-y-auto rounded-xl p-1 outline-none",
            // Modern enter/exit — scale + fade from the transform origin, matching
            // popover/dropdown-menu (replaces the legacy animate-in/zoom/slide classes)
            "ease-out-expo transition-[scale,opacity] duration-100",
            "data-starting-style:scale-95 data-starting-style:opacity-0",
            "data-ending-style:scale-95 data-ending-style:opacity-0",
            // No data-instant guard, deliberately: 'click' is inferred from
            // `event.detail === 0`, which every right-click matches, so it would
            // kill the enter animation on every open. 'dismiss' must animate or
            // there is no exit, and 'group' / 'trigger-change' cannot fire here.
            "motion-reduce:transition-none",
            solidSurface(level, shadowLevel),
            className,
          )}
          {...props}
        >
          <ContextMenuLevelContext.Provider value={level}>
            {children}
          </ContextMenuLevelContext.Provider>
        </BaseContextMenu.Popup>
      </ContextMenuPositioner>
    </ContextMenuPortal>
  );
}

function ContextMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: React.ComponentProps<typeof BaseContextMenu.Item> & {
  inset?: boolean;
  variant?: "default" | "destructive";
}) {
  return (
    <BaseContextMenu.Item
      data-slot="context-menu-item"
      data-inset={inset || undefined}
      data-variant={variant}
      className={cn(
        POPUP_ITEM,
        "data-highlighted:text-accent-foreground data-[variant=destructive]:text-destructive data-[variant=destructive]:data-highlighted:bg-destructive/20 data-[variant=destructive]:data-highlighted:text-destructive-foreground data-[variant=destructive]:*:[svg]:text-destructive! data-highlighted:data-[variant=destructive]:*:[svg]:text-destructive-foreground! [&_svg:not([class*='text-'])]:text-muted-foreground data-highlighted:bg-surface-hover relative flex cursor-default items-center gap-2 outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-60 data-inset:pl-8 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    />
  );
}

function ContextMenuLinkItem({
  className,
  inset,
  ...props
}: React.ComponentProps<typeof BaseContextMenu.LinkItem> & {
  inset?: boolean;
}) {
  return (
    <BaseContextMenu.LinkItem
      data-slot="context-menu-link-item"
      data-inset={inset || undefined}
      className={cn(
        POPUP_ITEM,
        "data-highlighted:text-accent-foreground [&_svg:not([class*='text-'])]:text-muted-foreground data-highlighted:bg-surface-hover relative flex cursor-default items-center gap-2 no-underline outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-60 data-inset:pl-8 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    />
  );
}

function ContextMenuCheckboxItem({
  className,
  children,
  checked,
  inset,
  indicator = "check",
  switchColor = "primary",
  switchShape = "circle",
  switchSize = "xs",
  switchMotion = "default",
  ...props
}: React.ComponentProps<typeof BaseContextMenu.CheckboxItem> & {
  inset?: boolean;
  /** Which indicator sits in the right-hand column. `"switch"` is visual only — the item keeps the `menuitemcheckbox` role. */
  indicator?: "check" | "switch";
  /** Checked track colour, when `indicator="switch"`. */
  switchColor?: SwitchVisualProps["color"];
  /** Thumb silhouette, when `indicator="switch"`. */
  switchShape?: SwitchVisualProps["shape"];
  /** Thumb size, when `indicator="switch"`. Defaults to `xs`, which matches the row's text. */
  switchSize?: SwitchVisualProps["size"];
  /** How the thumb travels, when `indicator="switch"`. */
  switchMotion?: SwitchVisualProps["motion"];
}) {
  return (
    <BaseContextMenu.CheckboxItem
      data-slot="context-menu-checkbox-item"
      data-inset={inset || undefined}
      data-indicator={indicator}
      className={cn(
        toggleItemClasses,
        indicator === "switch"
          ? "grid-cols-[1fr_auto] gap-3"
          : "grid-cols-[1fr_1rem] gap-2",
        className,
      )}
      checked={checked}
      {...props}
    >
      <span className="col-start-1 flex min-w-0 items-center gap-2">
        {children}
      </span>
      {indicator === "switch" ? (
        // Visual only: the row carries the role and the click target, so a real
        // Switch here would nest a focusable control inside a menuitemcheckbox.
        // Base UI's indicator supplies the aria-hidden.
        <SwitchVisual
          color={switchColor}
          shape={switchShape}
          size={switchSize}
          motion={switchMotion}
          className="col-start-2"
          render={<BaseContextMenu.CheckboxItemIndicator keepMounted />}
        />
      ) : (
        <BaseContextMenu.CheckboxItemIndicator
          keepMounted
          className="col-start-2 flex items-center justify-center"
        >
          <HugeiconsIcon
            icon={checkIcon}
            strokeWidth={2.5}
            className={cn("size-4", checkmarkClasses)}
          />
        </BaseContextMenu.CheckboxItemIndicator>
      )}
    </BaseContextMenu.CheckboxItem>
  );
}

function ContextMenuRadioItem({
  className,
  children,
  inset,
  ...props
}: React.ComponentProps<typeof BaseContextMenu.RadioItem> & {
  inset?: boolean;
}) {
  return (
    <BaseContextMenu.RadioItem
      data-slot="context-menu-radio-item"
      data-inset={inset || undefined}
      className={cn(toggleItemClasses, "grid-cols-[1fr_1rem] gap-2", className)}
      {...props}
    >
      <span className="col-start-1 flex min-w-0 items-center gap-2">
        {children}
      </span>
      <BaseContextMenu.RadioItemIndicator
        keepMounted
        className="col-start-2 flex items-center justify-center"
      >
        <HugeiconsIcon
          icon={checkIcon}
          strokeWidth={2.5}
          className={cn("size-4", checkmarkClasses)}
        />
      </BaseContextMenu.RadioItemIndicator>
    </BaseContextMenu.RadioItem>
  );
}

function ContextMenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<"div"> & {
  inset?: boolean;
}) {
  return (
    <div
      data-slot="context-menu-label"
      data-inset={inset || undefined}
      className={cn(
        "px-2.5 py-1.5 text-xs font-medium data-inset:pl-8",
        className,
      )}
      {...props}
    />
  );
}

function ContextMenuGroupLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<typeof BaseContextMenu.GroupLabel> & {
  inset?: boolean;
}) {
  return (
    <BaseContextMenu.GroupLabel
      data-slot="context-menu-group-label"
      data-inset={inset || undefined}
      className={cn(
        "px-2.5 py-1.5 text-xs font-medium data-inset:pl-8",
        className,
      )}
      {...props}
    />
  );
}

function ContextMenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof BaseContextMenu.Separator>) {
  return (
    <BaseContextMenu.Separator
      data-slot="context-menu-separator"
      // Inset to the item label, not the popup edge: mx-2.5 clears the popup's
      // p-1 plus the item's px-2.5, so the rule starts where the text does
      // instead of running into the popup's rounded corners.
      className={cn(
        "bg-border mx-2.5 my-1 h-px",
        // Drop rules orphaned when filtering hides an emptied group.
        "[&:not(:has(~:not([hidden]):not([role=separator])))]:hidden [[hidden]+&]:hidden",
        className,
      )}
      {...props}
    />
  );
}

function ContextMenuShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="context-menu-shortcut"
      className={cn(
        "text-muted-foreground ml-auto text-xs tracking-widest",
        className,
      )}
      {...props}
    />
  );
}

function ContextMenuSub({
  ...props
}: React.ComponentProps<typeof BaseContextMenu.SubmenuRoot>) {
  return (
    <BaseContextMenu.SubmenuRoot data-slot="context-menu-sub" {...props} />
  );
}

function ContextMenuSubTrigger({
  className,
  inset,
  children,
  delay = 0,
  closeDelay = 0,
  ...props
}: React.ComponentProps<typeof BaseContextMenu.SubmenuTrigger> & {
  inset?: boolean;
}) {
  return (
    <BaseContextMenu.SubmenuTrigger
      data-slot="context-menu-sub-trigger"
      data-inset={inset || undefined}
      delay={delay}
      closeDelay={closeDelay}
      className={cn(
        POPUP_ITEM,
        "data-highlighted:text-accent-foreground data-popup-open:text-accent-foreground data-highlighted:bg-surface-hover data-popup-open:bg-surface-hover flex cursor-default items-center outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-60 data-inset:pl-8",
        className,
      )}
      {...props}
    >
      {children}
      <HugeiconsIcon
        icon={ChevronRightIcon}
        className="ml-auto size-4"
        strokeWidth={2}
      />
    </BaseContextMenu.SubmenuTrigger>
  );
}

function ContextMenuSubContent({
  className,
  positionerClassName,
  // 8px, not 0: the positioner anchors to the sub-trigger, which sits 4px
  // inside the parent popup because of its p-1. A 0 offset therefore overlaps
  // the parent's edge by 4px; 8 leaves a 4px gap, matching Menubar.
  sideOffset = 8,
  align = "start",
  level,
  shadowLevel = 3,
  children,
  ...props
}: React.ComponentProps<typeof BaseContextMenu.Popup> & {
  /** Classes for the positioner (the element Base UI moves into place), merged last. */
  positionerClassName?: string;
  align?: BaseContextMenu.Positioner.Props["align"];
  sideOffset?: BaseContextMenu.Positioner.Props["sideOffset"];
  /** Surface elevation level for the submenu bg (1-8). Defaults to the parent menu's level. */
  level?: SurfaceLevel;
  /** Shadow weight (1-8). Pinned to 3 by default so the submenu reads the same dropdown weight as its parent. */
  shadowLevel?: SurfaceLevel;
}) {
  const parentLevel = React.use(ContextMenuLevelContext);
  const resolvedLevel = level ?? parentLevel;
  return (
    <ContextMenuPortal>
      <ContextMenuPositioner
        className={cn(
          "max-h-(--available-height) max-w-(--available-width)",
          positionerClassName,
        )}
        sideOffset={sideOffset}
        align={align}
      >
        <BaseContextMenu.Popup
          data-slot="context-menu-sub-content"
          data-level={resolvedLevel}
          className={cn(
            // Its own scroll container, like ContextMenuContent above.
            "text-popover-foreground relative z-50 flex max-h-(--available-height) max-w-(--available-width) min-w-[12rem] origin-(--transform-origin) flex-col overflow-x-hidden overflow-y-auto rounded-xl p-1 outline-none",
            // Modern enter/exit — scale + fade from the transform origin, matching
            // popover/dropdown-menu (replaces the legacy animate-in/zoom/slide classes)
            "ease-out-expo transition-[scale,opacity] duration-100",
            "data-starting-style:scale-95 data-starting-style:opacity-0",
            "data-ending-style:scale-95 data-ending-style:opacity-0",
            // See ContextMenuContent for why there is no data-instant guard.
            "motion-reduce:transition-none",
            solidSurface(resolvedLevel, shadowLevel),
            className,
          )}
          {...props}
        >
          <ContextMenuLevelContext.Provider value={resolvedLevel}>
            {children}
          </ContextMenuLevelContext.Provider>
        </BaseContextMenu.Popup>
      </ContextMenuPositioner>
    </ContextMenuPortal>
  );
}

// Filtering (Base UI preview API). ContextMenu renders a Menu root inside, so
// Menu's filter parts work here: wrap `ContextMenu` or `ContextMenuSub` in the
// provider, then put a `ContextMenuInput` above a `ContextMenuList`.
function ContextMenuFilter({
  autoHighlight = true,
  ...props
}: BaseMenu.FilterProvider.Props) {
  // Highlight the top match while typing, so Enter runs it.
  return <BaseMenu.FilterProvider autoHighlight={autoHighlight} {...props} />;
}

function ContextMenuInput({
  className,
  inputClassName,
  showClear = true,
  clearLabel,
  "aria-label": ariaLabel = "Search",
  ...props
}: BaseMenu.Input.Props & {
  /** Class applied to the inner `<input>`. `className` styles the field. */
  inputClassName?: string;
  /** Show a clear button while the query has text. */
  showClear?: boolean;
  /** Accessible name of the clear button. Defaults to "Clear search". */
  clearLabel?: string;
}) {
  return (
    <div
      data-slot="context-menu-input-group"
      // Outside the list's scroll, as in Base UI's filter demo. An item's height
      // (32px); the list's own padding forms the gap below it.
      className={cn(POPUP_SEARCH_FIELD, POPUP_SEARCH_MENU_FIELD, className)}
    >
      <HugeiconsIcon
        icon={Search01Icon}
        strokeWidth={2}
        className={POPUP_SEARCH_ICON}
        aria-hidden
      />
      <BaseMenu.Input
        data-slot="context-menu-input"
        className={cn(POPUP_SEARCH_INPUT, inputClassName)}
        // The placeholder isn't a name; pass a specific label when you can.
        aria-label={ariaLabel}
        {...props}
      />
      {showClear && <ContextMenuClear aria-label={clearLabel} />}
    </div>
  );
}

function ContextMenuClear({
  className,
  children,
  "aria-label": ariaLabel = "Clear search",
  ...props
}: BaseMenu.Clear.Props) {
  return (
    <BaseMenu.Clear
      data-slot="context-menu-clear"
      aria-label={ariaLabel}
      className={cn(POPUP_SEARCH_CLEAR, className)}
      {...props}
    >
      {children ?? (
        <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-4" />
      )}
    </BaseMenu.Clear>
  );
}

function ContextMenuList({
  className,
  ...props
}: Omit<BaseMenu.List.Props, "className"> & {
  /** Styles the scroll area around the list, e.g. to change its height cap. */
  className?: string;
}) {
  return (
    // Scrolls on its own so the field stays put. Padding sits inside the scroll so
    // rows reach the popup's edges. Capped at 20rem; shrinks as a flex item to
    // fit a short screen, as Combobox's and Select's lists do.
    <ScrollArea fadeEdges="y" className={cn("max-h-80", className)}>
      <BaseMenu.List data-slot="context-menu-list" className="p-1" {...props} />
    </ScrollArea>
  );
}

function ContextMenuEmpty({ className, ...props }: BaseMenu.Empty.Props) {
  return (
    <BaseMenu.Empty
      data-slot="context-menu-empty"
      // Lines up with the item labels. The list's 8px padding still renders below,
      // so it sits 10px from the field and the bottom.
      className={cn(
        "text-muted-foreground shrink-0 px-3.5 pt-2.5 pb-0.5 text-sm",
        className,
      )}
      {...props}
    />
  );
}

const useContextMenuFilter = BaseMenu.useFilter;

export {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLinkItem,
  ContextMenuShortcut,
  ContextMenuTrigger,
  ContextMenuSeparator,
  ContextMenuGroup,
  ContextMenuLabel,
  ContextMenuGroupLabel,
  ContextMenuCheckboxItem,
  ContextMenuRadioGroup,
  ContextMenuPortal,
  ContextMenuPositioner,
  ContextMenuRadioItem,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
  ContextMenuFilter,
  ContextMenuInput,
  ContextMenuClear,
  ContextMenuList,
  ContextMenuEmpty,
  useContextMenuFilter,
};
