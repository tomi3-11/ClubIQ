"use client";

import { ArrowRight, Braces, ChevronDown, FileText, MessagesSquare, Waypoints } from "lucide-react";
import { Fragment, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { ReadingDialog } from "../reading-dialog";
import type { Resource } from "./guides";
import styles from "./resources.module.css";

const icons = { Programme: FileText, Technical: Braces, Research: MessagesSquare, "Interview practice": Waypoints };

function ResourceCard({ resource }: { resource: Resource }) {
  const { category, title, description, href, steps } = resource;
  const Icon = icons[category];
  return (
    <article className={styles.card}>
      <Icon aria-hidden="true" size={28} strokeWidth={1.7} />
      <p className={styles.label}>{category} · {steps ? "Read online" : "Roadmap"}</p>
      <h2>{title}</h2>
      <p className={styles.description}>{description}</p>
      {steps ? (
        <ReadingDialog trigger="Read guide" title={title} label={`${resource.track} · Week ${resource.week}`} description={description}>
          <dl>
            {steps.map(([heading, body]) => <Fragment key={heading}><dt>{heading}</dt><dd>{body}</dd></Fragment>)}
          </dl>
          <a href={href}>Explore week {resource.week} on the roadmap <ArrowRight size={18} aria-hidden="true" /></a>
        </ReadingDialog>
      ) : <ButtonLink pill variant="outline" href={href}>View roadmap<span className="sr-only"> for {resource.track}</span></ButtonLink>}
    </article>
  );
}

export function Shelf({ resources }: { resources: Resource[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const categories = [...new Set(resources.map(item => item.category))];
  const terms = query.toLowerCase().trim().split(/\s+/);
  const results = resources.filter(item => {
    if (category && category !== item.category) return false;
    const text = [item.track, item.category, item.title, item.description, ...(item.steps?.flat() ?? [])].join(" ").toLowerCase();
    return terms.every(term => text.includes(term));
  });

  return (
    <>
      <div role="search" aria-label="Learning resources" className={styles.tools}>
        <label>Find a resource
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search Git, API, roadmap…" />
        </label>
        <label>Category
          <select value={category} onChange={event => setCategory(event.target.value)}>
            <option value="">All resources</option>
            {categories.map(name => <option key={name}>{name}</option>)}
          </select>
          <ChevronDown aria-hidden="true" size={17} />
        </label>
      </div>
      <p className={styles.count} role="status">{results.length} {results.length === 1 ? "resource" : "resources"}</p>
      {results.length ? (
        <div className={styles.grid}>
          {results.map(item => <ResourceCard key={item.href} resource={item} />)}
        </div>
      ) : (
        <div className={styles.empty}>
          <h2>No matching resources</h2>
          <p>Try a different topic or clear your filters to see all guides.</p>
          <Button pill onClick={() => { setQuery(""); setCategory(""); }}>Clear filters</Button>
        </div>
      )}
    </>
  );
}
