import { HugeiconsIcon } from "@hugeicons/react";
import { ViewIcon, ViewOffIcon } from "@hugeicons/core-free-icons";
import { Field, FieldLabel } from "@/registry/default/field/field";
import {
  PasswordField,
  PasswordFieldInput,
  PasswordFieldToggle,
  PasswordFieldToggleIndicator,
} from "@/registry/default/password-field/password-field";

export default function PasswordFieldCrossfade() {
  return (
    <Field className="w-full max-w-sm">
      <FieldLabel>Password</FieldLabel>
      <PasswordField>
        <PasswordFieldInput placeholder="Enter your password" />
        <PasswordFieldToggle>
          <PasswordFieldToggleIndicator match="off">
            <HugeiconsIcon icon={ViewOffIcon} strokeWidth={2} />
          </PasswordFieldToggleIndicator>
          <PasswordFieldToggleIndicator match="on">
            <HugeiconsIcon icon={ViewIcon} strokeWidth={2} />
          </PasswordFieldToggleIndicator>
        </PasswordFieldToggle>
      </PasswordField>
    </Field>
  );
}
