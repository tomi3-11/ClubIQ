"use client";

import * as AccordionPrimitive from "@radix-ui/react-accordion";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button";

interface NamedItem {
  id: string;
  label: string;
}

type PanelItem = NamedItem & { content: ReactNode };

export function FilterPills({
  label, options, selected, onChange,
}: { label: string; options: NamedItem[]; selected: string; onChange: (id: string) => void }) {
  return (
    <div className="ui-actions" role="group" aria-label={label}>
      {options.map(({ id, label: optionLabel }) => (
        <Button key={id} variant={selected === id ? "primary" : "outline"} pill
          aria-pressed={selected === id} onClick={() => onChange(id)}>
          {optionLabel}
        </Button>
      ))}
    </div>
  );
}

export function Tabs({
  label, items, defaultValue, desktopColumns = false,
}: { label: string; items: PanelItem[]; defaultValue: string; desktopColumns?: boolean }) {
  return (
    <TabsPrimitive.Root defaultValue={defaultValue} activationMode="manual"
      className={desktopColumns ? "grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,.85fr)]" : undefined}>
      <TabsPrimitive.List aria-label={label} className={desktopColumns ? "ui-tabs__list ui-tabs__list--mobile" : "ui-tabs__list"}>
        {items.map(({ id, label: tab }) => <TabsPrimitive.Trigger key={id} value={id} className="ui-tab">{tab}</TabsPrimitive.Trigger>)}
      </TabsPrimitive.List>
      {items.map(({ id, content }) => <TabsPrimitive.Content key={id} value={id} forceMount={desktopColumns ? true : undefined}
        className={desktopColumns ? "min-w-0 data-[state=inactive]:hidden lg:data-[state=inactive]:block" : "ui-tabs__panel"}>
        {content}
      </TabsPrimitive.Content>)}
    </TabsPrimitive.Root>
  );
}

export function Timeline({
  items, defaultValue, heading = "h3",
}: { items: (PanelItem & { marker?: string })[]; defaultValue?: string; heading?: "h2" | "h3" | "h4" }) {
  const Heading = heading;
  return (
    <AccordionPrimitive.Root type="single" collapsible defaultValue={defaultValue} asChild>
      <ol className="ui-timeline">
        {items.map(({ id, label, marker, content }) => (
          <AccordionPrimitive.Item key={id} value={id} className="ui-timeline__item" asChild>
            <li>
              <AccordionPrimitive.Header asChild>
                <Heading>
                  <AccordionPrimitive.Trigger className="ui-timeline__trigger">
                    <span className="ui-timeline__marker" aria-hidden="true" />
                    <span>{marker ? <span className="ui-timeline__week mono-label">{marker}</span> : null}{label}</span>
                    <ChevronDown aria-hidden="true" size={20} className="ui-timeline__chevron" />
                  </AccordionPrimitive.Trigger>
                </Heading>
              </AccordionPrimitive.Header>
              <AccordionPrimitive.Content className="ui-timeline__content">
                <div className="ui-timeline__body">{content}</div>
              </AccordionPrimitive.Content>
            </li>
          </AccordionPrimitive.Item>
        ))}
      </ol>
    </AccordionPrimitive.Root>
  );
}
