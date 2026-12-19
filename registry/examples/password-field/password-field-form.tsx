"use client";

import * as React from "react";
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
  const [saved, setSaved] = React.useState(false);

  return (
    <Form
      className="w-full max-w-sm space-y-4"
      onFormSubmit={() => setSaved(true)}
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
      <div className="flex items-center gap-3">
        <Button type="submit" variant="neutral">
          Save password
        </Button>
        <p role="status" className="text-muted-foreground text-sm">
          {saved ? "Password saved." : ""}
        </p>
      </div>
    </Form>
  );
}
