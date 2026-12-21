import { ChevronDown, ChevronRight } from "lucide-react";

interface NavLink {
  label: string;
  href: string;
  current?: boolean;
}

export function Breadcrumbs({ items }: { items: (NavLink | { label: string; href?: never })[] }) {
  return (
    <nav aria-label="Breadcrumb" className="ui-breadcrumbs">
      <ol>
        {items.map(({ label, href }, index) => (
          <li key={href ?? label}>
            {index > 0 ? <ChevronRight size={16} aria-hidden="true" /> : null}
            {href && index < items.length - 1
              ? <a href={href}>{label}</a>
              : <span aria-current={index === items.length - 1 ? "page" : undefined}>{label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

interface SidebarGroup {
  title: string;
  links: NavLink[];
}

export function Sidebar({ label, groups }: { label: string; groups: SidebarGroup[] }) {
  return (
    <nav className="ui-sidebar" aria-label={label}>
      {groups.map(({ title, links }) => (
        <details key={title} open={links.some(({ current }) => current) || undefined}>
          <summary>{title}<ChevronDown size={18} aria-hidden="true" /></summary>
          <ul>
            {links.map(({ label: linkLabel, href, current }) => (
              <li key={href}><a href={href} aria-current={current ? "page" : undefined}>{linkLabel}</a></li>
            ))}
          </ul>
        </details>
      ))}
    </nav>
  );
}
