"use client";

import Image from "next/image";
import studio from "../(public)/assets/studio.webp";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUpRight, Asterisk } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { CursorPagination, DataTable } from "@/components/ui/data-table";
import { FilterPills, Tabs, Timeline } from "@/components/ui/disclosure";
import { FormActions, Select, TextArea, TextField } from "@/components/ui/fields";
import { Alert, EmptyState, Progress, Skeleton, Status, Toast, type Tone } from "@/components/ui/feedback";
import { FileUpload, type FileUploadState } from "@/components/ui/file-upload";
import { Breadcrumbs, Sidebar } from "@/components/ui/navigation";
import { Dialog, RowActions } from "@/components/ui/overlays";
import styles from "./demo.module.css";

const sections = [
  { label: "Foundations", href: "#foundations" },
  { label: "Controls", href: "#controls" },
  { label: "Content", href: "#content" },
  { label: "Feedback", href: "#feedback" },
];

const palette = [
  ["Forest", "primary", "#184D3B"],
  ["Lime", "accent", "#D5F26B"],
  ["Canvas", "canvas", "#F8FBF5"],
  ["Sage", "surface-subtle", "#EAF1E8"],
  ["Border", "border", "#D2DCD2"],
  ["Muted", "muted", "#53645C"],
  ["Ink", "ink", "#183C30"],
];

