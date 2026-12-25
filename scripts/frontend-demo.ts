import { randomBytes, randomUUID } from "node:crypto";
import { chmod, mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { and, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { sessionCookie } from "../src/server/auth/config";
import * as schema from "../src/server/db/schema";

const origin = "http://localhost:3000";
const database = "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq";
const directory = ".clubiq-demo";
const noticeVersion = "local-demo";
const cohortSlug = "software-studio-demo";
const identities = {
  regular: { email: "regular@clubiq.example.test", name: "Alex Applicant" },
  member: { email: "member@clubiq.example.test", name: "Morgan Member" },
  leader: { email: "leader@clubiq.example.test", name: "Jordan Leader" },
} as const;

if (process.env.NODE_ENV === "production") throw new Error("The frontend demo initializer is for local development.");

const pool = new Pool({ connectionString: database, connectionTimeoutMillis: 5_000 });
const db = drizzle(pool);
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
const now = new Date();
const daysFromNow = (days: number) => new Date(now.getTime() + days * 86_400_000);
const date = (days: number) => daysFromNow(days).toISOString().slice(0, 10);
const document = (text: string): typeof schema.reportRevisions.$inferInsert["contentJson"] => ({
  type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

async function seed(tx: Transaction) {
  const { users, clubMemberships, semesters, cohorts, cohortEnrolments, tracks, roadmaps, roadmapRevisions, roadmapWeeks,
    roadmapSessionTemplates, cohortRoadmaps, clubSessions, assignments, assignmentRevisions, evaluationTestCases,
    submissions, submissionReviews, reports, reportRevisions, attendance, applications, partners, contracts, auditEvents } = schema;

  const regularId = randomUUID();
  const memberId = randomUUID();
  const leaderId = randomUUID();
  const semesterId = randomUUID();
  const cohortId = randomUUID();
  const historyId = randomUUID();
  await tx.insert(users).values([
    { id: regularId, ...identities.regular, emailVerified: now },
    { id: memberId, ...identities.member, emailVerified: now },
    { id: leaderId, ...identities.leader, emailVerified: now },
  ]);
  await tx.insert(clubMemberships).values([
    { userId: leaderId, role: "LEADER", changedByUserId: leaderId },
    { userId: memberId, role: "MEMBER", changedByUserId: leaderId },
  ]);
  await tx.insert(semesters).values({
    id: semesterId, slug: "demo-studio-term", name: "Software Studio Term", status: "ACTIVE", startDate: date(-35), endDate: date(75),
  });
  await tx.insert(cohorts).values([
    { id: cohortId, semesterId, slug: cohortSlug, name: "Software Studio", lifecycle: "ACTIVE",
      publicDescription: "Practise algorithms and build a small software project with your cohort.",
      publishedAt: now, registrationOpensAt: daysFromNow(-7), registrationClosesAt: daysFromNow(14),
      startsAt: daysFromNow(-10), endsAt: daysFromNow(56), capacity: 32 },
    { semesterId, slug: "summer-studio-demo", name: "Next Studio Intake", lifecycle: "UPCOMING",
      publicDescription: "The next intake for the software studio.",
      publishedAt: now, registrationOpensAt: daysFromNow(-1), registrationClosesAt: daysFromNow(25),
      startsAt: daysFromNow(30), endsAt: daysFromNow(75), capacity: 24 },
    { id: historyId, semesterId, slug: "foundations-demo", name: "Studio Foundations", lifecycle: "COMPLETED",
      publicDescription: "A completed practice cohort.",
      publishedAt: daysFromNow(-33), registrationOpensAt: daysFromNow(-33), registrationClosesAt: daysFromNow(-28),
      startsAt: daysFromNow(-27), endsAt: daysFromNow(-12) },
  ]);
  await tx.insert(cohortEnrolments).values([
    { cohortId, userId: memberId, createdByUserId: leaderId },
    { cohortId: historyId, userId: memberId, createdByUserId: leaderId,
      status: "COMPLETED", enrolledAt: daysFromNow(-28), completedAt: daysFromNow(-12) },
  ]);

  const programme = [
    { slug: "leetcode", name: "LeetCode", title: "Algorithm practice", summary: "Learn to explain and test your approach to common problems.",
      weeks: ["Arrays and invariants", "Searching and counting", "Compare solutions"],
      session: "Searching and counting lab", location: "Studio lab", offset: 3, status: "PLANNED" },
    { slug: "app-factory", name: "App Factory", title: "Build a team project", summary: "Plan a small project and iterate using peer feedback.",
      weeks: ["Problem framing", "Prototype and test", "Present the project"],
      session: "Prototype review", location: "Studio workshop", offset: -3, status: "COMPLETED" },
  ] as const;
  const sessionIds = [];
  for (const [index, item] of programme.entries()) {
    const roadmapId = randomUUID();
    const revisionId = randomUUID();
    const pinId = randomUUID();
    const sessionId = randomUUID();
    const templateId = randomUUID();
    const weeks = item.weeks.map((title, weekIndex) => ({
      id: randomUUID(), revisionId, weekNumber: weekIndex + 1, title,
      objectives: ["Describe the approach.", "Record one question for peer review."],
      milestone: weekIndex === 2 ? "Present and reflect" : null, resources: [],
    }));
    await tx.insert(tracks).values({ slug: item.slug, name: item.name, description: item.summary, sortOrder: index })
      .onConflictDoNothing({ target: tracks.slug });
    const [{ id: trackId }] = await tx.select({ id: tracks.id }).from(tracks).where(eq(tracks.slug, item.slug));
    await tx.insert(roadmaps).values({ id: roadmapId, trackId, slug: `${item.slug}-demo`, title: item.title, summary: item.summary });
    await tx.insert(roadmapRevisions).values({
      id: revisionId, roadmapId, revisionNumber: 1, title: item.title, summary: item.summary, status: "PUBLISHED",
      publishedAt: daysFromNow(-10), publishedByUserId: leaderId,
    });
    await tx.update(roadmaps).set({ currentPublicRevisionId: revisionId }).where(eq(roadmaps.id, roadmapId));
    await tx.insert(roadmapWeeks).values(weeks);
    await tx.insert(roadmapSessionTemplates).values({
      id: templateId, weekId: weeks[1].id, position: 1, title: item.session, description: item.summary,
      objectives: ["Share an example.", "Discuss your reasoning."],
    });
    await tx.insert(cohortRoadmaps).values({ id: pinId, cohortId, trackId, roadmapId, revisionId, assignedByUserId: leaderId });
    await tx.insert(clubSessions).values({
      id: sessionId, cohortRoadmapId: pinId, weekId: weeks[1].id, revisionId, templateId, title: item.session,
      description: item.summary, startsAt: daysFromNow(item.offset), endsAt: daysFromNow(item.offset + 1 / 24),
      location: item.location, status: item.status, visibility: "PUBLISHED",
    });
    sessionIds.push(sessionId);
  }
  const [codingSession, projectSession] = sessionIds;

  const work = [
    { title: "Count distinct values", kind: "CODE", sessionId: codingSession, deliverables: ["code"],
      instructions: "Read a line of integers and print the number of distinct values." },
    { title: "Prototype review notes", kind: "REPORT", sessionId: projectSession, deliverables: ["text"],
      instructions: "Explain a change you made after receiving feedback and describe how you tested it." },
    { title: "Project handoff", kind: "PROJECT", sessionId: projectSession, deliverables: ["text", "repository", "pdf"],
      instructions: "Summarize your project decisions, link the repository and attach the PDF handoff." },
  ] satisfies Array<{ title: string; kind: typeof schema.assignmentRevisions.$inferInsert["kind"]; sessionId: string;
    deliverables: typeof schema.assignmentRevisions.$inferInsert["requiredDeliverables"]; instructions: string }>;
  for (const item of work) {
    const assignmentId = randomUUID();
    const revisionId = randomUUID();
    await tx.insert(assignments).values({
      id: assignmentId, title: item.title, sessionId: item.sessionId, lifecycle: "PUBLISHED",
      publishAt: daysFromNow(-8), dueAt: daysFromNow(12), maxAttempts: 3,
    });
    await tx.insert(assignmentRevisions).values({
      id: revisionId, assignmentId, title: item.title, kind: item.kind, state: "PUBLISHED", revisionNumber: 1,
      instructionsJson: document(item.instructions), requiredDeliverables: item.deliverables, maxScore: 20, publishedAt: daysFromNow(-8),
      rubricJson: { criteria: [{ title: "Reasoning", description: "Explains the approach and verifies its result.", maxPoints: 20 }] },
      ...(item.kind === "CODE" ? { allowedLanguages: ["javascript", "python"],
        starterSources: { javascript: "// Write your solution here.", python: "# Write your solution here." },
        publicExamples: [{ input: "1 1 2", expectedOutput: "2", label: "Repeated values" }] } : {}),
    });
    await tx.update(assignments).set({ currentRevisionId: revisionId }).where(eq(assignments.id, assignmentId));
    if (item.kind === "CODE") {
      await tx.insert(evaluationTestCases).values([
        { revisionId, position: 1, visibility: "SAMPLE", input: "1 1 2", expectedOutput: "2", weight: 1, label: "Repeated values" },
        { revisionId, position: 2, visibility: "HIDDEN", input: "6 5 4 6 5", expectedOutput: "3", weight: 1 },
      ]);
    }
    if (item.kind === "REPORT") {
      const submissionId = randomUUID();
      const feedback = "Explains how teammate feedback changed the prototype and how the new flow was tested.";
      await tx.insert(submissions).values({
        id: submissionId, assignmentId, revisionId, userId: memberId, attemptNumber: 1, status: "GRADED",
        writtenResponse: "We replaced a confusing label and repeated the walkthrough with the team.",
        submittedAt: daysFromNow(-2), gradedAt: daysFromNow(-1), finalScore: 18, feedback,
      });
      await tx.insert(submissionReviews).values({ submissionId, reviewerUserId: leaderId, score: 18, feedback });
    }
  }

  const reportId = randomUUID();
  const reportRevisionId = randomUUID();
  const summary = "Notes from the team’s practice review and the next work to complete.";
  await tx.insert(reports).values({ id: reportId, sessionId: projectSession, cohortId, semesterId,
    authorUserId: leaderId, kind: "SESSION", visibility: "COHORT" });
  await tx.insert(reportRevisions).values([
    { id: reportRevisionId, reportId, revisionNumber: 1, title: "Prototype review recap", summary,
      contentJson: document("Each team shared one prototype decision and how they tested it. Bring one question to the next lab."),
      authoredByUserId: leaderId, publishedAt: daysFromNow(-2), state: "PUBLISHED" },
    { reportId, revisionNumber: 2, title: "Prototype review follow-up", summary,
      contentJson: document("Record the next change and who will test it."), authoredByUserId: leaderId },
  ]);
  await tx.update(reports).set({ currentPublishedRevisionId: reportRevisionId }).where(eq(reports.id, reportId));
  await tx.insert(attendance).values({ sessionId: projectSession, userId: memberId,
    status: "PRESENT", recordedByUserId: leaderId });

  const queue = Array.from({ length: 22 }, (_, index) => ({
    id: randomUUID(), email: `applicant-${index + 1}@clubiq.example.test`, name: `Studio Applicant ${index + 1}`, emailVerified: now,
  }));
  await tx.insert(users).values(queue);
  await tx.insert(applications).values([{ id: regularId, ...identities.regular }, ...queue].map((applicant) => ({
    cohortId, userId: applicant.id, emailSnapshot: applicant.email, fullName: applicant.name,
    programmeOfStudy: "Software Engineering", yearOfStudy: 2,
    motivation: "I would like to practise building and documenting a project with my peers.",
    personalEmailConfirmed: true, privacyNoticeVersion: noticeVersion, consentAt: daysFromNow(-1), submittedAt: daysFromNow(-1),
  })));
  const partnerId = randomUUID();
  await tx.insert(partners).values({
    id: partnerId, name: "Workshop Library", status: "ACTIVE", organisationType: "Fictional community organisation",
  });
  await tx.insert(contracts).values({
    partnerId, title: "Workshop room agreement", status: "ACTIVE", ownerUserId: leaderId, effectiveOn: date(-3), expiresOn: date(40),
  });
  await tx.insert(auditEvents).values({
    actorUserId: leaderId, action: "demo.seed", resourceType: "cohort", resourceId: cohortId, requestId: randomUUID(),
  });
}

// Keep existing demo drafts untouched. This dedicated exercise has a published
// review and a follow-up submission that a demo leader can grade.
async function seedCodeReview(tx: Transaction) {
  const { assignments, assignmentRevisions, clubSessions, cohortRoadmaps, cohorts, submissions, submissionReviews, users } = schema;
  const title = "Find the first duplicate";
  const exercises = await tx.select({ sessionId: assignments.sessionId, title: assignments.title })
    .from(assignments).innerJoin(clubSessions, eq(assignments.sessionId, clubSessions.id))
    .innerJoin(cohortRoadmaps, eq(clubSessions.cohortRoadmapId, cohortRoadmaps.id))
    .innerJoin(cohorts, eq(cohortRoadmaps.cohortId, cohorts.id))
    .where(and(eq(cohorts.slug, cohortSlug), inArray(assignments.title, ["Count distinct values", title])));
  if (!exercises.length || exercises.some(item => item.title === title)) return;
  const [member] = await tx.select({ id: users.id }).from(users).where(eq(users.email, identities.member.email));
  const [leader] = await tx.select({ id: users.id, name: users.name }).from(users).where(eq(users.email, identities.leader.email));
  if (!member || !leader) throw new Error("Missing local demo accounts.");
  const [work] = await tx.insert(assignments).values({
    sessionId: exercises[0].sessionId, title, lifecycle: "PUBLISHED", publishAt: daysFromNow(-5),
  }).returning();
  const [revision] = await tx.insert(assignmentRevisions).values({
    assignmentId: work.id, title, kind: "CODE", state: "PUBLISHED", revisionNumber: 1, publishedAt: daysFromNow(-5),
    instructionsJson: document("Write a function that returns the first integer encountered twice as you scan an array from left to right. Return null if every value is unique. Aim for a single pass."),
    requiredDeliverables: ["code"], maxScore: 20, allowedLanguages: ["javascript"],
    starterSources: { javascript: "function firstDuplicate(values) {\n  // Write your solution here.\n}" },
    publicExamples: [{ label: "Two repeated values", input: "[4, 2, 3, 2, 4]", expectedOutput: "2" }],
    rubricJson: { criteria: [
      { title: "Correctness", description: "Returns the first repeat and handles empty or distinct inputs.", maxPoints: 12 },
      { title: "Efficiency", description: "Uses a single pass with efficient lookups.", maxPoints: 8 },
    ] },
  }).returning();
  await tx.update(assignments).set({ currentRevisionId: revision.id }).where(eq(assignments.id, work.id));
  const sourceCode = [
    "function firstDuplicate(values) {",
    "  const seen = [];",
    "",
    "  for (const value of values) {",
    "    if (seen.includes(value)) return value;",
    "    seen.push(value);",
    "  }",
    "",
    "  return null;",
    "}",
  ].join("\n");
  const reviewedAt = daysFromNow(-1);
  const feedback = "Your function returns the first repeated value in the right order. The early return makes the loop easy to follow.\n\nTry an empty array, all unique values and a repeated zero. Then compare the lookup cost of an array and a Set as the input grows.";
  const attempt = { assignmentId: work.id, revisionId: revision.id, userId: member.id, language: "javascript" as const };
  const [first] = await tx.insert(submissions).values({
    ...attempt, sourceCode, attemptNumber: 1, status: "GRADED", finalScore: 16, feedback,
    createdAt: daysFromNow(-3), submittedAt: daysFromNow(-2), updatedAt: reviewedAt, gradedAt: reviewedAt,
  }).returning();
  await tx.insert(submissionReviews).values({
    submissionId: first.id, reviewerUserId: leader.id, reviewerName: leader.name, createdAt: reviewedAt,
    score: 16, feedback, lineComments: [
      { line: 5, comment: "An array lookup scans the values again on every pass. Try a Set with has() and add() to keep the overall work linear on average." },
      { line: 9, comment: "Good choice of null here. Zero can be a valid duplicate, so it needs to be distinct from the no-match case." },
    ],
  });
  await tx.insert(submissions).values({
    ...attempt, attemptNumber: 2, status: "REVIEW_PENDING", submittedAt: now,
    sourceCode: sourceCode.replace("[]", "new Set()").replace("seen.includes", "seen.has").replace("seen.push", "seen.add"),
  });
}

async function createCredentials() {
  await mkdir(directory, { mode: 0o700, recursive: true });
  await chmod(directory, 0o700);
  const states = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(887233)`);
    const [existing] = await tx.select({ id: schema.cohorts.id }).from(schema.cohorts).where(eq(schema.cohorts.slug, cohortSlug));
    if (!existing) await seed(tx);
    await seedCodeReview(tx);
    const sessions = Object.entries(identities);
    const people = await tx.select({ id: schema.users.id, email: schema.users.email }).from(schema.users)
      .where(inArray(schema.users.email, sessions.map(([, user]) => user.email)));
    const expires = daysFromNow(7);
    const cookie = sessionCookie(origin);
    const state = sessions.map(([role, user]) => {
      const person = people.find(({ email }) => user.email === email);
      if (!person) throw new Error(`The demo ${role} identity was not found.`);
      const value = randomBytes(32).toString("hex");
      return { role, userId: person.id, sessionToken: value, expires, email: user.email, storageState: {
        cookies: [{ ...cookie.options, name: cookie.name, value, domain: new URL(origin).hostname,
          expires: Math.floor(expires.getTime() / 1000), sameSite: "Lax" }],
        origins: [],
      } };
    });
    await tx.insert(schema.sessions).values(state.map(({ userId, sessionToken, expires }) => ({ userId, sessionToken, expires })));
    return state;
  });
  for (const { role, email, storageState } of states) {
    const path = join(directory, `${role}.json`);
    const temporary = join(directory, `${randomUUID()}.tmp`);
    await writeFile(temporary, JSON.stringify(storageState), { flag: "wx", mode: 0o600 });
    await rename(temporary, path);
    console.log(`${email} → ${path}`);
  }
}

try {
  if (process.argv.includes("--reviews-only")) {
    await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(887233)`);
      await seedCodeReview(tx);
    });
  } else await createCredentials();
} catch (error) {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  const details = cause && typeof cause === "object" ? cause as { code?: string; constraint?: string } : {};
  console.error("Could not initialize the local demo.", details.code ?? "", details.constraint ?? "");
  process.exitCode = 1;
} finally {
  await pool.end();
}
