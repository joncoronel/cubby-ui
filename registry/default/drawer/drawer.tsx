"use client";

import * as React from "react";
import {
  Dialog as BaseDialog,
  type DialogRootActions,
  type DialogRootChangeEventDetails,
} from "@base-ui/react/dialog";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Button } from "@/registry/default/button/button";
import { useCloseWatcher } from "@/registry/default/hooks/use-close-watcher";
import { useControllableState } from "@/registry/default/hooks/use-controllable-state";
import {
  INNER_EDGE_FROM_ATTACH_SIDE,
  elevatedSurface,
  flushSurface,
  type SurfaceLevel,
} from "@/registry/default/lib/elevated";
import {
  ScrollArea,
  type ScrollAreaProps,
} from "@/registry/default/scroll-area/scroll-area";

import "./drawer.css";

import { DrawerIndent, useDrawerIndent } from "./drawer-indent";
import {
  useDrawerScroll,
  type DrawerExtent,
  type DrawerScrollState,
} from "./hooks/use-drawer-scroll";
import { useKeyboardInset } from "./hooks/use-keyboard-inset";
import { useSafariKeyboard, useStillFocus } from "./hooks/use-safari-keyboard";
import {
  followTrack,
  mapTrack,
  splitTrack,
  getTransitions,
  holdTransitions,
  unfollowTrack,
  type DrawerTrack,
} from "./lib/drawer-track";
import {
  findSnapPointIndex,
  getAxis,
  isInverted,
  isMobileFirefox,
  snapPointToLength,
  TYPING_SELECTOR,
  type DrawerDirection,
  type SnapPoint,
} from "./lib/drawer-utils";

import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";

type DrawerVariant = "default" | "floating";

/** Dragged off screen, or closed with Android's back button. */
type DrawerCloseReason = "swipe" | "close-watcher";

/** Base UI's dialog details, plus the drawer's own reasons. */
type DrawerChangeEventDetails = Omit<DialogRootChangeEventDetails, "reason"> & {
  reason: DialogRootChangeEventDetails["reason"] | DrawerCloseReason;
};

const createDrawerHandle = BaseDialog.createHandle;

const DEFAULT_SNAP_POINTS: SnapPoint[] = [1];

interface DrawerContextValue {
  direction: DrawerDirection;
  variant: DrawerVariant;
  modal: boolean | "trap-focus";
  dismissible: boolean;
  overscroll: boolean | number;
  sequentialSnap: boolean;
  mouseDrag: boolean;
  wheelSnap: boolean;
  repositionInputs: boolean;
  snapPoints: SnapPoint[];
  activeSnapPoint: SnapPoint;
  activeSnapPointIndex: number;
  setActiveSnapPoint: (snapPoint: SnapPoint) => void;
  close: (reason: DrawerCloseReason) => void;
}

const DrawerContext = React.createContext<DrawerContextValue | null>(null);

function useDrawerContext(): DrawerContextValue {
  const context = React.useContext(DrawerContext);
  if (!context) {
    throw new Error("Drawer components must be used within a <Drawer />");
  }
  return context;
}

interface UseDrawerReturn {
  direction: DrawerDirection;
  snapPoints: SnapPoint[];
  activeSnapPoint: SnapPoint;
  setActiveSnapPoint: (snapPoint: SnapPoint) => void;
  /** Whether the drawer rests at its last snap point. */
  isExpanded: boolean;
}

/** Reads the drawer's snap state, and moves it between snap points. */
function useDrawer(): UseDrawerReturn {
  const {
    direction,
    snapPoints,
    activeSnapPoint,
    activeSnapPointIndex,
    setActiveSnapPoint,
  } = useDrawerContext();
  return {
    direction,
    snapPoints,
    activeSnapPoint,
    setActiveSnapPoint,
    isExpanded: activeSnapPointIndex === snapPoints.length - 1,
  };
}

interface DrawerRenderProps<Payload = unknown> {
  /** Payload of the trigger that opened the drawer. */
  payload: Payload | undefined;
  activeSnapPoint: SnapPoint;
}

interface DrawerProps<Payload = unknown> extends Omit<
  BaseDialog.Root.Props<Payload>,
  "children" | "onOpenChange"
> {
  direction?: DrawerDirection;
  variant?: DrawerVariant;
  /** Fractions of the drawer (0-1) or pixels (`"200px"`), smallest first. */
  snapPoints?: SnapPoint[];
  defaultSnapPoint?: SnapPoint;
  activeSnapPoint?: SnapPoint | null;
  onActiveSnapPointChange?: (snapPoint: SnapPoint) => void;
  /** Whether swiping past the first snap point closes the drawer. */
  dismissible?: boolean;
  /**
   * Whether the drawer stretches when dragged past its last snap point. A number
   * sets how far it can be dragged, in px. It moves by about 40% of that.
   */
  overscroll?: boolean | number;
  /** Stops fast swipes at the next snap point. */
  sequentialSnap?: boolean;
  /** Whether a mouse can drag the drawer. Touch always can. */
  mouseDrag?: boolean;
  /**
   * Whether a mouse wheel or trackpad moves the drawer once the content can't
   * scroll any further.
   */
  wheelSnap?: boolean;
  /** Lifts a bottom drawer above the software keyboard. */
  repositionInputs?: boolean;
  onOpenChange?: (
    open: boolean,
    eventDetails: DrawerChangeEventDetails,
  ) => void;
  children?:
    | React.ReactNode
    | ((props: DrawerRenderProps<Payload>) => React.ReactNode);
}

