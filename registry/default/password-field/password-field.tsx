"use client";

import * as React from "react";
import { type VariantProps } from "class-variance-authority";
import { PasswordFieldPreview as BasePasswordField } from "@base-ui/react/password-field";
import { HugeiconsIcon } from "@hugeicons/react";
import { ViewIcon, ViewOffIcon } from "@hugeicons/core-free-icons";

import { cn } from "@/lib/utils";
import { inputVariants } from "@/registry/default/input/input";
import {
  INPUT_GROUP_CONTROL,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
} from "@/registry/default/input-group/input-group";

// Password Field is a preview API in Base UI and may change in a minor release.

type PasswordFieldProps = BasePasswordField.Root.Props &
  Omit<BasePasswordField.Group.Props, "children"> &
  Pick<VariantProps<typeof inputVariants>, "variant" | "size">;

function PasswordField({
  revealed,
  defaultRevealed,
  onRevealedChange,
  disabled,
  id,
  variant,
  size,
  children,
  ...props
}: PasswordFieldProps) {
  return (
    <BasePasswordField.Root
      revealed={revealed}
      defaultRevealed={defaultRevealed}
      onRevealedChange={onRevealedChange}
      disabled={disabled}
      id={id}
    >
      {/* The field's shell is an Input Group's, so it shares its fills,
          sizes, focus ring and invalid state with every other field. */}
      <BasePasswordField.Group
        data-slot="password-field"
        render={<InputGroup variant={variant} size={size} />}
        {...props}
      >
        {children}
      </BasePasswordField.Group>
    </BasePasswordField.Root>
  );
}

function PasswordFieldInput({
  className,
  ...props
}: BasePasswordField.Input.Props) {
  return (
    <BasePasswordField.Input
      // The group rings and dims itself from this slot.
      data-slot="input-group-control"
      className={cn(inputVariants(), INPUT_GROUP_CONTROL, className)}
      {...props}
    />
  );
}

// Both icons share one cell, so the swap crossfades in place.
const TOGGLE_INDICATOR = cn(
  "flex [grid-area:1/1]",
  "transition-[opacity,scale,filter] duration-150 ease-out",
  "data-starting-style:scale-75 data-starting-style:opacity-0 data-starting-style:blur-[2px]",
  "data-ending-style:scale-75 data-ending-style:opacity-0 data-ending-style:blur-[2px]",
  "motion-reduce:data-starting-style:scale-100 motion-reduce:data-starting-style:blur-none motion-reduce:data-ending-style:scale-100 motion-reduce:data-ending-style:blur-none",
);

function PasswordFieldToggle({
  className,
  children,
  "aria-label": ariaLabel = "Show password",
  ...props
}: BasePasswordField.Toggle.Props) {
  return (
    <InputGroupAddon align="inline-end">
      <BasePasswordField.Toggle
        data-slot="password-field-toggle"
        // The pressed state is announced, so the label stays the same.
        aria-label={ariaLabel}
        render={<InputGroupButton size="icon" variant="ghost" />}
        className={cn("grid place-items-center", className)}
        {...props}
      >
        {children ?? (
          <>
            {/* The icon shows the state, as the toggle's pressed state does:
                a closed eye while hidden, an open one while it shows. */}
            <BasePasswordField.ToggleIndicator
              match="off"
              className={TOGGLE_INDICATOR}
            >
              <HugeiconsIcon icon={ViewOffIcon} strokeWidth={2} />
            </BasePasswordField.ToggleIndicator>
            <BasePasswordField.ToggleIndicator
              match="on"
              className={TOGGLE_INDICATOR}
            >
              <HugeiconsIcon icon={ViewIcon} strokeWidth={2} />
            </BasePasswordField.ToggleIndicator>
          </>
        )}
      </BasePasswordField.Toggle>
    </InputGroupAddon>
  );
}

const PasswordFieldToggleIndicator = BasePasswordField.ToggleIndicator;

export {
  PasswordField,
  PasswordFieldInput,
  PasswordFieldToggle,
  PasswordFieldToggleIndicator,
};

export type { PasswordFieldProps };
