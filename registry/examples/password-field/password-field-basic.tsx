import { Field, FieldLabel } from "@/registry/default/field/field";
import {
  PasswordField,
  PasswordFieldInput,
  PasswordFieldToggle,
} from "@/registry/default/password-field/password-field";

export default function PasswordFieldBasic() {
  return (
    <Field className="w-full max-w-sm">
      <FieldLabel>Password</FieldLabel>
      <PasswordField>
        <PasswordFieldInput placeholder="Enter your password" />
        <PasswordFieldToggle />
      </PasswordField>
    </Field>
  );
}
