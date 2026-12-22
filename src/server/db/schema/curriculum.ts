import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, jsonb, pgEnum, pgTable, timestamp, unique, uniqueIndex, uuid, varchar, type AnyPgColumn } from "drizzle-orm/pg-core";
import { cohorts } from "./admissions";
import { users } from "./identity";

const instant = (name: string) => timestamp(name, { withTimezone: true });
const history = () => ({
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
  version: integer().notNull().default(1),
});

export const roadmapRevisionStatus = pgEnum("roadmap_revision_status", ["DRAFT", "PUBLISHED"]);
export const sessionStatus = pgEnum("club_session_status", ["PLANNED", "COMPLETED", "CANCELLED"]);
export const sessionVisibility = pgEnum("club_session_visibility", ["DRAFT", "PUBLISHED"]);

export const tracks = pgTable("tracks", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  slug: varchar({ length: 80 }).notNull().unique(),
  name: varchar({ length: 120 }).notNull(),
  description: varchar({ length: 4000 }).notNull(),
  sortOrder: integer("sort_order").notNull(),
  archivedAt: instant("archived_at"),
  ...history(),
}, (t) => [index("tracks_created_idx").on(t.createdAt, t.id)]);

export const roadmaps = pgTable("roadmaps", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  trackId: uuid("track_id").notNull().references(() => tracks.id, { onDelete: "restrict" }),
  slug: varchar({ length: 80 }).notNull().unique(),
  title: varchar({ length: 120 }).notNull(),
  summary: varchar({ length: 4000 }).notNull(),
  currentPublicRevisionId: uuid("current_public_revision_id").references((): AnyPgColumn => roadmapRevisions.id, { onDelete: "restrict" }),
  archivedAt: instant("archived_at"),
  ...history(),
}, (t) => [
  unique().on(t.id, t.trackId),
  index("roadmaps_track_created_idx").on(t.trackId, t.createdAt, t.id),
  index("roadmaps_created_idx").on(t.createdAt, t.id),
  index("roadmaps_public_revision_idx").on(t.currentPublicRevisionId),
]);

export const roadmapRevisions = pgTable("roadmap_revisions", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  roadmapId: uuid("roadmap_id").notNull().references(() => roadmaps.id, { onDelete: "restrict" }),
  revisionNumber: integer("revision_number").notNull(),
  status: roadmapRevisionStatus().notNull().default("DRAFT"),
  title: varchar("title_snapshot", { length: 120 }).notNull(),
  summary: varchar("summary_snapshot", { length: 4000 }).notNull(),
  prerequisites: jsonb().$type<string[]>().notNull().default([]),
  publishedAt: instant("published_at"),
  publishedByUserId: uuid("published_by_user_id").references(() => users.id, { onDelete: "restrict" }),
  ...history(),
}, (t) => [
  unique().on(t.roadmapId, t.revisionNumber),
  unique().on(t.id, t.roadmapId),
  uniqueIndex("roadmap_one_draft_idx").on(t.roadmapId).where(sql`${t.status} = 'DRAFT'`),
  index("roadmap_revision_publisher_idx").on(t.publishedByUserId),
  check("roadmap_revision_publication", sql`(${t.status} = 'PUBLISHED') = (${t.publishedAt} is not null and ${t.publishedByUserId} is not null)`),
  check("roadmap_revision_number", sql`${t.revisionNumber} > 0`),
]);

export const roadmapWeeks = pgTable("roadmap_weeks", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  revisionId: uuid("roadmap_revision_id").notNull().references(() => roadmapRevisions.id, { onDelete: "restrict" }),
  weekNumber: integer("week_number").notNull(),
  title: varchar({ length: 120 }).notNull(),
  phase: varchar({ length: 120 }),
  objectives: jsonb().$type<string[]>().notNull(),
  milestone: varchar({ length: 400 }),
  resources: jsonb().$type<{ url: string; title: string }[]>().notNull(),
  createdAt: instant("created_at").notNull().defaultNow(),
}, (t) => [
  unique().on(t.revisionId, t.weekNumber),
  unique().on(t.id, t.revisionId),
  check("roadmap_week_number", sql`${t.weekNumber} > 0`),
]);

