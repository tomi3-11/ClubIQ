"use client";

import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { Button } from "./button";
import { Alert } from "./feedback";

interface FieldLabel {
  label: string;
  help?: ReactNode;
  error?: string;
}

type NativeField<Tag extends "input" | "textarea" | "select"> =
  ComponentPropsWithRef<Tag> & FieldLabel;

function useFieldAttributes(id: string | undefined, describedBy: string | undefined, help: ReactNode, error?: string) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const helpId = help ? `${fieldId}-help` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  return {
    fieldId, helpId, errorId,
    description: [describedBy, helpId, errorId].filter(Boolean).join(" ") || undefined,
  };
}

function FieldFrame({
  field, label, help, error, children,
}: FieldLabel & { field: ReturnType<typeof useFieldAttributes>; children: ReactNode }) {
  return (
    <div className="ui-field">
      <label className="ui-field__label" htmlFor={field.fieldId}>{label}</label>
      {children}
      {help ? <div className="ui-field__help" id={field.helpId}>{help}</div> : null}
      {error ? <p className="ui-field__error" id={field.errorId} role="alert">{error}</p> : null}
    </div>
  );
}

export function TextField({
  label, help, error, id, className, "aria-describedby": describedBy, ...props
}: NativeField<"input">) {
  const field = useFieldAttributes(id, describedBy, help, error);
  return (
    <FieldFrame field={field} label={label} help={help} error={error}>
      <input {...props} id={field.fieldId} className={`ui-control ${className ?? ""}`}
        aria-describedby={field.description} aria-invalid={error ? true : props["aria-invalid"]} />
    </FieldFrame>
  );
}

export function TextArea({
  label, help, error, id, className, "aria-describedby": describedBy, ...props
}: NativeField<"textarea">) {
  const field = useFieldAttributes(id, describedBy, help, error);
  return (
    <FieldFrame field={field} label={label} help={help} error={error}>
      <textarea {...props} id={field.fieldId} className={`ui-control ui-control--area ${className ?? ""}`}
        aria-describedby={field.description} aria-invalid={error ? true : props["aria-invalid"]} />
    </FieldFrame>
  );
}

export function Select({
  label, help, error, id, className, "aria-describedby": describedBy, ...props
}: NativeField<"select">) {
  const field = useFieldAttributes(id, describedBy, help, error);
  return (
    <FieldFrame field={field} label={label} help={help} error={error}>
      <select {...props} id={field.fieldId} className={`ui-control ${className ?? ""}`}
        aria-describedby={field.description} aria-invalid={error ? true : props["aria-invalid"]} />
    </FieldFrame>
  );
}

interface FormActionsProps {
  version?: number;
  dirty?: boolean;
  conflict?: { message: string; onReload: () => void };
  children: ReactNode;
}

export function FormActions({ version, dirty, conflict, children }: FormActionsProps) {
  return (
    <div className="ui-form-actions">
      {version !== undefined ? <input type="hidden" name="version" value={version} /> : null}
      {conflict ? (
        <Alert tone="warning" title="This record changed">
          <p>{conflict.message}</p>
          <Button variant="outline" onClick={conflict.onReload}>Reload record</Button>
        </Alert>
      ) : null}
      <div className="ui-form-actions__row">
        <p className="ui-field__help" aria-live="polite">{dirty ? "Unsaved changes" : null}</p>
        <div className="ui-actions">{children}</div>
      </div>
    </div>
  );
}
