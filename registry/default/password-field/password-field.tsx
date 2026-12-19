"use client";

import * as React from "react";
import { type VariantProps } from "class-variance-authority";
import { PasswordFieldPreview as BasePasswordField } from "@base-ui/react/password-field";

import { cn } from "@/lib/utils";
import { inputVariants } from "@/registry/default/input/input";
import {
  INPUT_GROUP_CONTROL,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
} from "@/registry/default/input-group/input-group";

// Password Field is a preview API in Base UI and may change in a minor release.

// No `render`: the shell is always an Input Group.
type PasswordFieldProps = BasePasswordField.Root.Props &
  Omit<BasePasswordField.Group.Props, "children" | "render"> &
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
      {/* No slot of its own: InputGroup keeps `input-group`, which its
          size and disabled styles key on. */}
      <BasePasswordField.Group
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

// An indicator with `match` mounts and unmounts with the state, so it fades
// out while its pair fades in. They share one cell, so the swap is in place.
const INDICATOR_SWAP = cn(
  "transition-[opacity,scale,filter] duration-150 ease-out",
  "data-starting-style:scale-75 data-starting-style:opacity-0 data-starting-style:blur-[2px]",
  "data-ending-style:scale-75 data-ending-style:opacity-0 data-ending-style:blur-[2px]",
  "motion-reduce:data-starting-style:scale-100 motion-reduce:data-starting-style:blur-none motion-reduce:data-ending-style:scale-100 motion-reduce:data-ending-style:blur-none",
);

// The slash draws across while hidden and pulls back once revealed: each
// path is one unit long, so the dash offset runs 0 (drawn) to 1 (gone).
const EYE_SLASH = cn(
  "[stroke-dasharray:1] [stroke-dashoffset:0]",
  "ease-out-expo transition-[stroke-dashoffset] duration-150 motion-reduce:transition-none",
  "group-data-revealed/eye:[stroke-dashoffset:1]",
);

// Hugeicons' open eye, so it sits with the rest of the set, plus a slash.
function EyeSlashIcon() {
  const maskId = React.useId();
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {/* Erases the eye just beside the slash, so it reads as cutting
          through the eye rather than lying on it. */}
      <mask id={maskId}>
        <rect width="24" height="24" fill="white" stroke="none" />
        <path
          d="M4.9 3.1l16 16"
          stroke="black"
          strokeWidth={2.5}
          pathLength={1}
          className={EYE_SLASH}
        />
      </mask>
      <g mask={`url(#${maskId})`}>
        <path d="M21.544 11.045C21.848 11.4713 22 11.6845 22 12C22 12.3155 21.848 12.5287 21.544 12.955C20.1779 14.8706 16.6892 19 12 19C7.31078 19 3.8221 14.8706 2.45604 12.955C2.15201 12.5287 2 12.3155 2 12C2 11.6845 2.15201 11.4713 2.45604 11.045C3.8221 9.12944 7.31078 5 12 5C16.6892 5 20.1779 9.12944 21.544 11.045Z" />
        <path d="M15 12C15 10.3431 13.6569 9 12 9C10.3431 9 9 10.3431 9 12C9 13.6569 10.3431 15 12 15C13.6569 15 15 13.6569 15 12Z" />
      </g>
      <path d="M4 4l16 16" pathLength={1} className={EYE_SLASH} />
    </svg>
  );
}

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
        className={className}
        {...props}
      >
        {/* Its own grid, where indicators stack: the button sets its
            children in a flex row, which would put a swapping pair side by
            side. */}
        <span className="grid place-items-center">
          {children ?? (
            // Struck through while hidden, open while the password shows.
            <PasswordFieldToggleIndicator className="group/eye">
              <EyeSlashIcon />
            </PasswordFieldToggleIndicator>
          )}
        </span>
      </BasePasswordField.Toggle>
    </InputGroupAddon>
  );
}

function PasswordFieldToggleIndicator({
  className,
  match,
  ...props
}: BasePasswordField.ToggleIndicator.Props) {
  return (
    <BasePasswordField.ToggleIndicator
      data-slot="password-field-toggle-indicator"
      match={match}
      className={cn(
        "flex [grid-area:1/1]",
        match !== undefined && INDICATOR_SWAP,
        className,
      )}
      {...props}
    />
  );
}

export {
  PasswordField,
  PasswordFieldInput,
  PasswordFieldToggle,
  PasswordFieldToggleIndicator,
};

export type { PasswordFieldProps };