function Drawer<Payload = unknown>({
  direction = "bottom",
  variant = "default",
  snapPoints = DEFAULT_SNAP_POINTS,
  defaultSnapPoint,
  activeSnapPoint: activeSnapPointProp,
  onActiveSnapPointChange,
  dismissible = true,
  overscroll = true,
  sequentialSnap = false,
  mouseDrag = true,
  wheelSnap = true,
  repositionInputs = false,
  modal = true,
  actionsRef: actionsRefProp,
  onOpenChange,
  onOpenChangeComplete,
  children,
  ...props
}: DrawerProps<Payload>) {
  // The uncontrolled value lives out here so that closing can reset it without
  // reporting a change.
  const initialSnapPoint = defaultSnapPoint ?? snapPoints[0];
  const [ownSnapPoint, setOwnSnapPoint] =
    React.useState<SnapPoint>(initialSnapPoint);
  const [snapPoint, setActiveSnapPoint] =
    useControllableState<SnapPoint | null>({
      value:
        activeSnapPointProp === undefined ? ownSnapPoint : activeSnapPointProp,
      defaultValue: null,
      onValueChange: (value) => {
        if (value === null) return;
        setOwnSnapPoint(value);
        onActiveSnapPointChange?.(value);
      },
    });
  const activeSnapPointIndex = findSnapPointIndex(snapPoints, snapPoint);
  const activeSnapPoint = snapPoints[activeSnapPointIndex];

  const ownActionsRef = React.useRef<DialogRootActions | null>(null);
  const actionsRef = actionsRefProp ?? ownActionsRef;
  const closeReasonRef = React.useRef<DrawerCloseReason | null>(null);

  const close = React.useCallback(
    (reason: DrawerCloseReason) => {
      closeReasonRef.current = reason;
      actionsRef.current?.close();
      closeReasonRef.current = null;
    },
    [actionsRef],
  );

  const handleOpenChange = (
    open: boolean,
    eventDetails: DialogRootChangeEventDetails,
  ): void => {
    const details = eventDetails as DrawerChangeEventDetails;
    // `close` goes through `actionsRef`, which only knows "imperative-action".
    if (closeReasonRef.current) details.reason = closeReasonRef.current;
    onOpenChange?.(open, details);
  };

  const handleOpenChangeComplete = (open: boolean): void => {
    if (!open) setOwnSnapPoint(initialSnapPoint);
    onOpenChangeComplete?.(open);
  };

  const contextValue = React.useMemo<DrawerContextValue>(
    () => ({
      direction,
      variant,
      modal,
      dismissible,
      overscroll,
      sequentialSnap,
      mouseDrag,
      wheelSnap,
      repositionInputs,
      snapPoints,
      activeSnapPoint,
      activeSnapPointIndex,
      setActiveSnapPoint,
      close,
    }),
    [
      direction,
      variant,
      modal,
      dismissible,
      overscroll,
      sequentialSnap,
      mouseDrag,
      wheelSnap,
      repositionInputs,
      snapPoints,
      activeSnapPoint,
      activeSnapPointIndex,
      setActiveSnapPoint,
      close,
    ],
  );

  return (
    <DrawerContext.Provider value={contextValue}>
      <BaseDialog.Root<Payload>
        modal={modal}
        disablePointerDismissal={modal !== true}
        {...props}
        actionsRef={actionsRef}
        onOpenChange={handleOpenChange}
        onOpenChangeComplete={handleOpenChangeComplete}
      >
        {typeof children === "function"
          ? ({ payload }) => children({ payload, activeSnapPoint })
          : children}
      </BaseDialog.Root>
    </DrawerContext.Provider>
  );
}

function DrawerTrigger({
  ...props
}: React.ComponentProps<typeof BaseDialog.Trigger>) {
  return <BaseDialog.Trigger data-slot="drawer-trigger" {...props} />;
}

function DrawerClose(props: BaseDialog.Close.Props) {
  return <BaseDialog.Close data-slot="drawer-close" {...props} />;
}

function DrawerPortal(props: BaseDialog.Portal.Props) {
  return <BaseDialog.Portal data-slot="drawer-portal" {...props} />;
}

interface DrawerStackPlace {
  /** Visible px of the frontmost drawer. */
  front: number;
  /** How many drawers are in front of this one. */
  depth: number;
  /** How far this one has been swiped away, 0-1. */
  leaving: number;
}

/** What a drawer tells the one behind it. */
interface DrawerStackState extends DrawerStackPlace {
  /** Where a moving drawer in the stack can go, or null while all rest. */
  track: DrawerTrack<DrawerStackPlace> | null;
}

/** The place of a drawer with nothing in front of it. */
function getFrontPlace(own: DrawerExtent): DrawerStackPlace {
  return { front: own.size, depth: 0, leaving: Math.min(1, own.progress) };
}

/** The place of a drawer with `child` in front of it. */
function getPlaceBehind(
  own: DrawerExtent,
  child: DrawerStackPlace,
): DrawerStackPlace {
  const { front, leaving } = child;
  const distance = own.size - front;
  return {
    // As the nested drawer leaves, the front edge travels back to this one. If this
    // one is taller, that is up, against the finger, and can be a long way. So it
    // starts out slowly, and a small swipe barely moves it.
    front: front + distance * (distance > 0 ? leaving ** 2 : leaving),
    depth: child.depth + 1 - leaving,
    leaving: 0,
  };
}

