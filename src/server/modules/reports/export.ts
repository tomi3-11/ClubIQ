import "server-only";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database } from "@/server/db";
import { clubSessions, files, reportRevisionFiles, reportRevisions, reports, users } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";
import type { RichNode } from "@/shared/contracts/rich-text";
import { missingRevision } from "./access";
import { attendanceTotals } from "./attendance";
import type { exportManyQuery, exportOneQuery } from "./input";
import { reportFilters } from "./service";

const projection = { reportId: reports.id, revision: reportRevisions, author: users.name, session: clubSessions };
const exportLimit = () => new ApiError("VALIDATION_ERROR", "This export exceeds the size limit. Select fewer reports or a smaller date range.");

async function rowsForExport(db: Database, options: z.output<typeof exportManyQuery>, selected?: { id: string; revisionId?: string }) {
  const rows = await db.select(projection).from(reports).innerJoin(users, eq(reports.authorUserId, users.id))
    .leftJoin(clubSessions, eq(reports.sessionId, clubSessions.id))
    .innerJoin(reportRevisions, and(eq(reportRevisions.reportId, reports.id), selected?.revisionId
      ? eq(reportRevisions.id, selected.revisionId)
      : and(eq(reportRevisions.id, reports.currentPublishedRevisionId), eq(reportRevisions.state, "PUBLISHED"))))
    .where(selected ? eq(reports.id, selected.id) : and(isNull(reports.archivedAt), reportFilters(options)))
    .orderBy(desc(reports.createdAt), desc(reports.id)).limit(selected ? 1 : 21);
  if (selected && !rows.length) throw missingRevision();
  if (rows.length > 20) throw exportLimit();
  return rows;
}

const mdText = (value: string) => value.replace(/[\\`*_{}[\]()#+.!|<>~-]/g, "\\$&");
const plainText = (value: string) => value;
const longestFence = (value: string, minimum: number) => (value.match(/`+/g) ?? [])
  .reduce((longest, ticks) => Math.max(longest, ticks.length), minimum);

function richLines(nodes: RichNode[], markdown: boolean, indent = ""): string {
  const escape = markdown ? mdText : plainText;
  return nodes.map((node) => {
    const contents = () => richLines(node.content ?? [], markdown, indent);
    switch (node.type) {
      case "text": {
        let text = escape(node.text ?? "");
        if (!markdown) return text;
        for (const mark of node.marks ?? []) {
          if (mark.type === "link") {
            const url = new URL(mark.attrs.href);
            if (!url.hostname.endsWith(".private.blob.vercel-storage.com")) text = `[${text}](<${url.href}>)`;
          } else if (mark.type === "code") {
            const source = (node.text ?? "").replaceAll("\n", " ");
            const longest = longestFence(source, 0);
            const fence = "`".repeat(longest + 1);
            text = `${fence} ${source} ${fence}`;
          } else {
            const style = { bold: "**", italic: "*", strike: "~~" }[mark.type];
            text = `${style}${text}${style}`;
          }
        }
        return text;
      }
      case "heading": return `${markdown ? "#".repeat(node.attrs?.level ?? 2) + " " : ""}${contents()}\n\n`;
      case "paragraph": return `${contents()}\n\n`;
      case "hardBreak": return "\n";
      case "image": return `Image: ${escape(node.attrs?.alt || node.attrs?.title || "Attached image")}\n\n`;
      case "codeBlock": {
        const code = (node.content ?? []).map((child) => child.text ?? "").join("");
        if (!markdown) return `${code}\n\n`;
        const longest = longestFence(code, 2);
        const fence = "`".repeat(longest + 1);
        return `${fence}${node.attrs?.language ?? ""}\n${code}\n${fence}\n\n`;
      }
      case "blockquote": return contents().trimEnd().split("\n").map((line) => markdown ? `> ${line}` : `  ${line}`).join("\n") + "\n\n";
      case "bulletList":
      case "orderedList":
        return (node.content ?? []).map((item, index) => {
          const marker = node.type === "orderedList" ? `${(node.attrs?.start ?? 1) + index}.` : "-";
          const content = richLines(item.content ?? [], markdown, indent + "  ").trim();
          return `${indent}${marker} ${content}\n`;
        }).join("") + "\n";
      case "listItem": return contents();
    }
  }).join("");
}

