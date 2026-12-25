"use client";

import * as React from "react";

type CloseWatcherConstructor = new () => EventTarget & { destroy: () => void };

/**
 * Calls `onClose` for Android's back button or gesture, which would leave the
 * page otherwise. Does nothing in browsers without `CloseWatcher`.
 *
 * Only on Android: elsewhere it stands for the Escape key, which the dialog
 * already handles.
 */
export function useCloseWatcher(active: boolean, onClose: () => void): void {
  const onCloseRef = React.useRef(onClose);
  React.useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  // A watcher only works once. The next one is for something that stayed open, and
  // waits for a tap. Otherwise the back button could never leave the page.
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
      window.addEventListener("pointerup", rearm, { capture: true, signal });
      onCloseRef.current();
    };
    watcher.addEventListener("close", handleClose, { signal });
    return () => {
      controller.abort();
      watcher.destroy();
    };
  }, [active, closeCount]);
}
