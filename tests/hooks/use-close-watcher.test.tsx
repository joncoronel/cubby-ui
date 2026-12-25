import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
} from "@/registry/default/alert-dialog/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/registry/default/dialog/dialog";
import { useCloseWatcher } from "@/registry/default/hooks/use-close-watcher";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/registry/default/sheet/sheet";

/** The watchers that the back button would reach. */
const watchers = new Set<EventTarget>();

class FakeCloseWatcher extends EventTarget {
  constructor() {
    super();
    watchers.add(this);
  }
  destroy(): void {
    watchers.delete(this);
  }
}

function goBack(): void {
  expect(watchers.size).toBe(1);
  const [watcher] = watchers;
  watchers.delete(watcher);
  act(() => {
    watcher.dispatchEvent(new Event("close"));
  });
}

beforeEach(() => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Android");
  vi.stubGlobal("CloseWatcher", FakeCloseWatcher);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  watchers.clear();
});

describe("useCloseWatcher", () => {
  function Watcher({
    active = true,
    onClose,
  }: {
    active?: boolean;
    onClose: () => void;
  }) {
    useCloseWatcher(active, onClose);
    return null;
  }

  it("only watches while active", () => {
    const onClose = vi.fn();
    const { rerender, unmount } = render(
      <Watcher active={false} onClose={onClose} />,
    );
    expect(watchers.size).toBe(0);

    rerender(<Watcher onClose={onClose} />);
    expect(watchers.size).toBe(1);

    unmount();
    expect(watchers.size).toBe(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("calls the latest callback without starting over", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Watcher onClose={first} />);
    const [watcher] = watchers;
    rerender(<Watcher onClose={second} />);
    expect([...watchers]).toEqual([watcher]);

    goBack();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("lets the browser go back until the next tap once it was used", () => {
    const onClose = vi.fn();
    render(<Watcher onClose={onClose} />);
    goBack();
    expect(watchers.size).toBe(0);

    fireEvent.pointerUp(document.body);
    goBack();
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("stays out of the way outside of Android", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Windows NT 10.0");
    render(<Watcher onClose={vi.fn()} />);
    expect(watchers.size).toBe(0);
  });

  it("does nothing in browsers without CloseWatcher", () => {
    vi.stubGlobal("CloseWatcher", undefined);
    expect(() => render(<Watcher onClose={vi.fn()} />)).not.toThrow();
  });
});

describe("Android's back button", () => {
  const kinds = [
    ["Dialog", Dialog, DialogContent, DialogTitle, "dialog"],
    ["Sheet", Sheet, SheetContent, SheetTitle, "dialog"],
    [
      "AlertDialog",
      AlertDialog,
      AlertDialogContent,
      AlertDialogTitle,
      "alertdialog",
    ],
  ] as const;

  it.each(kinds)("closes a %s", (_, Root, Content, Title, role) => {
    const onOpenChange = vi.fn();
    render(
      <Root defaultOpen onOpenChange={onOpenChange}>
        <Content>
          <Title>Title</Title>
        </Content>
      </Root>,
    );

    goBack();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
    expect(screen.queryByRole(role)).toBeNull();
    expect(watchers.size).toBe(0);
  });

  it.each(kinds)(
    "keeps a %s open that refuses",
    (_, Root, Content, Title, role) => {
      render(
        <Root defaultOpen onOpenChange={(_open, details) => details.cancel()}>
          <Content>
            <Title>Title</Title>
          </Content>
        </Root>,
      );

      goBack();
      expect(screen.queryByRole(role)).not.toBeNull();
    },
  );

  it.each(kinds)(
    "uses the `actionsRef` given to a %s",
    (_, Root, Content, Title, role) => {
      const actionsRef = React.createRef<{
        close: () => void;
        unmount: () => void;
      }>();
      render(
        <Root defaultOpen actionsRef={actionsRef}>
          <Content>
            <Title>Title</Title>
          </Content>
        </Root>,
      );
      expect(actionsRef.current).not.toBeNull();

      goBack();
      expect(screen.queryByRole(role)).toBeNull();
    },
  );

  it("closes different kinds one at a time, front to back", () => {
    render(
      <Sheet defaultOpen>
        <SheetContent>
          <SheetTitle>Sheet</SheetTitle>
          <Dialog defaultOpen>
            <DialogContent>
              <DialogTitle>Dialog</DialogTitle>
              <AlertDialog defaultOpen>
                <AlertDialogContent>
                  <AlertDialogTitle>Alert</AlertDialogTitle>
                </AlertDialogContent>
              </AlertDialog>
            </DialogContent>
          </Dialog>
        </SheetContent>
      </Sheet>,
    );
    const getTitles = (): string[] =>
      ["Sheet", "Dialog", "Alert"].filter((title) => screen.queryByText(title));

    goBack();
    expect(getTitles()).toEqual(["Sheet", "Dialog"]);
    goBack();
    expect(getTitles()).toEqual(["Sheet"]);
    goBack();
    expect(getTitles()).toEqual([]);
  });
});