function Foundations() {
  return (
    <section id="foundations" className={styles.section} aria-labelledby="palette-title">
      <h2 id="palette-title" className="public-heading">Colour palette</h2>
      <dl className={styles.palette}>
        {palette.map(([name, token, colour]) => (
          <div key={token}>
            <dt>
              <span className={styles.swatch} data-token={token} style={{ backgroundColor: `var(--${token})` }} />
              {name}
            </dt>
            <dd className={styles.meta}>{colour}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function TypeSpecimens() {
  return (
    <section id="type" className={styles.section} aria-labelledby="type-title">
      <h2 id="type-title" className="public-heading">Typography</h2>
      <div className={styles.specimens}>
        <div className={`public-type surface-inverse ${styles.specimen}`}>
          <p className={styles.eyebrow}>Public · Space Grotesk</p>
          <h3 className="public-heading">Friday Studio</h3>
          <p className="public-lead">Work in pairs, review code and test your ideas over twelve Fridays. The next cohort starts on 15 January 2027.</p>
          <ButtonLink href="#feedback" variant="outline" pill>View feedback states <ArrowDown size={16} aria-hidden="true" /></ButtonLink>
        </div>
        <div className={styles.specimen}>
          <p className={styles.eyebrow}>Workspace · Inter</p>
          <h3 className="workspace-title">Weekly progress</h3>
          <p>Pick up where you left off. Two exercises remain this week.</p>
          <Progress label="Practice exercises" value={3} max={5} />
          <span className="mono-label">WEEK 03</span>
        </div>
      </div>
    </section>
  );
}

const formats = [
  { label: "PDF", mime: "application/pdf", extension: ".pdf" },
  { label: "PNG", mime: "image/png", extension: ".png" },
  { label: "JPEG", mime: "image/jpeg", extension: ".jpg" },
  { label: "JPEG", mime: "image/jpeg", extension: ".jpeg" },
];

const fixtures = [
  { id: "brief", title: "Project briefing", week: 1, status: "Published" },
  { id: "notes", title: "Research notes", week: 2, status: "Draft" },
  { id: "review", title: "Design review", week: 3, status: "Published" },
  { id: "handoff", title: "Peer handoff", week: 4, status: "Draft" },
  { id: "retro", title: "Retrospective", week: 5, status: "Draft" },
] as const;

type Fixture = (typeof fixtures)[number];

function ActionsExample({ notify }: { notify: (message: string) => void }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  return (
    <div className={styles.panel}>
      <h3>Buttons and links</h3>
      <div className={styles.controlList}>
        <div className={styles.controlRow}>
          <Button onClick={() => notify("This notification will close automatically.")}>Show notification</Button>
          <span>Primary action</span>
        </div>
        <div className={styles.controlRow}>
          <Dialog trigger={<Button variant="outline">Open dialog</Button>}
            title="Dialog example" description="Press Escape or choose Done to return to the button that opened this dialog." cancelLabel="Done">
          </Dialog>
          <span>Secondary action</span>
        </div>
        <div className={styles.controlRow}>
          <Dialog mode="drawer" trigger={<Button variant="ghost">Open drawer</Button>}
            title="Drawer example" description="Use the drawer for contextual details." cancelLabel="Done">
            <p>At phone widths, this panel fills the screen.</p>
          </Dialog>
          <span>Contextual action</span>
        </div>
        <div className={styles.controlRow}>
          <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}
            trigger={<Button variant="danger">Remove entry</Button>}
            title="Remove the sample entry?" description="Only the preview will change. No saved entries will be deleted."
            actions={<Button variant="danger" onClick={() => {
              setConfirmOpen(false);
              notify("Removal confirmed in this preview.");
            }}>Confirm removal</Button>} />
          <span>Destructive action</span>
        </div>
        <div className={styles.controlRow}>
          <Button pending pendingLabel="Saving draft">Save draft</Button>
          <span>Pending state</span>
        </div>
      </div>
      <a href="#content" className={styles.inlineLink}>View content examples <ArrowUpRight size={16} aria-hidden="true" /></a>
    </div>
  );
}

function FormExample({ notify }: { notify: (message: string) => void }) {
  const [emailError, setEmailError] = useState<string>();
  const [dirty, setDirty] = useState(false);

  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = event.currentTarget.elements.namedItem("email");
    if (!(email instanceof HTMLInputElement)) return;
    if (!email.validity.valid) {
      setEmailError(email.validity.valueMissing ? "Enter an email address." : "Enter a valid email address.");
      email.focus();
      return;
    }
    setEmailError(undefined);
    setDirty(false);
    notify("Example form passed validation.");
  }

  return (
    <div className={styles.panel}>
      <h3>Form fields</h3>
      <form noValidate onSubmit={validate} onChange={() => setDirty(true)} className={styles.form}>
        <TextField name="email" type="email" label="Email address" autoComplete="off" help="Required for this example."
          placeholder="name@example.org" error={emailError} required onChange={() => setEmailError(undefined)} />
        <Select name="intent" label="Update type" defaultValue="draft">
          <option value="draft">Draft</option><option value="review">Ready for review</option>
        </Select>
        <TextArea rows={2} name="note" label="Notes" placeholder="What should the reviewer look for?" />
        <FormActions version={1} dirty={dirty}>
          <Button type="reset" variant="outline" onClick={() => { setDirty(false); setEmailError(undefined); }}>Reset</Button>
          <Button type="submit">Validate form</Button>
        </FormActions>
      </form>
    </div>
  );
}

const pageSize = 3;
const filters = [
  { id: "All", label: "All" }, { id: "Draft", label: "Draft" },
  { id: "Published", label: "Published" }, { id: "Archived", label: "Archived" },
];

function TableExample() {
  const [filter, setFilter] = useState("All");
  const [direction, setDirection] = useState<"ascending" | "descending">("ascending");
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [details, setDetails] = useState<Fixture | null>(null);

  const ordered = fixtures.filter(({ status }) => filter === "All" || filter === status)
    .toSorted((left, right) => (direction === "ascending" ? 1 : -1) * left.title.localeCompare(right.title));
  const cursor = cursors.at(-1);
  const start = cursor ? ordered.findIndex(({ id }) => id === cursor) + 1 : 0;
  const rows = ordered.slice(start, start + pageSize);
  const nextCursor = start + rows.length < ordered.length ? rows.at(-1)?.id ?? null : null;

  function changeFilter(value: string) {
    setFilter(value);
    setCursors([null]);
    setDetails(null);
  }

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <h3>Curriculum entries</h3>
        <FilterPills label="Entry status" options={filters} selected={filter} onChange={changeFilter} />
      </div>
      <DataTable<Fixture> label="Example curriculum entries" rows={rows} rowKey={({ id }) => id} stickyHeader
        columns={[
          { id: "title", label: "Title", rowHeader: true, cell: ({ title }) => title,
            sort: { direction, onSort: () => {
              setDetails(null);
              setDirection((value) => value === "ascending" ? "descending" : "ascending");
              setCursors([null]);
            } } },
          { id: "status", label: "Status", cell: ({ status }) => <Status tone={status === "Published" ? "success" : "neutral"}>{status}</Status> },
          { id: "actions", label: "Actions", cell: (row) =>
            <RowActions label={`Actions for ${row.title}`} actions={[{ id: "details", label: "Show details", onSelect: () => setDetails(row) }]} /> },
        ]}
        empty={<EmptyState title="No entries match this filter."
          action={<Button variant="outline" onClick={() => changeFilter("All")}>Clear filter</Button>}>
          Clear the filter to see all entries.
        </EmptyState>}
      />
      <div className={styles.tableFooter}>
        <p className={styles.meta} role="status">
          {details ? `Selected entry: ${details.title}, week ${details.week}.` :
            rows.length ? `Showing ${start + 1}–${start + rows.length} of ${ordered.length} example entries.` : null}
        </p>
        <CursorPagination label="Curriculum results" nextCursor={nextCursor}
          onNext={(value) => { setCursors((history) => [...history, value]); setDetails(null); }}
          onPrevious={cursors.length > 1 ? () => {
            setCursors((history) => history.slice(0, -1));
            setDetails(null);
          } : undefined} />
      </div>
    </div>
  );
}

function CurriculumExample() {
  return (
    <div className={styles.panel}>
      <h3>Tabs and timeline</h3>
      <Tabs label="Curriculum view" defaultValue="weeks" items={[
        { id: "weeks", label: "Weeks", content: <Timeline heading="h4" defaultValue="brief"
          items={[
            { id: "brief", marker: "Week 01", label: "Define the project", content: <p>Write a short brief and agree on what the team will deliver.</p> },
            { id: "review", marker: "Week 02", label: "Review the design", content: <p>Share a first draft and revise it using feedback.</p> },
            { id: "handoff", marker: "Week 03", label: "Prepare the handoff", content: <p>Document how the next person can continue the work.</p> },
          ]} /> },
        { id: "overview", label: "Overview", content: <Progress label="Weeks reviewed" value={1} max={3} /> },
      ]} />
    </div>
  );
}

function NavigationExample() {
  return (
    <div className={styles.panel}>
      <h3>Navigation patterns</h3>
      <Breadcrumbs items={[{ label: "Gallery", href: "#main-content" }, { label: "Content" }]} />
      <Sidebar label="Example sidebar" groups={[
        { title: "Components", links: [
          { label: "Content", href: "#content", current: true },
          { label: "Controls", href: "#controls" },
        ] },
        { title: "States", links: [{ label: "Feedback and uploads", href: "#feedback" }] },
      ]} />
    </div>
  );
}

const statusExamples: { label: string; tone: Tone }[] = [
  { label: "Approved", tone: "success" }, { label: "Pending", tone: "warning" },
  { label: "Rejected", tone: "danger" }, { label: "Queued", tone: "info" },
  { label: "Draft", tone: "neutral" },
];
const fileStates: { id: string; label: string; state: FileUploadState }[] = [
  { id: "uploading", label: "Uploading", state: { phase: "uploading", fileName: "brief.pdf", sentBytes: 32, totalBytes: 128 } },
  { id: "verifying", label: "Verifying", state: { phase: "verifying", fileName: "brief.pdf" } },
  { id: "ready", label: "Ready", state: { phase: "ready", fileName: "brief.pdf" } },
  { id: "error", label: "Failed", state: { phase: "error", fileName: "brief.pdf", message: "File verification failed. Choose another file and try again." } },
];

function UploadExample() {
  const [file, setFile] = useState<FileUploadState>({ phase: "idle" });
  const maxBytes = 5 * 1024 * 1024;

  return (
    <div className={styles.panel}>
      <h3>File upload</h3>
      <FileUpload label="Choose an attachment" formats={formats} maxBytes={maxBytes} state={file}
        onSelect={({ name }) => setFile({ phase: "selected", fileName: name })}
        onRemove={() => setFile({ phase: "idle" })} />
      <div className={styles.rule} />
      <h4>Upload state previews</h4>
      <Tabs label="Upload state previews" defaultValue="verifying" items={fileStates.map(({ id, label, state }) => ({
        id, label, content: <FileUpload label="Example attachment" formats={formats} maxBytes={maxBytes}
          state={state} onSelect={() => {}} disabled />,
      }))} />
    </div>
  );
}

function FeedbackExample() {
  return (
    <div className={styles.panel}>
      <h3>Status and recovery</h3>
      <div className="ui-actions">{statusExamples.map(({ label, tone }) => <Status key={label} tone={tone}>{label}</Status>)}</div>
      <Alert tone="info" title="Ready for review"><p>The draft is visible to your review team.</p></Alert>
      <Alert tone="danger" title="The file could not be verified"><p>Choose a supported file and try again.</p></Alert>
      <h4>Loading state</h4>
      <div className={styles.skeleton} role="status">
        <span className="sr-only">Loading content example</span>
        <Skeleton /><Skeleton />
      </div>
    </div>
  );
}

export function DesignSystemDemo() {
  const [toast, setToast] = useState<{ message: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(null), 5_000);
    return () => clearTimeout(timeout);
  }, [toast]);

  function notify(message: string) {
    setToast({ message });
  }

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className={`public-type ${styles.header}`}>
        <div className={styles.headerInner}>
          <a className={styles.brand} href="#main-content">ClubIQ <span>App Factory</span></a>
          <nav className={styles.nav} aria-label="Gallery sections">
            {sections.map(({ label, href }) => <a key={href} href={href}>{label}</a>)}
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className={styles.main}>
        <section className={`public-type ${styles.intro}`} aria-labelledby="gallery-title">
          <div className={styles.introText}>
            <p className={styles.eyebrow}>Development preview</p>
            <h1 id="gallery-title" className="display-title">Design system</h1>
            <p className="public-lead">Explore ClubIQ’s colours, typography and interactive components. All examples use sample data.</p>
            <div className="ui-actions">
              <ButtonLink href="#controls" variant="accent" pill>Components <ArrowDown size={16} aria-hidden="true" /></ButtonLink>
              <ButtonLink href="#type" variant="outline" pill>Typography</ButtonLink>
            </div>
          </div>
          <div className={styles.art} aria-hidden="true">
            <Image src={studio} alt="" fill sizes="(min-width: 1280px) 560px, (min-width: 768px) 42vw, 88vw"
              fetchPriority="high" placeholder="blur" />
            <span className={styles.stamp}>Aa</span>
            <Asterisk className={styles.star} strokeWidth={1.35} />
          </div>
        </section>

        <Foundations />
        <TypeSpecimens />

        <section id="controls" className={styles.section} aria-labelledby="controls-title">
          <h2 id="controls-title" className="public-heading">Controls</h2>
          <div className={styles.grid}><ActionsExample notify={notify} /><FormExample notify={notify} /></div>
        </section>

        <section id="content" className={styles.section} aria-labelledby="content-title">
          <h2 id="content-title" className="public-heading">Content</h2>
          <TableExample />
          <div className={styles.rule} />
          <div className={styles.grid}><CurriculumExample /><NavigationExample /></div>
        </section>

        <section id="feedback" className={styles.section} aria-labelledby="feedback-title">
          <h2 id="feedback-title" className="public-heading">Feedback</h2>
          <div className={styles.grid}><FeedbackExample /><UploadExample /></div>
        </section>
        <div className={`surface-inverse ${styles.end}`}>
          <p>ClubIQ · Development preview</p>
          <ButtonLink variant="outline" pill href="#main-content">Back to top</ButtonLink>
        </div>
      </main>
      <Toast message={toast?.message ?? null} />
    </>
  );
}
