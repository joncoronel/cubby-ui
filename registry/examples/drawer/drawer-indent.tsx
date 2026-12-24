import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHandle,
  DrawerHeader,
  DrawerIndent,
  DrawerTitle,
  DrawerTrigger,
} from "@/registry/default/drawer/drawer";
import { Button } from "@/registry/default/button/button";

export default function DrawerIndentExample() {
  return (
    // In an app, wrap the whole page instead of a box.
    <div className="w-full overflow-hidden rounded-xl border">
      <DrawerIndent className="flex min-h-80 flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="text-muted-foreground max-w-xs text-sm text-balance">
          This box stands in for your page. It sinks back as the drawer opens,
          and follows it when you drag.
        </p>
        <Drawer>
          <DrawerTrigger render={<Button variant="outline" />}>
            Open Drawer
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHandle />
            <DrawerHeader>
              <DrawerTitle>Look behind the drawer</DrawerTitle>
              <DrawerDescription>
                Drag it down slowly to bring the page back.
              </DrawerDescription>
            </DrawerHeader>
            <DrawerFooter>
              <DrawerClose render={<Button />}>Done</DrawerClose>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      </DrawerIndent>
    </div>
  );
}
