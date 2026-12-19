import { TransferList } from "@/registry/default/transfer-list/transfer-list";

const permissions = [
  { value: "read", label: "Read files" },
  { value: "write", label: "Write files" },
  { value: "delete", label: "Delete files" },
  { value: "share", label: "Share links" },
  { value: "invite", label: "Invite members" },
  { value: "billing", label: "Manage billing" },
  { value: "settings", label: "Edit settings" },
  { value: "export", label: "Export data" },
];

export default function TransferListBasic() {
  return (
    <TransferList
      className="max-w-xl"
      items={permissions}
      defaultValue={["read", "share"]}
      sourceLabel="Available"
      targetLabel="Granted"
    />
  );
}