interface DrawerStackContextValue {
  direction: DrawerDirection;
  update: (child: DrawerStackState | null) => void;
}

/**
 * Px that the front drawer is swiped away before the one behind shows itself. By
 * then, a floating one has closed its gap to the screen edge.
 */
const REVEAL_DISTANCE = 16;
/** Steps that make up the slow start of `getPlaceBehind`. */
const TRACK_STEPS = 4;

/** On a drawer that is open, but still where it slides in from. */
const ENTERING = "data-starting-style";
/** On a drawer that slides out. */
const EXITING = "data-ending-style";

const DrawerStackContext = React.createContext<DrawerStackContextValue | null>(
  null,
);

/**
 * Lines a drawer up behind the ones nested in it. Runs on every scroll frame of
 * a nested drawer, so it writes to the popup directly instead of rendering. What
 * shows meanwhile are the animations from `followTrack`.
 */
function useDrawerStack(
  popupRef: React.RefObject<HTMLDivElement | null>,
  shadeRef: React.RefObject<HTMLDivElement | null>,
  open: boolean,
  direction: DrawerDirection,
): {
  stackValue: DrawerStackContextValue;
  reportOwnState: (state: DrawerScrollState) => void;
  publishStack: () => void;
} {
  const context = React.useContext(DrawerStackContext);
  // Drawers from different edges have no edge in common to line up.
  const parent = context?.direction === direction ? context : null;
  const ownRef = React.useRef<DrawerScrollState | null>(null);
  const childRef = React.useRef<DrawerStackState | null>(null);
  const isOpenRef = React.useRef(open);
  const followRef = React.useRef<{
    /** The track that the rest here was made for, and this drawer's size then. */
    from: DrawerTrack<unknown> | null;
    size: number;
    /** The same track, for the drawer behind. */
    track: DrawerStackState["track"];
    animations: Animation[];
  }>({ from: null, size: 0, track: null, animations: [] });

  const publish = React.useCallback(() => {
    const own = ownRef.current;
    const child = childRef.current;
    const popup = popupRef.current;
    const shade = shadeRef.current;
    if (!own || !popup || !shade) return;

    const place = child ? getPlaceBehind(own, child) : getFrontPlace(own);
    const isOpen = isOpenRef.current;
    // An animation left on a closing popup would hold back its exit.
    const from = isOpen ? (child ? child.track : own.track) : null;
    const follow = followRef.current;
    const isNewTrack =
      follow.from !== from || (child !== null && follow.size !== own.size);
    if (isNewTrack) unfollowTrack(follow.animations);
    const before = from ? null : getTransitions([popup, shade]);

    popup.toggleAttribute("data-stacked", child !== null);
    popup.toggleAttribute("data-nested-dragging", child?.track != null);
    popup.toggleAttribute(
      "data-revealed",
      child !== null && child.leaving * child.front >= REVEAL_DISTANCE,
    );

    const arrange = ({ front, depth }: DrawerStackPlace): void => {
      popup.style.setProperty("--drawer-ahead", `${front - own.size}px`);
      popup.style.setProperty("--drawer-depth", `${depth}`);
      // Here too, since WebKit misses changes to a value that this inherits.
      shade.style.setProperty("--drawer-depth", `${depth}`);
    };

    if (isNewTrack) {
      let track: DrawerStackState["track"] = null;
      let animations: Animation[] = [];
      if (isOpen && child?.track) {
        const isUneven =
          own.size > child.front &&
          child.track.stops.some(({ leaving }) => leaving > 0);
        track = mapTrack(
          isUneven ? splitTrack(child.track, TRACK_STEPS) : child.track,
          (stop) => getPlaceBehind(own, stop),
        );
        animations = followTrack(
          track,
          [
            [popup, ["translate", "scale"]],
            [shade, ["opacity"]],
          ],
          arrange,
        );
      } else if (isOpen && own.track) {
        track = mapTrack(own.track, getFrontPlace);
      }
      followRef.current = { from, size: own.size, track, animations };
    }

    if (child) {
      arrange(place);
    } else {
      popup.style.removeProperty("--drawer-ahead");
      popup.style.removeProperty("--drawer-depth");
      shade.style.removeProperty("--drawer-depth");
    }
    if (before) holdTransitions([popup, shade], before);
    if (isOpen && !popup.hasAttribute(ENTERING)) {
      parent?.update({ ...place, track: followRef.current.track });
    }
  }, [parent, popupRef, shadeRef]);

  const reportOwnState = React.useCallback(
    (state: DrawerScrollState) => {
      ownRef.current = state;
      publish();
    },
    [publish],
  );

  const stackValue = React.useMemo<DrawerStackContextValue>(
    () => ({
      direction,
      update: (child) => {
        childRef.current = child;
        publish();
      },
    }),
    [direction, publish],
  );

  React.useLayoutEffect(() => {
    isOpenRef.current = open;
    if (!open) return;
    publish();
    return () => {
      isOpenRef.current = false;
      publish();
      parent?.update(null);
    };
  }, [open, parent, publish]);

  return { stackValue, reportOwnState, publishStack: publish };
}

/**
 * Calls back when a drawer starts to slide in or out. It slides in a little after
 * it's open, and whatever makes way for it has to wait for that. If the page is busy
 * in between, it would be there long before the drawer, with a gap where that goes.
 */
