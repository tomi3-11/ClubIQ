import "server-only";
import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { applications, cohortEnrolments, cohorts, semesters } from "@/server/db/schema";
import { ApiError, staleRecord } from "@/server/http/errors";
import { beforeCursor, cursorTime, timePage } from "@/server/http/pagination";
import type { cohortQuery, editCohort, editSemester, newCohort, newSemester, PageFilter, publicCohortQuery, semesterQuery, transitionCohort } from "./input";

export type Cohort = typeof cohorts.$inferSelect;
export const databaseNow = sql`statement_timestamp()`;
const visible = and(inArray(cohorts.lifecycle, ["UPCOMING", "ACTIVE", "COMPLETED"]), sql`${cohorts.publishedAt} is not null`);
const registrationOpen = sql<boolean>`(${cohorts.publishedAt} is not null
  and ${cohorts.lifecycle} in ('UPCOMING','ACTIVE') and ${cohorts.registrationEnabled}
  and ${cohorts.registrationOpensAt} <= statement_timestamp()
  and ${cohorts.registrationClosesAt} > statement_timestamp())`;

export const missingCohort = () => new ApiError("NOT_FOUND", "The cohort was not found.");
const missingSemester = () => new ApiError("NOT_FOUND", "The semester was not found.");

function publicDto(row: Cohort, open: boolean) {
  return {
    id: row.id, name: row.name, slug: row.slug, description: row.publicDescription, lifecycle: row.lifecycle,
    startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString(),
    registrationOpensAt: row.registrationOpensAt?.toISOString() ?? null,
    registrationClosesAt: row.registrationClosesAt?.toISOString() ?? null,
    registrationOpen: open,
  };
}

function adminDto(row: Cohort, open: boolean) {
  return {
    ...publicDto(row, open),
    semesterId: row.semesterId, registrationEnabled: row.registrationEnabled, capacity: row.capacity,
    publishedAt: row.publishedAt?.toISOString() ?? null, version: row.version,
  };
}

export function cohortSummary(row: Pick<Cohort, "id" | "name" | "slug" | "lifecycle">) {
  return { id: row.id, name: row.name, slug: row.slug, lifecycle: row.lifecycle };
}

const projection = {
  id: cohorts.id, cursorTime: cursorTime(cohorts.createdAt), row: cohorts, open: registrationOpen,
};

export async function listPublicCohorts(db: Database, filter: PageFilter & Omit<z.output<typeof publicCohortQuery>, "cursor">) {
  const rows = await db.select(projection).from(cohorts).where(and(
    visible, filter.lifecycle ? eq(cohorts.lifecycle, filter.lifecycle) : undefined,
    filter.registrationOpen === undefined ? undefined : eq(registrationOpen, filter.registrationOpen),
    beforeCursor(cohorts.createdAt, cohorts.id, filter.after),
  )).orderBy(desc(cohorts.createdAt), desc(cohorts.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ row, open }) => publicDto(row, open)), nextCursor };
}

export async function getPublicCohort(db: Database, slug: string) {
  const [item] = await db.select(projection).from(cohorts).where(and(eq(cohorts.slug, slug), visible));
  if (!item) throw missingCohort();
  return publicDto(item.row, item.open);
}

export async function listCohorts(db: Database, access: Access, filter: PageFilter & Omit<z.output<typeof cohortQuery>, "cursor">) {
  await access.policy().requireLeader();
  const rows = await db.select(projection).from(cohorts).where(and(
    filter.lifecycle ? eq(cohorts.lifecycle, filter.lifecycle) : undefined,
    filter.semesterId ? eq(cohorts.semesterId, filter.semesterId) : undefined,
    beforeCursor(cohorts.createdAt, cohorts.id, filter.after),
  )).orderBy(desc(cohorts.createdAt), desc(cohorts.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ row, open }) => adminDto(row, open)), nextCursor };
}

export async function getCohort(db: Database, access: Access, id: string) {
  await access.policy().requireLeader();
  const [item] = await db.select({
    ...projection,
    applications: sql<number>`(select count(*)::int from ${applications} where cohort_id = "cohorts"."id")`,
    activeEnrolments: sql<number>`(select count(*)::int from ${cohortEnrolments} where cohort_id = "cohorts"."id" and status = 'ACTIVE')`,
  }).from(cohorts).where(eq(cohorts.id, id));
  if (!item) throw missingCohort();
  return { ...adminDto(item.row, item.open), counts: { applications: item.applications, activeEnrolments: item.activeEnrolments } };
}

