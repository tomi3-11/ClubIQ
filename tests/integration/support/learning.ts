import { randomUUID as id } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Database } from "@/server/db";
import * as s from "@/server/db/schema";
import { bootstrapLeader } from "@/server/modules/members/service";
import { testIdentity } from "./database";

export async function learningFixture(db: Database) {
  const [leader, student, peer, outsider] = await Promise.all(Array.from({ length: 4 }, () => testIdentity(db)));
  await bootstrapLeader(db, leader.user.id, id());
  await db.insert(s.clubMemberships).values([student, peer, outsider].map(({ user }) => ({ userId: user.id, changedByUserId: leader.user.id })));
  const [semester] = await db.insert(s.semesters).values({
    name: "West Semester", slug: "west-semester", startDate: "2027-01-01", endDate: "2027-04-01",
  }).returning();
  const [created] = await db.insert(s.cohorts).values({
    semesterId: semester.id, name: "West Cohort", slug: "west-cohort", publicDescription: "A cohort",
    lifecycle: "ACTIVE", publishedAt: new Date(), registrationOpensAt: new Date("2027-01-01"),
    registrationClosesAt: new Date("2027-01-03"), startsAt: new Date("2027-01-04"), endsAt: new Date("2027-04-01"),
  }).returning();
  const cohort = created.id;
  await db.insert(s.cohortEnrolments).values([student, peer].map(({ user }) => ({
    userId: user.id, cohortId: cohort, createdByUserId: leader.user.id,
  })));
  const [track] = await db.select().from(s.tracks).where(eq(s.tracks.slug, "app-factory"));
  const [roadmap] = await db.insert(s.roadmaps).values({ trackId: track.id, slug: "work-roadmap", title: "Assignments", summary: "Work" }).returning();
  const [revision] = await db.insert(s.roadmapRevisions).values({
    roadmapId: roadmap.id, status: "PUBLISHED", revisionNumber: 1, title: "Assignments", summary: "Work",
    publishedAt: new Date(), publishedByUserId: leader.user.id,
  }).returning();
  const [week] = await db.insert(s.roadmapWeeks).values({ revisionId: revision.id, weekNumber: 1, title: "Week one", objectives: [], resources: [] }).returning();
  const [pin] = await db.insert(s.cohortRoadmaps).values({
    cohortId: cohort, trackId: track.id, roadmapId: roadmap.id, revisionId: revision.id, assignedByUserId: leader.user.id,
  }).returning();
  const [meeting] = await db.insert(s.clubSessions).values({
    cohortRoadmapId: pin.id, revisionId: revision.id, weekId: week.id, title: "Meeting", description: "Week one",
    startsAt: new Date("2027-01-08T09:00Z"), endsAt: new Date("2027-01-08T10:00Z"), visibility: "PUBLISHED",
  }).returning();
  const session = meeting.id;
  return { leader, student, peer, outsider, cohort, session };
}