function useSlideStart(
  popupRef: React.RefObject<HTMLDivElement | null>,
  onSlideStart: (isEntering: boolean) => void,
): void {
  React.useLayoutEffect(() => {
    const popup = popupRef.current;
    if (!popup) return;
    const observer = new MutationObserver(() => {
      if (popup.hasAttribute(EXITING)) onSlideStart(false);
      else if (!popup.hasAttribute(ENTERING)) onSlideStart(true);
    });
    observer.observe(popup, { attributeFilter: [ENTERING, EXITING] });
    return () => observer.disconnect();
  }, [popupRef, onSlideStart]);
}

/**
 * Counts on <html> how many drawers need some of the rules at the end of `drawer.css`.
 * An `html:has()` would re-check <html> on every DOM change. Returns how to undo it.
 */
function countOnPage(name: "sideDrawers" | "touchLocks"): () => void {
  const { dataset } = document.documentElement;
  dataset[name] = String(Number(dataset[name] ?? 0) + 1);
  return () => {
    const count = Number(dataset[name] ?? 1) - 1;
    if (count > 0) dataset[name] = String(count);
    else delete dataset[name];
  };
}

const UNLOCK_DELAY = 100;

/**
 * Keeps Firefox on Android from bringing its URL bar back when a drawer opens (see
 * `drawer.css`). Once a text field gets focus, the page is locked as usual: Firefox
 * would scroll it to the field, and the bar comes back along with the keyboard anyway.
 */
function useTouchLock(enabled: boolean): void {
  React.useLayoutEffect(() => {
    if (!enabled || !isMobileFirefox()) return;
    let release: (() => void) | null = countOnPage("touchLocks");
    const handleFocusIn = (event: FocusEvent): void => {
      const { target } = event;
      if (!(target instanceof Element) || !target.matches(TYPING_SELECTOR)) {
        return;
      }
      release?.();
      release = null;
    };
    document.addEventListener("focusin", handleFocusIn);
    return () => {
      document.removeEventListener("focusin", handleFocusIn);
      // Base UI only unlocks the page in a timeout of its own. The bar would come
      // back in between, and the drawer stutter on its way out.
      if (release) setTimeout(release, UNLOCK_DELAY);
    };
  }, [enabled]);
}

const drawerContentVariants = cva(
  [
    "text-popover-foreground pointer-events-auto relative flex flex-col outline-hidden",
    "transition-[translate,scale] duration-400 ease-[cubic-bezier(.32,.72,0,1)] motion-reduce:transition-none",
    // `drawer.css` sets both for entering, exiting and sitting behind a nested drawer.
    "data-nested-dragging:transition-none",
  ],
  {
    variants: {
      variant: {
        default: "",
        floating:
          "m-4 overflow-clip rounded-2xl transition-[translate,scale,clip-path]",
      },
      direction: {
        bottom: "mx-auto w-full max-w-2xl origin-bottom",
        top: "mx-auto w-full max-w-2xl origin-top",
        right: "w-screen max-w-screen origin-right sm:max-w-md",
        left: "w-screen max-w-screen origin-left sm:max-w-md",
      },
    },
    compoundVariants: [
      {
        variant: "default",
        direction: "bottom",
        class:
          "max-h-[calc(var(--drawer-room)-5dvh)] rounded-t-2xl pb-(--safe-bottom)",
      },
      {
        variant: "default",
        direction: "top",
        class: "max-h-[95dvh] rounded-b-2xl",
      },
      { variant: "default", direction: ["left", "right"], class: "h-full" },
      {
        variant: "floating",
        direction: "bottom",
        class: "max-h-[calc(var(--drawer-room)-2rem)] w-[calc(100%-2rem)]",
      },
      {
        variant: "floating",
        direction: "top",
        class: "max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)]",
      },
      {
        variant: "floating",
        direction: ["left", "right"],
        class:
          "h-[calc(100%-2rem)] w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)]",
      },
    ],
    defaultVariants: {
      variant: "default",
      direction: "bottom",
    },
  },
);

// iOS 26 Safari: Fixed elements for nav bar color detection (must be within 3px of edge, ≥80% wide, ≥3px tall)
const SafariNavColorDetectors = (
  <>
    <div
      aria-hidden="true"
      className="bg-popover pointer-events-none fixed inset-x-0 bottom-0 hidden h-10 bg-clip-text [@supports(-webkit-touch-callout:none)]:block"
    />
    <div
      aria-hidden="true"
      className="bg-popover pointer-events-none fixed inset-x-0 top-0 hidden h-10 bg-clip-text [@supports(-webkit-touch-callout:none)]:block"
    />
  </>
);

interface DrawerContentProps extends BaseDialog.Popup.Props {
  footerVariant?: "default" | "inset";
  /** Adds a close button in the top corner. The header makes room for it. */
  showCloseButton?: boolean;
  /** Surface elevation level for the drawer bg (1-8). Defaults to 5, the dialog/sheet/drawer tier. */
  level?: SurfaceLevel;
  /** Shadow weight (1-8). Pinned to 5 by default. */
  shadowLevel?: SurfaceLevel;
}

function DrawerContent(props: DrawerContentProps) {
  const viewportRef = React.useRef<HTMLDivElement>(null);
  return (
    <DrawerPortal>
      <BaseDialog.Viewport
        ref={viewportRef}
        render={(viewportProps, { open, nestedDialogOpen }) => (
          <DrawerSurface
            viewportRef={viewportRef}
            viewportProps={viewportProps}
            open={open}
            isInFront={open && !nestedDialogOpen}
            contentProps={props}
          />
        )}
      />
    </DrawerPortal>
  );
}