export async function lockCohort(tx: Transaction, id: string) {
  const [item] = await tx.select(projection).from(cohorts).where(eq(cohorts.id, id)).for("no key update");
  if (!item) throw missingCohort();
  return item.row;
}

export async function assertOpenRegistration(tx: Transaction, cohortId: string) {
  const [item] = await tx.select({ open: registrationOpen }).from(cohorts).where(eq(cohorts.id, cohortId));
  if (!item?.open) throw new ApiError("CONFLICT", "Registration is closed.");
}

export function assertOpenEnrolment(cohort: Cohort) {
  if (cohort.lifecycle !== "UPCOMING" && cohort.lifecycle !== "ACTIVE") {
    throw new ApiError("CONFLICT", "This cohort cannot accept enrolments.");
  }
}

export async function countActive(tx: Transaction, cohortId: string) {
  const [row] = await tx.select({ total: count() }).from(cohortEnrolments)
    .where(and(eq(cohortEnrolments.cohortId, cohortId), eq(cohortEnrolments.status, "ACTIVE")));
  return row.total;
}

function validateDates({ startsAt, endsAt, registrationEnabled, registrationOpensAt: opens, registrationClosesAt: closes }: {
  startsAt: Date; endsAt: Date; registrationEnabled: boolean; registrationOpensAt?: Date | null; registrationClosesAt?: Date | null;
}) {
  if (startsAt > endsAt || (opens && closes && (opens >= closes || closes > endsAt))) {
    throw new ApiError("VALIDATION_ERROR", "Check the cohort dates and registration window.");
  }
  if (Boolean(opens) !== Boolean(closes) || (registrationEnabled && !opens)) {
    throw new ApiError("VALIDATION_ERROR", "Set both opening and closing dates before enabling registration.");
  }
}

async function checkSemester(tx: Transaction, semesterId: string) {
  const [semester] = await tx.select({ id: semesters.id }).from(semesters).where(eq(semesters.id, semesterId));
  if (!semester) throw missingSemester();
}

export async function createCohort(db: Database, access: Access, input: z.output<typeof newCohort>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    await checkSemester(tx, input.semesterId);
    validateDates(input);
    const { description, ...fields } = input;
    await lockSlug(tx, "cohorts", input.slug);
    const [created] = await tx.insert(cohorts).values({ ...fields, publicDescription: description })
      .onConflictDoNothing({ target: cohorts.slug }).returning();
    if (!created) throw new ApiError("CONFLICT", "This cohort slug is already in use.");
    await recordAuditEvent(tx, { actorUserId: actor.userId, action: "cohort.create", resourceType: "cohort", resourceId: created.id, requestId });
    return adminDto(created, false);
  });
}

export async function patchCohort(db: Database, access: Access, id: string, input: z.output<typeof editCohort>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const current = await lockCohort(tx, id);
    if (current.version !== input.version) throw staleRecord();
    if (current.lifecycle === "ARCHIVED") throw new ApiError("CONFLICT", "Archived cohorts cannot be edited.");
    if (current.publishedAt && input.slug !== undefined && input.slug !== current.slug) {
      throw new ApiError("CONFLICT", "Published cohort slugs cannot change.");
    }
    if (input.semesterId) await checkSemester(tx, input.semesterId);
    validateDates({ ...current, ...input });
    if (typeof input.capacity === "number" && input.capacity < await countActive(tx, id)) {
      throw new ApiError("CONFLICT", "Capacity cannot be lower than the current active enrolment count.");
    }
    if (input.slug && input.slug !== current.slug) await lockSlug(tx, "cohorts", input.slug);
    const { description, version, ...fields } = input;
    const [row] = await tx.update(cohorts).set({
      ...fields, publicDescription: description, version: version + 1, updatedAt: databaseNow,
    }).where(eq(cohorts.id, id)).returning({ row: cohorts, open: registrationOpen });
    await recordAuditEvent(tx, { actorUserId: actor.userId, action: "cohort.edit", resourceType: "cohort", resourceId: id, requestId });
    return adminDto(row.row, row.open);
  });
}

const nextCohort = { DRAFT: "UPCOMING", UPCOMING: "ACTIVE", ACTIVE: "COMPLETED", COMPLETED: "ARCHIVED", ARCHIVED: null };

