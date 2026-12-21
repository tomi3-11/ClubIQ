"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { MoreHorizontal, X } from "lucide-react";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { Button, IconButton } from "./button";

type DialogProps = Pick<ComponentProps<typeof DialogPrimitive.Root>, "open" | "onOpenChange"> & {
  trigger: ReactElement;
  title: string;
  description: string;
  children?: ReactNode;
  actions?: ReactNode;
  mode?: "dialog" | "drawer";
  cancelLabel?: string;
};

export function Dialog({
  trigger, title, description, children, actions, mode = "dialog", cancelLabel = "Cancel", ...root
}: DialogProps) {
  return (
    <DialogPrimitive.Root {...root}>
      <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="ui-overlay" />
        <DialogPrimitive.Content className={`ui-dialog ui-dialog--${mode}`}>
          <div className="ui-dialog__heading">
            <DialogPrimitive.Title>{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild><IconButton label="Close dialog"><X size={20} aria-hidden="true" /></IconButton></DialogPrimitive.Close>
          </div>
          <DialogPrimitive.Description className="ui-dialog__description">{description}</DialogPrimitive.Description>
          {children ? <div className="ui-dialog__body">{children}</div> : null}
          <div className="ui-actions ui-dialog__actions">
            <DialogPrimitive.Close asChild><Button variant="outline">{cancelLabel}</Button></DialogPrimitive.Close>
            {actions}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

interface MenuAction {
  id: string;
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export function RowActions({ label, actions }: { label: string; actions: MenuAction[] }) {
  return (
    <Menu.Root>
      <Menu.Trigger asChild><IconButton label={label}><MoreHorizontal aria-hidden="true" size={20} /></IconButton></Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={6} className="ui-menu" aria-label={label}>
          {actions.map(({ id, label: action, onSelect, danger, disabled }) => (
            <Menu.Item key={id} className="ui-menu__item" data-danger={danger || undefined}
              disabled={disabled} onSelect={onSelect}>{action}</Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