function DrawerSurface({
  viewportRef,
  viewportProps: { style: viewportStyle, ...viewportProps },
  open,
  isInFront,
  contentProps: {
    className,
    children,
    footerVariant = "default",
    showCloseButton = false,
    level = 5,
    shadowLevel = 5,
    initialFocus,
    ...contentProps
  },
}: {
  viewportRef: React.RefObject<HTMLDivElement | null>;
  /** What Base UI passes its viewport element, `viewportRef` included. */
  viewportProps: React.ComponentPropsWithRef<"div">;
  open: boolean;
  /** Open, with no other drawer or dialog opened from it. */
  isInFront: boolean;
  contentProps: DrawerContentProps;
}) {
  const {
    direction,
    variant,
    modal,
    dismissible,
    overscroll,
    sequentialSnap,
    mouseDrag,
    wheelSnap,
    repositionInputs,
    snapPoints,
    activeSnapPoint,
    activeSnapPointIndex,
    setActiveSnapPoint,
    close,
  } = useDrawerContext();
  useCloseWatcher(isInFront, () => close("close-watcher"));

  // Known before anything is measured. The measured offset would arrive after
  // the first style pass, and the popup would animate to it instead of from it.
  const enterOffset = snapPointToLength(activeSnapPoint);

  const isVertical = getAxis(direction) === "y";
  const isFlush = variant === "default";
  const popupRef = React.useRef<HTMLDivElement>(null);
  const shadeRef = React.useRef<HTMLDivElement>(null);

  const makesRoom = repositionInputs && direction === "bottom";
  const keyboard = useKeyboardInset(makesRoom, open);
  useStillFocus(popupRef, makesRoom && open);
  const backingRef = useSafariKeyboard({
    popupRef,
    enabled: open && direction === "bottom",
    isPageLocked: modal === true,
  });
  const { isIndented, reportIndent } = useDrawerIndent(
    open,
    modal === true,
    direction,
  );
  const { stackValue, reportOwnState, publishStack } = useDrawerStack(
    popupRef,
    shadeRef,
    open,
    direction,
  );
  const scrollStateRef = React.useRef<DrawerScrollState | null>(null);

  const { scopeRef, slotRef, frameRef } = useDrawerScroll({
    viewportRef,
    open,
    direction,
    snapKey: snapPoints.join(),
    activeIndex: activeSnapPointIndex,
    dismissible,
    sequentialSnap,
    mouseDrag,
    wheelSnap,
    isKeyboardOpen: keyboard.height > 0,
    onActiveIndexChange: (index) => setActiveSnapPoint(snapPoints[index]),
    onDismiss: () => close("swipe"),
    onScrollStateChange: (state) => {
      scrollStateRef.current = state;
      reportOwnState(state);
      if (!popupRef.current?.hasAttribute(ENTERING)) reportIndent(state);
    },
  });

  const handleSlideStart = React.useCallback(
    (isEntering: boolean) => {
      const overlay = scopeRef.current?.querySelector(
        ":scope > [data-slot=drawer-overlay]",
      );
      holdTransitions([popupRef.current, overlay].filter((el) => el != null));
      if (!isEntering) return;
      publishStack();
      if (scrollStateRef.current) reportIndent(scrollStateRef.current);
    },
    [scopeRef, publishStack, reportIndent],
  );
  useSlideStart(popupRef, handleSlideStart);

  React.useLayoutEffect(() => {
    if (!isVertical) return countOnPage("sideDrawers");
  }, [isVertical]);
  useTouchLock(open && modal === true);

  // The viewport is always left-to-right, so the popup restores the page's own
  // direction.
  const [pageDirection] = React.useState(() =>
    typeof document === "undefined"
      ? undefined
      : getComputedStyle(document.documentElement).direction,
  );

  React.useEffect(() => {
    if (keyboard.height === 0) return;
    const focused = document.activeElement;
    if (focused && popupRef.current?.contains(focused)) {
      focused.scrollIntoView({ block: "nearest" });
    }
  }, [keyboard.height]);

  return (
    <DrawerStackContext.Provider value={stackValue}>
      <div
        ref={scopeRef}
        data-slot="drawer-scope"
        data-direction={direction}
        data-dismissible={dismissible || undefined}
        data-overscroll={Boolean(overscroll) || undefined}
        style={
          {
            // In px, so that it holds while the page resizes under a closing drawer.
            "--drawer-room":
              keyboard.height > 0 ? `${keyboard.room}px` : "100dvh",
            "--drawer-lift": `${keyboard.inset}px`,
            "--drawer-overscroll-size":
              typeof overscroll === "number" ? `${overscroll}px` : undefined,
            "--drawer-enter": isFlush
              ? enterOffset
              : `calc(${enterOffset} + 1rem)`,
          } as React.CSSProperties
        }
        className={cn(
          // Extra room past the screen edge that keeps iOS from collapsing its URL bar.
          modal === true ? "[--drawer-buffer:60px]" : "[--drawer-buffer:0px]",
          // Only read the inset on iOS: on Android Chrome, env(safe-area-inset-bottom)
          // on a fixed element brings back its gesture-bar chin.
          "[--safe-bottom:0px] supports-[-webkit-touch-callout:none]:[--safe-bottom:env(safe-area-inset-bottom,0px)]",
        )}
      >
        {modal === true && (
          <BaseDialog.Backdrop
            data-slot="drawer-overlay"
            className={cn(
              // Only iOS shows the page behind its bars. Reaching behind Android's
              // address bar blurs its black into the backdrop.
              "fixed inset-0 min-h-dvh supports-[-webkit-touch-callout:none]:absolute",
              "touch-none",
              // A blur would hide the edges of a page that sinks back.
              !isIndented && "backdrop-blur-sm",
              "before:absolute before:inset-0 before:bg-black/32",
              "transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0",
            )}
          />
        )}

        {open && isFlush && direction === "bottom" && (
          <div
            ref={backingRef}
            aria-hidden
            hidden
            data-slot="drawer-keyboard-backing"
            className="pointer-events-none absolute inset-x-0 top-0"
          />
        )}

        <div
          {...viewportProps}
          data-slot="drawer-viewport"
          data-keyboard-visible={keyboard.height > 0 || undefined}
          className={cn(
            // No z-index: like Dialog and Sheet, whichever opens last is on top.
            "group/drawer fixed inset-x-0 outline-hidden",
            modal !== true && "pointer-events-none",
            // Only the swipe axis pans. Dragging across it would pull the
            // browser's toolbar in and resize the page.
            "touch-pinch-zoom",
            isVertical
              ? "touch-pan-y overflow-x-hidden overflow-y-auto"
              : "top-0 touch-pan-x overflow-x-auto overflow-y-hidden",
            direction === "bottom" &&
              (modal === true
                ? "top-[calc(-1*var(--drawer-buffer))] bottom-0"
                : "bottom-0 h-lvh"),
            direction === "top" &&
              "top-0 bottom-[calc(-1*var(--drawer-buffer))]",
            !isVertical && (modal === true ? "h-dvh" : "h-lvh"),
          )}
          style={viewportStyle}
        >
          <div data-slot="drawer-track">
            <div data-slot="drawer-exit" />
            <div ref={slotRef} data-slot="drawer-slot">
              {snapPoints.map((snapPoint) => (
                <div
                  key={snapPoint}
                  data-slot="drawer-snap"
                  className={cn(sequentialSnap && "snap-always")}
                  style={
                    {
                      "--snap": snapPointToLength(snapPoint),
                    } as React.CSSProperties
                  }
                />
              ))}

              <div data-slot="drawer-panel">
                <div ref={frameRef} data-slot="drawer-frame">
                  <BaseDialog.Popup
                    ref={popupRef}
                    data-slot="drawer-content"
                    data-variant={variant}
                    data-footer-variant={footerVariant}
                    data-close-button={showCloseButton || undefined}
                    data-level={level}
                    dir={pageDirection}
                    initialFocus={initialFocus ?? popupRef}
                    className={cn(
                      drawerContentVariants({ variant, direction }),
                      // Floating: full 4-edge rim. Flush (`default`): single-edge rim on the
                      // inner-facing side only. Other edges would show a 1px line at the viewport boundary.
                      isFlush
                        ? flushSurface(
                            level,
                            INNER_EDGE_FROM_ATTACH_SIDE[direction],
                          )
                        : elevatedSurface(level, shadowLevel),
                      // Safari iOS touch fix (WebKit bug #183870): the popup needs a sliver of
                      // cross-axis scroll so iOS engages its touch handler. The overflow itself
                      // is supplied by the shim <span> below, keeping the rim's ::after to itself.
                      modal !== true && [
                        "supports-[-webkit-touch-callout:none]:[scrollbar-width:none]",
                        isVertical
                          ? "supports-[-webkit-touch-callout:none]:overflow-x-scroll supports-[-webkit-touch-callout:none]:overscroll-x-none"
                          : "supports-[-webkit-touch-callout:none]:overflow-y-scroll supports-[-webkit-touch-callout:none]:overscroll-y-none",
                      ],
                      className,
                    )}
                    {...contentProps}
                  >
                    {modal !== true && (
                      <span
                        aria-hidden
                        className={cn(
                          "pointer-events-none absolute inset-0 hidden supports-[-webkit-touch-callout:none]:block",
                          isVertical
                            ? "w-[calc(100%+0.5px)]"
                            : "h-[calc(100%+1px)]",
                        )}
                      />
                    )}
                    {isFlush && <div data-slot="drawer-bleed" aria-hidden />}
                    {/* Dims the drawer behind a nested one, or a dialog. */}
                    <div
                      ref={shadeRef}
                      data-slot="drawer-shade"
                      aria-hidden
                      className="pointer-events-none absolute inset-0 z-50 rounded-[inherit] bg-black/15 opacity-0 transition-[opacity,background-color] duration-300"
                    />
                    {children}
                    {showCloseButton ? (
                      <DrawerClose
                        aria-label="Close"
                        className={cn(
                          // In line with the title, and its icon with the
                          // content's edge.
                          "absolute end-4 top-4",
                          "in-data-[direction=bottom]:in-[[data-slot=drawer-content]:has([data-slot=drawer-handle])]:top-6",
                        )}
                        render={<Button size="icon_sm" variant="ghost" />}
                      >
                        <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
                      </DrawerClose>
                    ) : (
                      // Screen readers on a phone have no Escape key, and can't
                      // swipe the drawer away.
                      dismissible && (
                        <DrawerClose
                          aria-label="Close"
                          tabIndex={-1}
                          className="sr-only top-0"
                        />
                      )
                    )}
                  </BaseDialog.Popup>
                </div>
              </div>
            </div>
            <div data-slot="drawer-overscroll" />
          </div>
        </div>
        {SafariNavColorDetectors}
      </div>
    </DrawerStackContext.Provider>
  );
}

