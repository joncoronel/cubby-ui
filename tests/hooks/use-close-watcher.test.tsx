import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
} from "@/registry/default/alert-dialog/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogPortal,
  DialogTitle,
  DialogViewport,
} from "@/registry/default/dialog/dialog";
import { useCloseWatcher } from "@/registry/default/hooks/use-close-watcher";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/registry/default/select/select";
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
  function Watcher({ active = true }: { active?: boolean }) {
    useCloseWatcher(active);
    return null;
  }

  /** Stands for popups that close with Escape one by one, or refuse to. */
  function openPopups(count: number, closes: boolean): () => number {
    const popups = Array.from({ length: count }, () => {
      const popup = document.createElement("div");
      popup.dataset.open = "";
      document.body.append(popup);
      return popup;
    });
    const listener = vi.fn((event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (closes) popups.pop()?.remove();
    });
    document.addEventListener("keydown", listener);
    onTestFinished(() => {
      document.removeEventListener("keydown", listener);
      popups.forEach((popup) => popup.remove());
    });
    return () => listener.mock.calls.length;
  }

  it("only watches while active", () => {
    const { rerender, unmount } = render(<Watcher active={false} />);
    expect(watchers.size).toBe(0);

    rerender(<Watcher />);
    expect(watchers.size).toBe(1);

    unmount();
    expect(watchers.size).toBe(0);
  });

  it("presses Escape, and watches again once something closed", async () => {
    const getPressCount = openPopups(2, true);
    render(<Watcher />);
    goBack();
    expect(getPressCount()).toBe(1);
    await waitFor(() => expect(watchers.size).toBe(1));
    goBack();
    expect(getPressCount()).toBe(2);
  });

  it("lets the browser go back until the next tap if nothing closed", async () => {
    const getPressCount = openPopups(1, false);
    render(<Watcher />);
    goBack();
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(watchers.size).toBe(0);

    fireEvent.pointerUp(document.body);
    goBack();
    expect(getPressCount()).toBe(2);
  });

  it("stays out of the way outside of Android", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Windows NT 10.0");
    render(<Watcher />);
    expect(watchers.size).toBe(0);
  });

  it("does nothing in browsers without CloseWatcher", () => {
    vi.stubGlobal("CloseWatcher", undefined);
    expect(() => render(<Watcher />)).not.toThrow();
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
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "escape-key" }),
    );
    expect(screen.queryByRole(role)).toBeNull();
    expect(watchers.size).toBe(0);
  });

  it("doesn't trap the back button in a dialog that ignores it", async () => {
    render(
      <Dialog open onOpenChange={() => {}}>
        <DialogContent>
          <DialogTitle>Title</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    goBack();
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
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

  it("closes a select before the dialog it's in", async () => {
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>Title</DialogTitle>
          <Select defaultOpen>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="One">One</SelectItem>
              <SelectItem value="Two">Two</SelectItem>
            </SelectContent>
          </Select>
        </DialogContent>
      </Dialog>,
    );
    const isOpen = (role: string): boolean =>
      screen.queryByRole(role, { hidden: true }) !== null;
    await waitFor(() => expect(isOpen("listbox")).toBe(true));

    goBack();
    await waitFor(() => expect(isOpen("listbox")).toBe(false));
    expect(isOpen("dialog")).toBe(true);

    goBack();
    expect(isOpen("dialog")).toBe(false);
  });

  it("works with a viewport rendered as something else", () => {
    render(
      <Dialog defaultOpen>
        <DialogPortal>
          <DialogViewport render={<section data-testid="viewport" />}>
            <BaseDialog.Popup>Content</BaseDialog.Popup>
          </DialogViewport>
        </DialogPortal>
      </Dialog>,
    );
    expect(screen.getByTestId("viewport").tagName).toBe("SECTION");
    goBack();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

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
