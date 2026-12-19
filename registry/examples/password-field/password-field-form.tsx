"use client";

import { Button } from "@/registry/default/button/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/registry/default/field/field";
import { Form } from "@/registry/default/form/form";
import {
  PasswordField,
  PasswordFieldInput,
  PasswordFieldToggle,
} from "@/registry/default/password-field/password-field";

export default function PasswordFieldForm() {
  return (
    <Form
      className="w-full max-w-sm space-y-4"
      onFormSubmit={() => {
        alert("Password saved.");
      }}
    >
      <Field name="password">
        <FieldLabel>New password</FieldLabel>
        <PasswordField>
          <PasswordFieldInput
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="Create a password"
          />
          <PasswordFieldToggle />
        </PasswordField>
        <FieldDescription>At least 8 characters.</FieldDescription>
        <FieldError />
      </Field>
      <Button type="submit" variant="neutral">
        Save password
      </Button>
    </Form>
  );
}
