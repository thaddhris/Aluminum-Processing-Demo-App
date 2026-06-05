import * as React from "react";
import { Button as SDKButton, type ButtonVariant, type ButtonColor, type ButtonSize } from "@faclon-labs/design-sdk/Button";

type ShadcnVariant =
  | "default"
  | "destructive"
  | "outline"
  | "secondary"
  | "ghost"
  | "link";

type ShadcnSize = "default" | "sm" | "lg" | "icon";

export interface ButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "color"> {
  variant?: ShadcnVariant;
  size?: ShadcnSize;
  /** Legacy shadcn `asChild` pattern is not supported by the SDK Button. The
   *  codebase doesn't use it, so this prop is accepted-and-ignored to keep
   *  TypeScript callers compiling if they ever set it. */
  asChild?: boolean;
}

function mapVariant(variant: ShadcnVariant): { variant: ButtonVariant; color: ButtonColor } {
  switch (variant) {
    case "destructive":
      return { variant: "Primary", color: "Negative" };
    case "outline":
      return { variant: "Secondary", color: "Primary" };
    case "secondary":
      return { variant: "Secondary", color: "Neutral" };
    case "ghost":
    case "link":
      return { variant: "Gray", color: "Primary" };
    case "default":
    default:
      return { variant: "Primary", color: "Primary" };
  }
}

function mapSize(size: ShadcnSize): ButtonSize {
  switch (size) {
    case "sm": return "Small";
    case "lg": return "Large";
    case "icon": return "Medium";
    case "default":
    default: return "Medium";
  }
}

interface SplitChildren {
  label: string;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  iconOnly: boolean;
}

function splitChildren(children: React.ReactNode): SplitChildren {
  if (children == null || children === false) {
    return { label: "", iconOnly: true };
  }
  if (typeof children === "string" || typeof children === "number") {
    return { label: String(children), iconOnly: false };
  }
  if (React.isValidElement(children)) {
    // Single icon → icon-only button.
    return { label: "", leadingIcon: children, iconOnly: true };
  }
  // Array / fragment children: extract text, treat first leading element as
  // icon, anything after the text as trailingIcon.
  const arr = React.Children.toArray(children);
  let leadingIcon: React.ReactNode | undefined;
  let trailingIcon: React.ReactNode | undefined;
  const labelParts: string[] = [];
  let sawText = false;
  for (const c of arr) {
    if (typeof c === "string" || typeof c === "number") {
      const s = String(c).trim();
      if (s) {
        labelParts.push(s);
        sawText = true;
      }
    } else if (React.isValidElement(c)) {
      if (!sawText && !leadingIcon) leadingIcon = c;
      else trailingIcon = c;
    }
  }
  const label = labelParts.join(" ").trim();
  return { label, leadingIcon, trailingIcon, iconOnly: !label };
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "default", size = "default", className, children, disabled, type, ...rest }, ref) => {
    const { label, leadingIcon, trailingIcon, iconOnly } = splitChildren(children);
    const { variant: sdkVariant, color: sdkColor } = mapVariant(variant);
    const sdkSize = mapSize(size);
    const isIconOnly = size === "icon" || iconOnly;
    return (
      <SDKButton
        ref={ref}
        variant={sdkVariant}
        color={sdkColor}
        size={sdkSize}
        label={isIconOnly ? "" : label}
        leadingIcon={leadingIcon}
        trailingIcon={trailingIcon}
        iconOnly={isIconOnly}
        isDisabled={disabled}
        className={className}
        type={type}
        {...rest}
      />
    );
  },
);
Button.displayName = "Button";

// `buttonVariants` was the cva instance — kept as a no-op so any legacy import
// that tried to compose class strings from it doesn't throw.
const buttonVariants = (_opts?: { variant?: ShadcnVariant; size?: ShadcnSize; className?: string }) => "";

export { Button, buttonVariants };
