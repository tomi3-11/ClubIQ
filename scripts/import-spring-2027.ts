import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { z } from "zod";
import * as s from "../src/server/db/schema";
import { editRevision } from "../src/server/modules/curriculum/input";
import { eatDateTimeValue } from "../src/shared/eat-datetime";
import { springIntake as intake } from "../src/shared/programme";
import {
  dsaCriteria, dsaSubmission, dsaWeeks, finalDsaReflection, studioPhases, studioRubrics, studioWeeklyCriteria, studioWeeks,
} from "./spring-2027-curriculum";

const localDatabase = "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq";
const importAction = "programme.spring_2027_import";
const now = new Date();

function addDays(date: string, days: number) {
  const instant = new Date(date);
  instant.setUTCDate(instant.getUTCDate() + days);
  return instant.toISOString().slice(0, 10);
}

function atEat(date: string, time: string) {
  const iso = eatDateTimeValue(`${date}T${time}`);
  if (!iso) throw new Error("Invalid programme timetable.");
  return new Date(iso);
}

const studio = studioWeeks.map((week, index) => {
  const weekNumber = index + 1;
  const gate = weekNumber === 8 || weekNumber === 12 ? studioRubrics[weekNumber] : undefined;
  return {
    ...week, weekNumber, phase: studioPhases[index < 8 ? 0 : index < 11 ? 1 : 2],
    milestone: "milestone" in week ? week.milestone : undefined,
    description: [
      `Studio activity\n${week.activity}`,
      `Expected deliverables\n${week.deliverables}`,
      `Assessment\n${week.assessment}`,
      ...(gate ? [`${gate.title}\n${gate.criteria.map(({ title, maxPoints, description }) =>
        `${title} (${maxPoints} points). ${description}`).join("\n")}\n${gate.conditions}`] : []),
    ].join("\n\n"),
  };
});

const dsa = dsaWeeks.map((week, index) => {
  const challenge = "challenge" in week ? week.challenge : undefined;
  return {
    ...week, weekNumber: index + 1, phase: undefined, challenge,
    milestone: "milestone" in week ? week.milestone : undefined,
    description: [
      `Guided problem · CTCI ${week.guided}\n${week.focus}`,
      `Backup problem · CTCI ${week.backup}\n${week.backupFocus}`,
      `Core take-home work\n${week.core.map((item) => /^\d+\.\d+ /.test(item) ? `CTCI ${item}` : item).join("\n")}`,
      ...(challenge ? [`Optional challenge\nCTCI ${challenge}`] : [`Final reflection\n${finalDsaReflection}`]),
      `Critical thinking\n${week.question}`,
    ].join("\n\n"),
  };
});

const programme = [
  { ...intake.studio, curriculum: studio, duration: 120,
    context: ["Plan about 4–6 hours of independent and team work each week.",
      "Link evidence by Friday at 6:00 p.m. EAT and add an individual reflection of 100–150 words.",
      "Week 8 reviews the deployed practice application. Week 12 reviews the evidence, technical approach and next validation step for a project idea."] },
  { ...intake.dsa, curriculum: dsa, duration: 60,
    context: ["Plan about 2–3 hours of independent work each week. Submit the core work by Tuesday at 8:00 p.m. EAT.",
      "CTCI numbers refer to Cracking the Coding Interview, the programme’s primary resource.",
      "Clarify assumptions, propose a correct baseline, compare improvements, implement, test and explain complexity."] },
];

type Db = ReturnType<typeof drizzle>;
type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Assignment = typeof s.assignmentRevisions.$inferInsert;

function document(paragraphs: readonly string[]): Assignment["instructionsJson"] {
  return { type: "doc", content: paragraphs.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) };
}

async function publishWork(tx: Transaction, sessionId: string, title: string, releaseAt: Date, dueAt: Date,
  instructions: readonly string[], rubric: NonNullable<Assignment["rubricJson"]>) {
  const assignmentId = randomUUID();
  const revisionId = randomUUID();
  await tx.insert(s.assignments).values({
    id: assignmentId, sessionId, title, lifecycle: "PUBLISHED", publishAt: releaseAt, dueAt,
  });
  await tx.insert(s.assignmentRevisions).values({
    id: revisionId, assignmentId, title, revisionNumber: 1, kind: "REPORT", state: "PUBLISHED", publishedAt: now,
    instructionsJson: document(instructions), rubricJson: rubric, requiredDeliverables: ["text"],
    maxScore: rubric.criteria.reduce((points, entry) => points + (entry.maxPoints ?? 0), 0),
  });
  await tx.update(s.assignments).set({ currentRevisionId: revisionId }).where(eq(s.assignments.id, assignmentId));
}

