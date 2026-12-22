import { z } from "zod";
import { applicationStatus, cohortLifecycle, enrolmentStatus, semesterStatus } from "@/server/db/schema";
import { pageQuery } from "@/server/http/pagination";

export const version = z.number().int().positive().max(2_147_483_646);
export const slug = z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const name = z.string().trim().min(2).max(120);
const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const semesterShape = { name, slug, startDate: z.iso.date(), endDate: z.iso.date() };

export const newSemester = z.strictObject(semesterShape);
export const editSemester = newSemester.partial().extend({ status: z.enum(semesterStatus.enumValues).optional(), version });
export const semesterQuery = z.strictObject({ ...pageQuery, status: z.enum(semesterStatus.enumValues).optional() });

const cohortShape = {
  semesterId: z.uuid(), name, slug, description: z.string().trim().min(1).max(4000),
  registrationEnabled: z.boolean(), registrationOpensAt: instant.nullable().optional(), registrationClosesAt: instant.nullable().optional(),
  startsAt: instant, endsAt: instant, capacity: z.number().int().positive().max(2_147_483_647).nullable().optional(),
};
export const newCohort = z.strictObject(cohortShape);
export const editCohort = newCohort.partial().extend({ version });
export const transitionCohort = z.strictObject({ lifecycle: z.enum(cohortLifecycle.enumValues), version });
export const cohortQuery = z.strictObject({
  ...pageQuery, lifecycle: z.enum(cohortLifecycle.enumValues).optional(), semesterId: z.uuid().optional(),
});
export const publicCohortQuery = z.strictObject({
  ...pageQuery, lifecycle: z.enum(["UPCOMING", "ACTIVE", "COMPLETED"]).optional(),
  registrationOpen: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
});

export const newApplication = z.strictObject({
  fullName: z.string().trim().min(2).max(100), programmeOfStudy: z.string().trim().min(2).max(120),
  yearOfStudy: z.number().int().min(1).max(8).optional(),
  motivation: z.string().trim().min(20).max(2000),
  personalEmailConfirmed: z.literal(true), privacyNoticeVersion: z.string().trim().min(1).max(80),
});
export const editApplication = newApplication.partial().extend({
  version, yearOfStudy: newApplication.shape.yearOfStudy.nullable(),
});
export const applicationDecision = z.strictObject({
  decision: z.enum(["APPROVE", "REJECT"]), version,
  reviewerNote: z.string().trim().min(1).max(2000).optional(),
  publicDecisionMessage: z.string().trim().min(1).max(2000).optional(),
});
const reason = z.string().trim().min(1).max(1000);
export const reopenApplication = z.strictObject({ version, reason });
export const applicationQuery = z.strictObject({ ...pageQuery, status: z.enum(applicationStatus.enumValues).optional() });
export const reviewQuery = applicationQuery.extend({ search: z.string().trim().min(1).max(120).optional() });
export const directEnrolment = z.strictObject({ userId: z.uuid(), note: reason.optional() });
export const editEnrolment = z.strictObject({ status: z.enum(enrolmentStatus.enumValues), version, reason });
export const enrolmentQuery = z.strictObject({ ...pageQuery, status: z.enum(enrolmentStatus.enumValues).optional() });

export type PageFilter = { limit: number; after?: { time: string; id: string } };
