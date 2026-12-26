"use client";

import * as React from "react";
import type { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { useRender } from "@base-ui/react/use-render";

type CloseWatcherConstructor = new () => EventTarget & { destroy: () => void };

function pressEscape(): void {
  const target = document.activeElement ?? document.body;
  const event = new KeyboardEvent("keydown", {
    key: "Escape",
    code: "Escape",
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
}

/** Base UI marks everything that is open, and stops as soon as it closes. */
function countOpen(): number {
  return document.querySelectorAll("[data-open]").length;
}

/**
 * Has Android's back button or gesture press Escape while `active`, instead of
 * leaving the page. So it closes whatever opened last, like a select in a dialog.
 * Does nothing in browsers without `CloseWatcher`.
 *
 * Only on Android: elsewhere a `CloseWatcher` stands for the Escape key itself.
 */
export function useCloseWatcher(active: boolean): void {
  // A watcher only works once.
  const [closeCount, setCloseCount] = React.useState(0);

  React.useEffect(() => {
    if (!active || !/android/i.test(navigator.userAgent)) return;
    const { CloseWatcher } = window as unknown as {
      CloseWatcher?: CloseWatcherConstructor;
    };
    if (!CloseWatcher) return;

    const watcher = new CloseWatcher();
    const controller = new AbortController();
    const { signal } = controller;
    const rearm = (): void => setCloseCount((count) => count + 1);
    const handleClose = (): void => {
      const before = countOpen();
      pressEscape();
      // Once React has caught up.
      setTimeout(() => {
        if (signal.aborted) return;
        if (countOpen() < before) {
          rearm();
          return;
        }
        // It refused to close. Until the next tap, back leaves the page, or there
        // could be no way out.
        window.addEventListener("pointerup", rearm, { capture: true, signal });
      });
    };
    // Chrome passes an Escape on to the watcher too, unless that is prevented. Base
    // UI doesn't when the owner refuses to close, and would be asked twice. It also
    // stops the event, so this has to come first.
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && event.isTrusted) event.preventDefault();
    };
    watcher.addEventListener("close", handleClose, { signal });
    window.addEventListener("keydown", handleKeyDown, {
      capture: true,
      signal,
    });
    return () => {
      controller.abort();
      watcher.destroy();
    };
  }, [active, closeCount]);
}

type ViewportRender = NonNullable<BaseDialog.Viewport.Props["render"]>;
type ViewportState = BaseDialog.Viewport.State;

function CloseWatcherFrame({
  render,
  state,
  viewportProps,
}: {
  render: ViewportRender | undefined;
  state: ViewportState;
  viewportProps: React.ComponentPropsWithRef<"div">;
}) {
  useCloseWatcher(state.open && !state.nestedDialogOpen);
  return useRender({
    render:
      typeof render === "function" ? (props) => render(props, state) : render,
    props: { ...viewportProps },
  });
}

/**
 * For the `render` prop of a dialog's viewport, which is where Base UI tells
 * whether the dialog is open and in front.
 */
export function withCloseWatcher(render?: ViewportRender): ViewportRender {
  return function renderViewport(viewportProps, state) {
    return (
      <CloseWatcherFrame
        render={render}
        state={state}
        viewportProps={viewportProps}
      />
    );
  };
}
