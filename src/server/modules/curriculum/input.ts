import { z } from "zod";
import { roadmapRevisionStatus, sessionStatus, sessionVisibility } from "@/server/db/schema";
import { pageQuery } from "@/server/http/pagination";
import { slug, version } from "@/server/modules/admissions/input";

export const title = z.string().trim().min(1).max(120);
const plain = (max: number) => z.string().trim().min(1).max(max).refine((text) => !/[<>]/.test(text) && !/\p{Cf}/u.test(text));
const text = plain(4000);
const objectives = z.array(plain(400)).max(15);
const secureLink = z.url({ protocol: /^https$/ }).max(500).refine((value) => {
  const url = new URL(value);
  return !url.username && !url.password;
});
const resource = z.strictObject({ title, url: secureLink });
const positive = z.number().int().positive();
const template = z.strictObject({
  position: positive.max(12), title, description: text, objectives,
  suggestedWeekday: positive.max(7).nullable().optional(),
  suggestedDurationMinutes: positive.max(1440).nullable().optional(),
});
const week = z.strictObject({
  weekNumber: positive.max(40), title, phase: plain(120).nullable().optional(), objectives, milestone: plain(400).nullable().optional(),
  resources: z.array(resource).max(15), templates: z.array(template).max(12),
});
export const newTrack = z.strictObject({ slug, name: title, description: text, sortOrder: z.number().int().min(0).max(10000) });
export const editTrack = newTrack.omit({ slug: true }).partial().extend({ archived: z.boolean().optional(), version });
export const trackQuery = z.strictObject({ ...pageQuery, archived: z.enum(["true", "false"]).transform((value) => value === "true").optional() });
export const newRoadmap = z.strictObject({ trackId: z.uuid(), slug, title, summary: text });
export const roadmapQuery = z.strictObject({ ...pageQuery, trackId: z.uuid().optional() });
export const publicRoadmapQuery = z.strictObject({ ...pageQuery, track: slug.optional() });
export const nextDraft = z.strictObject({ revisionId: z.uuid().optional() });
export const editRevision = z.strictObject({
  version, title, summary: text, prerequisites: z.array(plain(400)).max(15).optional(), weeks: z.array(week).max(40),
});
export const revisionVersion = z.strictObject({ version });
export const revisionQuery = z.strictObject({ ...pageQuery, status: z.enum(roadmapRevisionStatus.enumValues).optional() });
const date = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const slot = z.strictObject({
  weekId: z.uuid(), templateId: z.uuid().nullable().optional(), title, description: text,
  startsAt: date, endsAt: date, location: plain(512).refine((value) => !/^[a-z][a-z0-9+.-]*:\S/i.test(value) || secureLink.safeParse(value).success).nullable().optional(),
});
export const attachRoadmap = z.strictObject({ revisionId: z.uuid(), sessions: z.array(slot).max(100).optional() });
export const newSession = slot.extend({ cohortRoadmapId: z.uuid() });
export const editSession = slot.omit({ weekId: true, templateId: true }).partial().extend({
  version, visibility: z.enum(sessionVisibility.enumValues).optional(), status: z.enum(sessionStatus.enumValues).optional(),
});
export const sessionQuery = z.strictObject({
  ...pageQuery, track: slug.optional(), week: z.string().regex(/^\d{1,2}$/).transform(Number).pipe(positive.max(40)).optional(),
  status: z.enum(sessionStatus.enumValues).optional(), from: date.optional(), to: date.optional(),
}).refine(({ from, to }) => !from || !to || (from < to && to.getTime() - from.getTime() <= 366 * 86400_000));
export type Week = z.output<typeof week>;
export type SessionSlot = z.output<typeof slot>;