async function draftCode(tx: Transaction, sessionId: string) {
  const assignmentId = randomUUID();
  const revisionId = randomUUID();
  const title = "Practice · Workshop check-ins";
  await tx.insert(s.assignments).values({ id: assignmentId, sessionId, title });
  await tx.insert(s.assignmentRevisions).values({
    id: revisionId, assignmentId, revisionNumber: 1, title, kind: "CODE", maxScore: 10,
    instructionsJson: document([
      "A workshop stores a space-separated list of check-in codes. Print the number of distinct codes that appear exactly once.",
      "Read a line containing N, followed by a line containing exactly N case-sensitive ASCII alphanumeric codes, each 1–16 characters. N is between 0 and 5000. When N is 0, the second line is empty.",
      "Print a single nonnegative integer. For input 5 followed by A B A C D, print 3.",
    ]),
    requiredDeliverables: ["code"], allowedLanguages: ["javascript", "python", "cpp"],
  });
  await tx.insert(s.evaluationTestCases).values([
    { revisionId, position: 1, visibility: "SAMPLE", label: "Repeated check-in", weight: 1, input: "5\nA B A C D\n", expectedOutput: "3\n" },
    { revisionId, position: 2, visibility: "SAMPLE", label: "No check-ins", weight: 1, input: "0\n\n", expectedOutput: "0\n" },
    { revisionId, position: 3, visibility: "HIDDEN", weight: 2, input: "6\na A a B B C\n", expectedOutput: "2\n" },
    { revisionId, position: 4, visibility: "HIDDEN", weight: 2, input: "6\nN N W W H H\n", expectedOutput: "0\n" },
  ]);
}

async function loadProgramme(tx: Transaction, cohortId: string, authorId: string) {
  for (const track of programme) {
    const [existing] = await tx.select({ id: s.tracks.id, archivedAt: s.tracks.archivedAt })
      .from(s.tracks).where(eq(s.tracks.slug, track.track)).for("share");
    if (!existing || existing.archivedAt) throw new Error(`The ${track.track} track must exist and be active.`);
    const roadmapId = randomUUID();
    const revisionId = randomUUID();
    const pinId = randomUUID();
    await tx.insert(s.roadmaps).values({ id: roadmapId, trackId: existing.id, slug: track.roadmap, title: track.title, summary: track.description });
    const { weeks } = editRevision.parse({
      version: 1, title: track.title, summary: track.description, prerequisites: track.context,
      weeks: track.curriculum.map(({ title, phase, weekNumber, objectives, milestone, description }) => ({
        title, phase, weekNumber, objectives, milestone, resources: [],
        templates: [{ position: 1, title, description, objectives, suggestedWeekday: track.weekday, suggestedDurationMinutes: track.duration }],
      })),
    });
    if (weeks.length !== track.weeks) throw new Error(`Unexpected week count for ${track.title}.`);
    await tx.insert(s.roadmapRevisions).values({
      id: revisionId, roadmapId, revisionNumber: 1, title: track.title, summary: track.description,
      prerequisites: track.context, status: "PUBLISHED", publishedAt: now, publishedByUserId: authorId,
    });
    await tx.update(s.roadmaps).set({ currentPublicRevisionId: revisionId }).where(eq(s.roadmaps.id, roadmapId));
    await tx.insert(s.cohortRoadmaps).values({ id: pinId, cohortId, trackId: existing.id, roadmapId, revisionId, assignedByUserId: authorId });
    for (const { templates, ...week } of weeks) {
      const weekId = randomUUID();
      const templateId = randomUUID();
      const sessionId = randomUUID();
      const [template] = templates;
      const date = addDays(track.startsOn, (week.weekNumber - 1) * 7);
      const startsAt = atEat(date, track.from);
      const friday = track.track === intake.studio.track;
      await tx.insert(s.roadmapWeeks).values({ ...week, id: weekId, revisionId });
      await tx.insert(s.roadmapSessionTemplates).values({ ...template, id: templateId, weekId });
      await tx.insert(s.clubSessions).values({
        id: sessionId, cohortRoadmapId: pinId, weekId, templateId, revisionId, title: week.title, description: template.description,
        startsAt, endsAt: atEat(date, track.to), visibility: "PUBLISHED", status: "PLANNED",
      });
      const dueAt = friday ? atEat(date, "18:00") : atEat(addDays(date, 6), "20:00");
      await publishWork(tx, sessionId, `Week ${week.weekNumber} · ${week.title}`, startsAt, dueAt,
        [template.description, friday ? "Link your weekly evidence and add a 100–150 word individual reflection with your contribution, reasoning, feedback and next practice target." : dsaSubmission],
        { criteria: friday ? studioWeeklyCriteria : dsaCriteria });
      if (friday && (week.weekNumber === 8 || week.weekNumber === 12)) {
        const gate = studioRubrics[week.weekNumber];
        await publishWork(tx, sessionId, gate.title, startsAt, dueAt, [template.description, gate.conditions], { criteria: [...gate.criteria] });
      }
      if (!friday && week.weekNumber === 1) await draftCode(tx, sessionId);
    }
  }
}