/**
 * Grab bar. With several snap points it's also a button, so that resizing takes
 * no dragging: a press moves to the next one, and from the last to the first.
 * Arrow keys move between them.
 */
function DrawerHandle({
  className,
  render,
  ...props
}: useRender.ComponentProps<"button">) {
  const {
    direction,
    mouseDrag,
    snapPoints,
    activeSnapPointIndex: index,
    setActiveSnapPoint,
  } = useDrawerContext();
  const isResizable = snapPoints.length > 1;
  const isExpanded = index === snapPoints.length - 1;
  const isVertical = getAxis(direction) === "y";

  const defaultProps = {
    "data-slot": "drawer-handle" as const,
    className: cn(
      "bg-muted-foreground/30 shrink-0 appearance-none rounded-full border-0 p-0 transition-colors",
      // Safari starts selecting text when a finger rests on it before dragging.
      "select-none [-webkit-touch-callout:none]",
      (isResizable || mouseDrag) && "hover:bg-muted-foreground/50",
      isResizable && "cursor-pointer",
      mouseDrag && "cursor-grab active:cursor-grabbing",
      "focus-visible:outline-ring outline-0 outline-offset-2 outline-transparent outline-solid focus-visible:outline-2",
      // The bar is thin, so extend what can be pressed and dragged.
      "after:absolute",
      isVertical
        ? "relative mx-auto my-3 h-1 w-12 after:-inset-x-6 after:-top-3 after:-bottom-5"
        : // Above the body, which would cover it.
          "absolute inset-y-0 z-1 my-auto h-12 w-1 after:-inset-x-2.5 after:-inset-y-6",
      direction === "right" && "left-2.5",
      direction === "left" && "right-2.5",
      className,
    ),
  };

  const buttonProps: React.ComponentProps<"button"> = {
    type: "button",
    "aria-label": isExpanded ? "Collapse drawer" : "Expand drawer",
    onClick: (event) => {
      if (event.defaultPrevented) return;
      setActiveSnapPoint(snapPoints[isExpanded ? 0 : index + 1]);
    },
    onKeyDown: (event) => {
      const [shrink, grow] = isVertical
        ? ["ArrowDown", "ArrowUp"]
        : ["ArrowRight", "ArrowLeft"];
      if (event.defaultPrevented) return;
      if (event.key !== shrink && event.key !== grow) return;

      event.preventDefault();
      const isGrowing = (event.key === grow) !== isInverted(direction);
      const next = snapPoints[index + (isGrowing ? 1 : -1)];
      if (next !== undefined) setActiveSnapPoint(next);
    },
  };

  return useRender({
    defaultTagName: isResizable ? "button" : "div",
    render,
    props: mergeProps<"button">(
      defaultProps,
      isResizable ? buttonProps : { "aria-hidden": true },
      props,
    ),
  });
}

