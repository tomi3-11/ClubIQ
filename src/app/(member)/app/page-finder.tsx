import * as Dialog from "@radix-ui/react-dialog";
import { CornerDownLeft, Search, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { icons, type Group } from "./workspace-pages";
import styles from "./page-finder.module.css";

export function PageFinder({ groups, current, shortcut }: { groups: Group[]; current: string; shortcut: string }) {
  const [open, setOpen] = useState(false);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    function openFinder(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.shiftKey ||
          !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      // Leave editor commands, form controls and other overlays alone.
      if (event.target instanceof Element && event.target.closest(
        'input, textarea, select, [contenteditable], .monaco-editor, [role="textbox"], [role="dialog"], [role="menu"]'
      )) return;
      event.preventDefault();
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpen(true);
    }
    document.addEventListener("keydown", openFinder);
    return () => document.removeEventListener("keydown", openFinder);
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={styles.trigger} aria-label="Find a page" aria-keyshortcuts="Control+k Meta+k">
        <Search size={19} aria-hidden="true" /><span>Find a page</span>
        <kbd aria-hidden="true">{shortcut}</kbd>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="ui-overlay" />
        <Dialog.Content className={`ui-dialog ${styles.finder}`} onCloseAutoFocus={event => {
          const previous = previousFocus.current;
          previousFocus.current = null;
          if (previous?.isConnected && previous !== document.body) {
            event.preventDefault();
            previous.focus();
          }
        }}>
          <Dialog.Title className="sr-only">Find a page</Dialog.Title>
          <Dialog.Description className="sr-only">Search the pages in this workspace.</Dialog.Description>
          <PageResults groups={groups} current={current} onNavigate={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PageResults({ groups, current, onNavigate }: { groups: Group[]; current: string; onNavigate: () => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = groups.flatMap(group => group.links)
    .filter(page => page.label.toLowerCase().includes(query.toLowerCase().trim()));
  const selected = results[active];
  const selectedId = selected && `${listId}-${selected.id}`;

  useEffect(() => {
    if (selectedId) document.getElementById(selectedId)?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  return (
    <>
      <div className={styles.field}>
        <Search size={21} aria-hidden="true" />
        <input role="combobox" aria-label="Find a page" aria-expanded="true" aria-controls={listId}
          aria-autocomplete="list" aria-activedescendant={selectedId} placeholder="Find a page…" autoComplete="off"
          value={query} onChange={event => { setQuery(event.target.value); setActive(0); }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing || !selectedId) return;
            if (event.key === "Enter") {
              event.preventDefault();
              // Follow the same link as a click, including any unsaved-work guards.
              document.getElementById(selectedId)?.click();
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setActive((active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
            }
          }} />
        <Dialog.Close asChild><IconButton label="Close search"><X size={19} aria-hidden="true" /></IconButton></Dialog.Close>
      </div>
      <div id={listId} role="listbox" aria-label="Workspace pages" className={styles.results}>
        {results.map(({ label, id, href }, index) => {
          const Icon = icons[id];
          return <Link key={id} id={`${listId}-${id}`} role="option" tabIndex={-1} href={href}
            aria-selected={index === active} onNavigate={onNavigate}
            onPointerMove={event => { if (event.pointerType === "mouse") setActive(index); }}>
            <Icon size={18} aria-hidden="true" />{label}
            {id === current && <span>Current</span>}
            {index === active && <CornerDownLeft size={16} aria-hidden="true" />}
          </Link>;
        })}
      </div>
      {!results.length && <p role="status" className={styles.empty}>No pages match. Try a different name.</p>}
      <p className={styles.hint}><kbd>↑</kbd><kbd>↓</kbd> Navigate <kbd>Enter</kbd> Open <kbd>Esc</kbd> Close</p>
    </>
  );
}