export const roadmapSessionTemplates = pgTable("roadmap_session_templates", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  weekId: uuid("roadmap_week_id").notNull().references(() => roadmapWeeks.id, { onDelete: "restrict" }),
  position: integer().notNull(),
  title: varchar({ length: 120 }).notNull(),
  description: varchar({ length: 4000 }).notNull(),
  objectives: jsonb().$type<string[]>().notNull(),
  suggestedWeekday: integer("suggested_weekday"),
  suggestedDurationMinutes: integer("suggested_duration_minutes"),
  createdAt: instant("created_at").notNull().defaultNow(),
}, (t) => [
  unique().on(t.weekId, t.position),
  unique().on(t.id, t.weekId),
  check("roadmap_template_position", sql`${t.position} > 0`),
  check("roadmap_template_weekday", sql`${t.suggestedWeekday} between 1 and 7`),
  check("roadmap_template_duration", sql`${t.suggestedDurationMinutes} > 0`),
]);

export const cohortRoadmaps = pgTable("cohort_roadmaps", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  cohortId: uuid("cohort_id").notNull().references(() => cohorts.id, { onDelete: "restrict" }),
  trackId: uuid("track_id").notNull().references(() => tracks.id, { onDelete: "restrict" }),
  roadmapId: uuid("roadmap_id").notNull(),
  revisionId: uuid("roadmap_revision_id").notNull(),
  assignedAt: instant("assigned_at").notNull().defaultNow(),
  assignedByUserId: uuid("assigned_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  ...history(),
}, (t) => [
  unique().on(t.cohortId, t.trackId),
  unique().on(t.id, t.revisionId),
  foreignKey({ columns: [t.roadmapId, t.trackId], foreignColumns: [roadmaps.id, roadmaps.trackId], name: "cohort_roadmap_track_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.revisionId, t.roadmapId], foreignColumns: [roadmapRevisions.id, roadmapRevisions.roadmapId], name: "cohort_roadmap_revision_fk" }).onDelete("restrict"),
  index("cohort_roadmaps_track_idx").on(t.trackId),
  index("cohort_roadmaps_roadmap_idx").on(t.roadmapId, t.trackId),
  index("cohort_roadmaps_revision_idx").on(t.revisionId, t.roadmapId),
  index("cohort_roadmaps_assigner_idx").on(t.assignedByUserId),
]);

export const clubSessions = pgTable("club_sessions", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  cohortRoadmapId: uuid("cohort_roadmap_id").notNull(),
  revisionId: uuid("roadmap_revision_id").notNull(),
  weekId: uuid("week_id").notNull(),
  templateId: uuid("roadmap_session_template_id"),
  title: varchar({ length: 120 }).notNull(),
  description: varchar({ length: 4000 }).notNull(),
  startsAt: instant("starts_at").notNull(),
  endsAt: instant("ends_at").notNull(),
  location: varchar("location_or_meeting_link", { length: 512 }),
  status: sessionStatus().notNull().default("PLANNED"),
  visibility: sessionVisibility().notNull().default("DRAFT"),
  ...history(),
}, (t) => [
  foreignKey({ columns: [t.cohortRoadmapId, t.revisionId], foreignColumns: [cohortRoadmaps.id, cohortRoadmaps.revisionId], name: "club_session_pin_fk" }).onDelete("restrict").onUpdate("restrict"),
  foreignKey({ columns: [t.weekId, t.revisionId], foreignColumns: [roadmapWeeks.id, roadmapWeeks.revisionId], name: "club_session_week_fk" }).onDelete("restrict"),
  foreignKey({ columns: [t.templateId, t.weekId], foreignColumns: [roadmapSessionTemplates.id, roadmapSessionTemplates.weekId], name: "club_session_template_fk" }).onDelete("restrict"),
  index("club_sessions_pin_time_idx").on(t.cohortRoadmapId, t.startsAt, t.id),
  index("club_sessions_week_idx").on(t.weekId, t.revisionId),
  index("club_sessions_template_idx").on(t.templateId, t.weekId),
  check("club_session_date_order", sql`${t.startsAt} < ${t.endsAt}`),
]);
