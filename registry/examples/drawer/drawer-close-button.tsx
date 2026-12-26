import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerHandle,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/registry/default/drawer/drawer";
import { Button } from "@/registry/default/button/button";

const sizes = [
  { size: "S", chest: "88–94", waist: "73–79" },
  { size: "M", chest: "95–101", waist: "80–86" },
  { size: "L", chest: "102–108", waist: "87–93" },
  { size: "XL", chest: "109–115", waist: "94–100" },
];

export default function DrawerCloseButton() {
  return (
    <Drawer>
      <DrawerTrigger render={<Button variant="outline" />}>
        Size Guide
      </DrawerTrigger>
      <DrawerContent showCloseButton>
        <DrawerHandle />
        <DrawerHeader>
          <DrawerTitle>Size guide</DrawerTitle>
          <DrawerDescription>
            Body measurements in centimeters. Between sizes, pick the larger
            one.
          </DrawerDescription>
        </DrawerHeader>
        <DrawerBody>
          <table className="w-full text-sm tabular-nums">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 text-start font-medium">Size</th>
                <th className="py-2 text-end font-medium">Chest</th>
                <th className="py-2 text-end font-medium">Waist</th>
              </tr>
            </thead>
            <tbody>
              {sizes.map(({ size, chest, waist }) => (
                <tr key={size} className="border-t">
                  <th className="py-3 text-start font-medium">{size}</th>
                  <td className="py-3 text-end">{chest}</td>
                  <td className="py-3 text-end">{waist}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}