// Padding rules use ancestor `:has()` on `[data-slot=drawer-content]` instead of
// adjacent-sibling selectors so consumers can wrap slots in forms, Suspense, etc.
// without breaking padding, and so a DrawerHandle between slots doesn't silently
// drop the header's padding (sibling selectors would miss it).
function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn(
        "flex flex-col gap-2 px-6 pt-6 pb-3",
        "in-data-close-button:pe-14",
        "in-data-[direction=bottom]:in-[[data-slot=drawer-content]:has([data-slot=drawer-handle])]:pt-1",
        // Header alone (with or without footer, no body): expand bottom padding.
        "in-[[data-slot=drawer-content]:not(:has([data-slot=drawer-body])):has([data-slot=drawer-footer])]:pb-6",
        "in-[[data-slot=drawer-content]:not(:has([data-slot=drawer-body])):not(:has([data-slot=drawer-footer]))]:pb-6",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Lets a sticky footer leave with the drawer below its lowest snap point, instead
 * of staying on screen while the header slides down behind it. `drawer.css` keeps
 * it from sticking any higher than there, which takes its size.
 */
function useStickyFooter(): React.RefObject<HTMLDivElement | null> {
  const spacerRef = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const spacer = spacerRef.current;
    const footer = spacer?.nextElementSibling;
    const parent = footer?.parentElement;
    const popup = footer?.closest("[data-slot=drawer-content]");
    if (!spacer || !(footer instanceof HTMLElement) || !parent || !popup)
      return;

    const measure = (): void => {
      const { position, bottom } = getComputedStyle(footer);
      const isSticky = position === "sticky";
      spacer.toggleAttribute("data-sticky", isSticky);
      if (!isSticky) return;
      // It sticks within its parent, which can be a form below the header.
      const above =
        parent.getBoundingClientRect().top - popup.getBoundingClientRect().top;
      // 1 for rounding, or a sliver of it could end up below the screen edge.
      const size = above + footer.offsetHeight + (parseFloat(bottom) || 0) + 1;
      spacer.style.setProperty("--drawer-footer-size", `${size}px`);
      footer.style.setProperty("--drawer-footer-size", `${size}px`);
    };

    measure();
    const observer = new ResizeObserver(measure);
    [footer, parent, popup].forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return spacerRef;
}

function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  const spacerRef = useStickyFooter();

  return (
    <>
      <div ref={spacerRef} data-slot="drawer-footer-spacer" aria-hidden />
      <div
        data-slot="drawer-footer"
        className={cn(
          // z-1 above DrawerBody(z-0); translateZ(0) is Safari-only GPU promotion to fix
          // sticky/transform compositing flash during enter animation.
          "z-1 mt-auto flex flex-col-reverse gap-2 bg-(--popup-surface,var(--popover)) px-6 pt-4 pb-6 sm:flex-row sm:justify-end",
          "[@supports(-webkit-touch-callout:none)]:transform-[translateZ(0)]",
          "in-[[data-slot=drawer-content]:not(:has([data-slot=drawer-header])):not(:has([data-slot=drawer-body]))]:pt-6",
          "not-in-data-[footer-variant=inset]:in-[[data-slot=drawer-content]:has([data-slot=drawer-body])]:pt-3",
          "in-data-[footer-variant=inset]:bg-muted in-data-[footer-variant=inset]:border-t in-data-[footer-variant=inset]:border-transparent in-data-[footer-variant=inset]:pt-4 in-data-[footer-variant=inset]:pb-4",
          className,
        )}
        {...props}
      />
    </>
  );
}

