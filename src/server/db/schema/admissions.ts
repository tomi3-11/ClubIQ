import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, pgEnum, pgTable, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";
import { users } from "./identity";

const instant = (name: string) => timestamp(name, { withTimezone: true });
const changes = () => ({
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
  version: integer("version").notNull().default(1),
});

export const semesterStatus = pgEnum("semester_status", ["PLANNED", "ACTIVE", "COMPLETED", "ARCHIVED"]);
export const cohortLifecycle = pgEnum("cohort_lifecycle", ["DRAFT", "UPCOMING", "ACTIVE", "COMPLETED", "ARCHIVED"]);
export const applicationStatus = pgEnum("application_status", ["PENDING", "APPROVED", "REJECTED", "WITHDRAWN"]);
export const enrolmentStatus = pgEnum("enrolment_status", ["ACTIVE", "COMPLETED", "WITHDRAWN"]);

export const semesters = pgTable("semesters", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  name: varchar({ length: 120 }).notNull(),
  slug: varchar({ length: 80 }).notNull().unique(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  status: semesterStatus().notNull().default("PLANNED"),
  ...changes(),
}, (t) => [
  check("semester_dates_ordered", sql`${t.startDate} <= ${t.endDate}`),
  index("semesters_created_idx").on(t.createdAt, t.id),
]);

export const cohorts = pgTable("cohorts", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  semesterId: uuid("semester_id").notNull().references(() => semesters.id, { onDelete: "restrict" }),
  name: varchar({ length: 120 }).notNull(),
  slug: varchar({ length: 80 }).notNull().unique(),
  publicDescription: varchar("public_description", { length: 4000 }).notNull(),
  lifecycle: cohortLifecycle().notNull().default("DRAFT"),
  registrationEnabled: boolean("registration_enabled").notNull().default(false),
  registrationOpensAt: instant("registration_opens_at"),
  registrationClosesAt: instant("registration_closes_at"),
  startsAt: instant("starts_at").notNull(),
  endsAt: instant("ends_at").notNull(),
  capacity: integer(),
  publishedAt: instant("published_at"),
  ...changes(),
}, (t) => [
  index("cohorts_semester_idx").on(t.semesterId),
  index("cohorts_lifecycle_idx").on(t.lifecycle, t.createdAt, t.id),
  index("cohorts_created_idx").on(t.createdAt, t.id),
  check("cohort_dates_ordered", sql`${t.startsAt} <= ${t.endsAt} and (
    (${t.registrationOpensAt} is null and ${t.registrationClosesAt} is null and not ${t.registrationEnabled})
    or (${t.registrationOpensAt} is not null and ${t.registrationClosesAt} is not null
        and ${t.registrationOpensAt} < ${t.registrationClosesAt} and ${t.registrationClosesAt} <= ${t.endsAt}))`),
  check("cohort_capacity_positive", sql`${t.capacity} is null or ${t.capacity} > 0`),
  check("cohort_publication", sql`(${t.lifecycle} = 'DRAFT') = (${t.publishedAt} is null)`),
]);

export const applications = pgTable("applications", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  cohortId: uuid("cohort_id").notNull().references(() => cohorts.id, { onDelete: "restrict" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  emailSnapshot: varchar("email_snapshot", { length: 254 }).notNull(),
  fullName: varchar("full_name", { length: 100 }).notNull(),
  programmeOfStudy: varchar("programme_of_study", { length: 120 }).notNull(),
  yearOfStudy: integer("year_of_study"),
  motivation: varchar({ length: 2000 }).notNull(),
  personalEmailConfirmed: boolean("personal_email_confirmed").notNull(),
  privacyNoticeVersion: varchar("privacy_notice_version", { length: 80 }).notNull(),
  consentAt: instant("consent_at").notNull(),
  status: applicationStatus().notNull().default("PENDING"),
  submittedAt: instant("submitted_at").notNull().defaultNow(),
  reviewedAt: instant("reviewed_at"),
  reviewedByUserId: uuid("reviewed_by_user_id").references(() => users.id, { onDelete: "restrict" }),
  reviewerNote: varchar("reviewer_note", { length: 2000 }),
  reopenReason: varchar("reopen_reason", { length: 1000 }),
  publicDecisionMessage: varchar("public_decision_message", { length: 2000 }),
  ...changes(),
}, (t) => [
  unique().on(t.cohortId, t.userId),
  index("applications_cohort_status_submitted_idx").on(t.cohortId, t.status, t.submittedAt, t.id),
  index("applications_user_submitted_idx").on(t.userId, t.submittedAt, t.id),
  index("applications_reviewer_idx").on(t.reviewedByUserId),
  check("application_study_year", sql`${t.yearOfStudy} is null or ${t.yearOfStudy} between 1 and 8`),
  check("application_personal_confirmation", sql`${t.personalEmailConfirmed}`),
]);

export const cohortEnrolments = pgTable("cohort_enrolments", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  cohortId: uuid("cohort_id").notNull().references(() => cohorts.id, { onDelete: "restrict" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  status: enrolmentStatus().notNull().default("ACTIVE"),
  enrolledAt: instant("enrolled_at").notNull().defaultNow(),
  completedAt: instant("completed_at"),
  withdrawnAt: instant("withdrawn_at"),
  leaderNote: varchar("leader_note", { length: 1000 }),
  approvedApplicationId: uuid("approved_application_id").references(() => applications.id, { onDelete: "restrict" }),
  createdByUserId: uuid("created_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  ...changes(),
}, (t) => [
  unique().on(t.cohortId, t.userId),
  index("cohort_enrolments_capacity_idx").on(t.cohortId, t.status, t.id),
  index("cohort_enrolments_user_idx").on(t.userId, t.status, t.id),
  index("cohort_enrolments_application_idx").on(t.approvedApplicationId),
  index("cohort_enrolments_creator_idx").on(t.createdByUserId),
  check("cohort_enrolment_completed", sql`(${t.status} = 'COMPLETED') = (${t.completedAt} is not null)`),
  check("cohort_enrolment_withdrawn", sql`(${t.status} = 'WITHDRAWN') = (${t.withdrawnAt} is not null)`),
]);
