"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./reading-dialog.module.css";

export function ReadingDialog({ trigger, triggerClass, label, title, description, children }: {
  trigger: ReactNode;
  triggerClass?: string;
  label: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className={triggerClass ?? styles.trigger}>
        {trigger}
        {!triggerClass && <span className="sr-only"> for {title}</span>}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={`public-type ${styles.reader}`}>
          <header>
            <p>{label}</p>
            <Dialog.Close aria-label="Close dialog"><X size={20} aria-hidden="true" /></Dialog.Close>
          </header>
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Description>{description}</Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
