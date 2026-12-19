import { HugeiconsIcon } from "@hugeicons/react";
import { LockPasswordIcon } from "@hugeicons/core-free-icons";
import { Field, FieldLabel } from "@/registry/default/field/field";
import { InputGroupAddon } from "@/registry/default/input-group/input-group";
import {
  PasswordField,
  PasswordFieldInput,
  PasswordFieldToggle,
} from "@/registry/default/password-field/password-field";

export default function PasswordFieldWithIcon() {
  return (
    <Field className="w-full max-w-sm">
      <FieldLabel>Password</FieldLabel>
      <PasswordField>
        <InputGroupAddon>
          <HugeiconsIcon icon={LockPasswordIcon} strokeWidth={2} />
        </InputGroupAddon>
        <PasswordFieldInput placeholder="Enter your password" />
        <PasswordFieldToggle />
      </PasswordField>
    </Field>
  );
}