const maxOutputBytes = 2 * 1024 ** 2;

async function renderPdf(sections: { title: string; metadata: string; body: string }[]) {
  const font = join(process.cwd(), "node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff");
  return new Promise<Buffer>((resolve, reject) => {
    const pdf = new PDFDocument({ autoFirstPage: false, size: "A4", margin: 48, info: { Title: "ClubIQ reports" }, font });
    const chunks: Buffer[] = [];
    let bytes = 0;
    let pages = 0;
    pdf.on("data", (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > maxOutputBytes) pdf.destroy(exportLimit());
      else chunks.push(chunk);
    });
    pdf.on("error", reject);
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("pageAdded", () => { if (++pages > 75) throw exportLimit(); });
    try {
      for (const section of sections.length ? sections : [{ title: "ClubIQ reports", metadata: "", body: "No matching reports." }]) {
        pdf.addPage();
        pdf.fontSize(19).text(section.title, { lineGap: 3 });
        if (section.metadata) pdf.moveDown(0.5).fontSize(10).text(section.metadata);
        pdf.moveDown().fontSize(11).text(section.body, { lineGap: 3 });
      }
      pdf.end();
    } catch (cause) {
      pdf.destroy(cause instanceof Error ? cause : exportLimit());
    }
  });
}

export async function exportReports(
  db: Database, access: Access, options: z.output<typeof exportManyQuery>,
  selected?: { id: string; revisionId?: z.output<typeof exportOneQuery>["revisionId"] },
) {
  await access.policy().requireLeader();
  const rows = await rowsForExport(db, options, selected);
  if (rows.reduce((total, { revision }) => total + Buffer.byteLength(JSON.stringify(revision.contentJson)), 0) > 800_000) throw exportLimit();
  const attendance = options.includeAttendance ? await attendanceTotals(db, rows.flatMap(({ session }) => session ? [session.id] : [])) : new Map();
  const captions = rows.length ? await db.select({
    revision: reportRevisionFiles.revisionId, alt: reportRevisionFiles.altText, name: files.safeOriginalName,
  }).from(reportRevisionFiles).innerJoin(files, eq(files.id, reportRevisionFiles.fileId))
    .where(inArray(reportRevisionFiles.revisionId, rows.map(({ revision }) => revision.id)))
    .orderBy(asc(reportRevisionFiles.position)) : [];
  const byRevision = Map.groupBy(captions, (caption) => caption.revision);
  const markdown = options.format === "md";
  const escape = markdown ? mdText : plainText;
  const sections = rows.map(({ revision, author, session }) => {
    const totals = session && attendance.get(session.id);
    const metadata = [
      `Author: ${escape(author)}`,
      session ? `Session: ${escape(session.title)} (${session.startsAt.toISOString()})` : null,
      totals ? `Attendance: ${totals.PRESENT} present, ${totals.LATE} late, ${totals.EXCUSED} excused, ${totals.ABSENT} absent` : null,
    ].filter(Boolean).join(markdown ? "\n\n" : "\n");
    const attachments = (byRevision.get(revision.id) ?? []).map(({ alt, name }) => escape(alt || name));
    return {
      title: escape(revision.title), metadata,
      body: `${escape(revision.summary)}\n\n${richLines(revision.contentJson.content, markdown)}${attachments.length ? `Attachments: ${attachments.join(", ")}\n` : ""}`,
    };
  });
  const bytes = markdown ? Buffer.from(sections.map(({ title, metadata, body }) => `# ${title}\n\n${metadata}\n\n${body}`).join("\n---\n\n") || "# ClubIQ reports\n\nNo matching reports.\n")
    : await renderPdf(sections);
  if (bytes.length > maxOutputBytes) throw exportLimit();
  const filename = selected ? `clubiq-report.${options.format}` : `clubiq-reports.${options.format}`;
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": markdown ? "text/markdown; charset=utf-8" : "application/pdf",
    "Content-Disposition": `attachment; filename="${filename}"`, "X-Content-Type-Options": "nosniff",
  } });
}