function DrawerTitle({ className, ...props }: BaseDialog.Title.Props) {
  return (
    <BaseDialog.Title
      data-slot="drawer-title"
      className={cn(
        "text-foreground text-lg leading-none font-semibold tracking-tight text-balance",
        className,
      )}
      {...props}
    />
  );
}

function DrawerDescription({
  className,
  ...props
}: BaseDialog.Description.Props) {
  return (
    <BaseDialog.Description
      data-slot="drawer-description"
      className={cn("text-muted-foreground text-sm text-pretty", className)}
      {...props}
    />
  );
}

/**
 * Keeps a swipe to the content once that is scrolled to its end, so the browser
 * stretches it. Content at its top, or too short to scroll, still moves the
 * drawer, which a fixed `overscroll-behavior` would prevent.
 */
function containAtEnd({ target }: React.UIEvent<HTMLElement>): void {
  if (!(target instanceof HTMLElement)) return;
  if (!target.querySelector("[data-slot=drawer-body-content]")) return;
  const { scrollTop, scrollHeight, clientHeight } = target;
  const isAtEnd = scrollTop > 0 && scrollHeight - clientHeight - scrollTop <= 1;
  target.style.overscrollBehaviorY = isAtEnd ? "contain" : "";
}

function DrawerBody({
  className,
  nativeScroll = false,
  fadeEdges = false,
  scrollbarGutter = false,
  persistScrollbar,
  hideScrollbar,
  scrollLock = false,
  expandAtEnd = true,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  nativeScroll?: boolean;
  /**
   * Only scroll the content at the last snap point. Before that, dragging the
   * content moves the drawer.
   */
  scrollLock?: boolean;
  /**
   * Whether swiping up on content that is scrolled to its end, or scrolling on
   * with the wheel, opens a bottom drawer further. Otherwise the drawer stays put.
   */
  expandAtEnd?: boolean;
} & Pick<
    ScrollAreaProps,
    "fadeEdges" | "scrollbarGutter" | "persistScrollbar" | "hideScrollbar"
  >) {
  const { direction, snapPoints, isExpanded } = useDrawer();

  const isLocked = scrollLock && !isExpanded;
  const isContained = direction === "bottom" && !expandAtEnd;
  // A partly open bottom drawer hides the end of its body below the screen.
  const hasReach = direction === "bottom" && snapPoints.length > 1 && !isLocked;

  return (
    <div
      data-slot="drawer-body"
      data-reach={hasReach || undefined}
      data-contain-end={isContained || undefined}
      onScrollCapture={isContained ? containAtEnd : undefined}
      className={cn(
        // z-0: stays below sticky footer during iOS Safari enter animation.
        "relative z-0 flex min-h-0 flex-1 flex-col overflow-hidden",
        "in-[[data-slot=drawer-content]:not(:has([data-slot=drawer-header]))]:pt-5",
        // Nothing else keeps the content clear of the close button.
        "in-[[data-close-button]:not(:has([data-slot=drawer-header]))]:mt-8",
        "in-[[data-slot=drawer-content]:not(:has([data-slot=drawer-footer]))]:pb-5",
        // Inset footer: still pad body bottom so content doesn't crowd the footer's top border.
        "in-data-[footer-variant=inset]:in-[[data-slot=drawer-content]:has([data-slot=drawer-footer])]:pb-5",
      )}
    >
      <ScrollArea
        className="flex-1"
        fadeEdges={fadeEdges}
        scrollbarGutter={scrollbarGutter}
        persistScrollbar={persistScrollbar}
        hideScrollbar={hideScrollbar}
        nativeScroll={nativeScroll}
        // Chains to the drawer, so a swipe past either end moves it.
        overscrollBehavior="auto"
        viewportClassName={cn(
          isLocked && "overflow-hidden!",
          // Only sideways in a side drawer: past its top, the browser's toolbar
          // would follow.
          getAxis(direction) === "x" && "overscroll-y-contain",
        )}
      >
        <div className="relative">
          <div
            data-slot="drawer-body-content"
            className={cn("px-6 py-1", className)}
            {...props}
          >
            {children}
          </div>
          {hasReach && <div data-slot="drawer-reach" aria-hidden />}
        </div>
      </ScrollArea>
    </div>
  );
}

export {
  Drawer,
  DrawerTrigger,
  DrawerClose,
  DrawerPortal,
  DrawerContent,
  DrawerHandle,
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription,
  DrawerBody,
  DrawerIndent,
  useDrawer,
  createDrawerHandle,
};

export type {
  DrawerChangeEventDetails,
  DrawerDirection,
  DrawerProps,
  DrawerRenderProps,
  DrawerVariant,
  SnapPoint,
};
