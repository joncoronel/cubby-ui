import { Field, FieldLabel } from "@/registry/default/field/field";
import {
  PasswordField,
  PasswordFieldInput,
  PasswordFieldToggle,
} from "@/registry/default/password-field/password-field";

export default function PasswordFieldOutline() {
  return (
    <div className="grid w-full max-w-sm gap-4">
      <Field>
        <FieldLabel>Outline</FieldLabel>
        <PasswordField variant="outline">
          <PasswordFieldInput placeholder="Enter your password" />
          <PasswordFieldToggle />
        </PasswordField>
      </Field>
      <Field>
        <FieldLabel>Small</FieldLabel>
        <PasswordField size="sm">
          <PasswordFieldInput placeholder="Enter your password" />
          <PasswordFieldToggle />
        </PasswordField>
      </Field>
    </div>
  );
}
