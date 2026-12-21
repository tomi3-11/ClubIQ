import { z } from "zod";
import { attendanceStatus, reportKind, reportVisibility } from "@/server/db/schema";
import { pageQuery } from "@/server/http/pagination";
import { version } from "@/server/modules/admissions/input";
import { richDocument } from "./rich-text";

const title = z.string().trim().min(1).max(120);
const summary = z.string().trim().min(1).max(2000);
const range = { from: z.iso.datetime({ offset: true }).transform((value) => new Date(value)).optional(),
  to: z.iso.datetime({ offset: true }).transform((value) => new Date(value)).optional() };
const order = ({ from, to }: { from?: Date; to?: Date }) => !from || !to || (from < to && to.getTime() - from.getTime() <= 366 * 86400_000);
const scope = { cohortId: z.uuid().optional(), semesterId: z.uuid().optional(), sessionId: z.uuid().optional() };
export const newReport = z.strictObject({
  ...scope, kind: z.enum(reportKind.enumValues), visibility: z.enum(reportVisibility.enumValues).default("LEADERS"),
  title, summary, contentJson: richDocument,
});
export const editReport = z.strictObject({ visibility: z.enum(reportVisibility.enumValues), version });
export const editReportRevision = z.strictObject({
  version, title, summary, contentJson: richDocument, fileIds: z.array(z.uuid()).max(30).optional(),
});
export const reportQuery = z.strictObject({ ...pageQuery, ...scope, ...range }).refine(order);
const format = z.enum(["md", "pdf"]);
const includeAttendance = z.enum(["true", "false"]).transform((value) => value === "true").default(false);
export const exportOneQuery = z.strictObject({ format, revisionId: z.uuid().optional(), includeAttendance });
export const exportManyQuery = z.strictObject({ format, ...scope, ...range, includeAttendance }).refine(order);

export const attendanceRecords = z.strictObject({
  records: z.array(z.strictObject({
    userId: z.uuid(), status: z.enum(attendanceStatus.enumValues), note: z.string().trim().min(1).max(1000).nullable().optional(),
    version: version.optional(),
  })).min(1).max(100).refine((records) => new Set(records.map(({ userId }) => userId)).size === records.length),
});
export const ownAttendanceQuery = z.strictObject({ ...pageQuery, cohortId: z.uuid().optional(), track: z.string().trim().min(1).max(80).optional() });