async function run() {
  const [mode, author] = process.argv.slice(2);
  const testLeader = mode === "--local-test-leader";
  if (process.env.NODE_ENV === "production" || (!testLeader && (mode !== "--local" || !z.uuid().safeParse(author).success))) {
    throw new Error("Run with --local-test-leader or with --local and an active leader UUID. This import is local-only.");
  }
  const target = testLeader ? new URL(localDatabase) : URL.parse(process.env.PROGRAMME_DATABASE_URL ?? "");
  if (!target || !["postgres:", "postgresql:"].includes(target.protocol) ||
      !["127.0.0.1", "localhost", "[::1]"].includes(target.hostname)) {
    throw new Error("PROGRAMME_DATABASE_URL must point to a loopback database.");
  }
  const pool = new Pool({ connectionString: target.href, connectionTimeoutMillis: 5_000 });
  try {
    const db = drizzle(pool);
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`clubiq:cohorts:slug:${intake.slug}`}, 0))`);
      const [existing] = await tx.select({ id: s.cohorts.id }).from(s.cohorts).where(eq(s.cohorts.slug, intake.slug));
      if (existing) {
        const [receipt] = await tx.select({ id: s.auditEvents.id }).from(s.auditEvents).where(and(
          eq(s.auditEvents.resourceId, existing.id), eq(s.auditEvents.action, importAction),
        ));
        if (!receipt) throw new Error("A cohort already uses the Spring 2027 slug. Review it before importing.");
        return "Spring 2027 was already imported.";
      }
      const [leader] = await tx.select({ id: s.users.id, disabled: s.users.disabledAt }).from(s.users)
        .innerJoin(s.clubMemberships, eq(s.clubMemberships.userId, s.users.id))
        .where(and(testLeader ? eq(s.users.email, "leader@clubiq.example.test") : eq(s.users.id, author),
          eq(s.clubMemberships.role, "LEADER"), eq(s.clubMemberships.status, "ACTIVE"))).for("share");
      if (!leader || leader.disabled) throw new Error("An active leader is required to attribute the import.");
      const cohortId = randomUUID();
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`clubiq:semesters:slug:${intake.slug}`}, 0))`);
      const [semester] = await tx.insert(s.semesters).values({
        name: intake.name, slug: intake.slug, startDate: intake.startsOn, endDate: intake.endsOn,
      }).onConflictDoNothing({ target: s.semesters.slug }).returning({ id: s.semesters.id });
      if (!semester) throw new Error("A semester already uses the Spring 2027 slug. Review it before importing.");
      await tx.insert(s.cohorts).values({
        id: cohortId, semesterId: semester.id, slug: intake.slug, name: "Spring 2027 cohort",
        publicDescription: "Two complementary tracks pair engineering practice and project discovery with algorithmic reasoning and technical interview preparation.",
        startsAt: atEat(intake.studio.startsOn, intake.studio.from), endsAt: atEat(intake.endsOn, intake.studio.to),
        lifecycle: "UPCOMING", publishedAt: now, registrationEnabled: false,
      });
      await loadProgramme(tx, cohortId, leader.id);
      await tx.insert(s.auditEvents).values({
        actorUserId: leader.id, action: importAction, resourceType: "cohort", resourceId: cohortId, requestId: randomUUID(),
      });
      return "Imported Spring 2027 with 22 sessions, 24 published assignments and one code draft. Registration has no configured window.";
    });
    console.log(result);
  } finally {
    await pool.end();
  }
}

try {
  await run();
} catch (error) {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  if (error instanceof z.ZodError) console.error("Invalid curriculum content", error.issues.map(({ path, message }) => ({ path, message })));
  else if (cause && typeof cause === "object" && "code" in cause) {
    console.error("Programme import failed.", cause.code, "constraint" in cause ? cause.constraint : "");
  } else console.error(error instanceof Error ? error.message : "Programme import failed.");
  process.exitCode = 1;
}