export async function moveCohort(db: Database, access: Access, id: string, input: z.output<typeof transitionCohort>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const current = await lockCohort(tx, id);
    if (current.version !== input.version) throw staleRecord();
    if (nextCohort[current.lifecycle] !== input.lifecycle) throw new ApiError("CONFLICT", "Invalid cohort lifecycle transition.");
    if (input.lifecycle === "COMPLETED") {
      await tx.update(cohortEnrolments).set({
        status: "COMPLETED", completedAt: databaseNow, updatedAt: databaseNow, version: sql`${cohortEnrolments.version} + 1`,
      }).where(and(eq(cohortEnrolments.cohortId, id), eq(cohortEnrolments.status, "ACTIVE")));
    }
    const [item] = await tx.update(cohorts).set({
      lifecycle: input.lifecycle, publishedAt: current.lifecycle === "DRAFT" ? databaseNow : current.publishedAt,
      registrationEnabled: input.lifecycle === "COMPLETED" || input.lifecycle === "ARCHIVED" ? false : undefined,
      updatedAt: databaseNow, version: current.version + 1,
    }).where(eq(cohorts.id, id)).returning({ row: cohorts, open: registrationOpen });
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "cohort.transition", resourceType: "cohort", resourceId: id,
      requestId, safeMetadata: { oldLifecycle: current.lifecycle, newLifecycle: input.lifecycle },
    });
    return adminDto(item.row, item.open);
  });
}

const nextSemester = { PLANNED: "ACTIVE", ACTIVE: "COMPLETED", COMPLETED: "ARCHIVED", ARCHIVED: null };

function semesterDto(row: typeof semesters.$inferSelect) {
  return { id: row.id, name: row.name, slug: row.slug, startDate: row.startDate, endDate: row.endDate, status: row.status, version: row.version };
}

export async function listSemesters(db: Database, access: Access, filter: PageFilter & Omit<z.output<typeof semesterQuery>, "cursor">) {
  await access.policy().requireLeader();
  const rows = await db.select({ id: semesters.id, cursorTime: cursorTime(semesters.createdAt), row: semesters }).from(semesters)
    .where(and(filter.status ? eq(semesters.status, filter.status) : undefined, beforeCursor(semesters.createdAt, semesters.id, filter.after)))
    .orderBy(desc(semesters.createdAt), desc(semesters.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ row }) => semesterDto(row)), nextCursor };
}

function validateSemesterDates(startDate: string, endDate: string) {
  if (startDate > endDate) throw new ApiError("VALIDATION_ERROR", "The semester end date must be on or after its start date.");
}

type SlugTable = "semesters" | "cohorts";

async function lockSlug(tx: Transaction, table: SlugTable, slug: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`clubiq:${table}:slug:${slug}`}, 0))`);
  const source = table === "semesters" ? semesters : cohorts;
  const [duplicate] = await tx.select({ id: source.id }).from(source).where(eq(source.slug, slug));
  if (duplicate) throw new ApiError("CONFLICT", "This slug is already in use.");
}

export async function createSemester(db: Database, access: Access, input: z.output<typeof newSemester>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    validateSemesterDates(input.startDate, input.endDate);
    await lockSlug(tx, "semesters", input.slug);
    const [created] = await tx.insert(semesters).values(input).returning();
    await recordAuditEvent(tx, { actorUserId: actor.userId, action: "semester.create", resourceType: "semester", resourceId: created.id, requestId });
    return semesterDto(created);
  });
}

export async function patchSemester(db: Database, access: Access, id: string, input: z.output<typeof editSemester>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const [current] = await tx.select().from(semesters).where(eq(semesters.id, id)).for("no key update");
    if (!current) throw missingSemester();
    if (current.version !== input.version) throw staleRecord();
    if (input.status && input.status !== current.status && input.status !== nextSemester[current.status]) {
      throw new ApiError("CONFLICT", "Invalid semester status transition.");
    }
    if (input.slug && input.slug !== current.slug) await lockSlug(tx, "semesters", input.slug);
    validateSemesterDates(input.startDate ?? current.startDate, input.endDate ?? current.endDate);
    const [updated] = await tx.update(semesters).set({ ...input, version: input.version + 1, updatedAt: databaseNow })
      .where(eq(semesters.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "semester.edit", resourceType: "semester", resourceId: id,
      requestId, safeMetadata: { oldStatus: current.status, newStatus: updated.status },
    });
    return semesterDto(updated);
  });
}
