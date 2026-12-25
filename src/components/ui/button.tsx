import { LoaderCircle } from "lucide-react";
import type { ComponentPropsWithRef } from "react";

type Variant = "primary" | "accent" | "outline" | "ghost" | "danger";

interface Appearance {
  variant?: Variant;
  pill?: boolean;
}

function buttonClasses(variant: Variant, pill: boolean, className?: string) {
  return ["ui-button", `ui-button--${variant}`, pill && "ui-button--pill", className].filter(Boolean).join(" ");
}

type ButtonProps = ComponentPropsWithRef<"button"> & Appearance & {
  pending?: boolean;
  pendingLabel?: string;
};

export function Button({
  type = "button", variant = "primary", pill = false, className, children, disabled,
  pending = false, pendingLabel, ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={buttonClasses(variant, pill, className)}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
    >
      {pending ? <LoaderCircle className="ui-spin" aria-hidden="true" size={16} /> : null}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}

type IconButtonProps = Omit<ButtonProps, "aria-label" | "pendingLabel"> & { label: string };

export function IconButton({ label, className, variant = "ghost", ...props }: IconButtonProps) {
  return <Button {...props} variant={variant} aria-label={label} className={`ui-icon-button ${className ?? ""}`} />;
}

type ButtonLinkProps = ComponentPropsWithRef<"a"> & Appearance & { href: string };

export function ButtonLink({ variant = "primary", pill = false, className, ...props }: ButtonLinkProps) {
  return <a {...props} className={buttonClasses(variant, pill, className)} />;
}
