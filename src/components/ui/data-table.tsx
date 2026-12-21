import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button, IconButton } from "./button";

type Direction = "ascending" | "descending";

export interface TableColumn<Row> {
  id: string;
  label: string;
  cell: (row: Row) => ReactNode;
  rowHeader?: boolean;
  numeric?: boolean;
  sort?: { direction?: Direction; onSort: () => void };
}

interface TableProps<Row> {
  label: string;
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  columns: readonly TableColumn<Row>[];
  empty: ReactNode;
  stickyHeader?: boolean;
}

export function DataTable<Row>({ label, rows, rowKey, columns, empty, stickyHeader }: TableProps<Row>) {
  return (
    <div className="ui-table">
      <div className="ui-table__scroll" data-sticky={stickyHeader || undefined}
        tabIndex={0} role="region" aria-label={label}>
        <table>
          <caption className="sr-only">{label}</caption>
          <thead>
            <tr>
              {columns.map(({ id, label: title, numeric, sort }) => {
                const SortIcon = sort?.direction === "ascending" ? ArrowUp :
                  sort?.direction === "descending" ? ArrowDown : ArrowUpDown;
                return (
                  <th key={id} scope="col" aria-sort={sort?.direction} className={numeric ? "ui-num" : undefined}>
                    {sort ? (
                      <Button variant="ghost" className="ui-table__sort" onClick={sort.onSort}
                        aria-label={`Sort by ${title.toLowerCase()}`}>
                        {title}<SortIcon size={16} aria-hidden="true" />
                      </Button>
                    ) : title}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map(({ id, cell, rowHeader, numeric }) => {
                  const className = numeric ? "ui-num" : undefined;
                  return rowHeader ? <th key={id} scope="row" className={className}>{cell(row)}</th> :
                    <td key={id} className={className}>{cell(row)}</td>;
                })}
              </tr>
            ))}
            {rows.length === 0 ? <tr><td colSpan={columns.length} className="ui-table__empty">{empty}</td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface CursorPaginationProps {
  label: string;
  nextCursor: string | null;
  onNext: (cursor: string) => void;
  onPrevious?: () => void;
  pending?: boolean;
}

export function CursorPagination({ label, nextCursor, onNext, onPrevious, pending }: CursorPaginationProps) {
  return (
    <nav className="ui-actions" aria-label={label} aria-busy={pending || undefined}>
      <IconButton label="Previous results" variant="outline" onClick={onPrevious} disabled={!onPrevious || pending}>
        <ChevronLeft size={20} aria-hidden="true" />
      </IconButton>
      <Button variant="outline" disabled={nextCursor === null || pending}
        onClick={nextCursor === null ? undefined : () => onNext(nextCursor)}>
        Next results<ChevronRight size={20} aria-hidden="true" />
      </Button>
    </nav>
  );
}
