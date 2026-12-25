import { z } from "zod";
import { maxCommentLength, maxLineComments } from "@/shared/contracts/code-review";
import { assignmentKind, assignmentLifecycle, languages, submissionStatus } from "@/server/db/schema";
import { pageQuery } from "@/server/http/pagination";
import { slug, version } from "@/server/modules/admissions/input";
import { richDocument } from "@/server/modules/reports/rich-text";

const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const title = z.string().trim().min(1).max(120);
const instructions = richDocument.refine((doc) => {
  const pending = [...doc.content];
  while (pending.length) {
    const node = pending.pop()!;
    if (node.type === "image") return false;
    if (node.content) pending.push(...node.content);
  }
  return true;
});
const boundedText = (bytes: number) => z.string().max(bytes).refine((value) => !value.includes("\0") && Buffer.byteLength(value) <= bytes);
export const language = z.enum(languages);
export const source = boundedText(65_536);
const expected = boundedText(16_384);
const deliverable = z.enum(["code", "text", "pdf", "repository"]);
const repository = z.url({ protocol: /^https$/ }).max(1024).refine((url) => {
  const checked = new URL(url);
  return !checked.username && !checked.password;
});
export const revisionConfig = z.strictObject({
  kind: z.enum(assignmentKind.enumValues),
  title,
  instructionsJson: instructions,
  rubricJson: z.strictObject({ criteria: z.array(z.strictObject({
    title, description: z.string().trim().min(1).max(800), maxPoints: z.number().int().positive().max(10000).optional(),
  })).max(30) }).nullable().optional(),
  allowedLanguages: z.array(language).max(3).default([]),
  starterSources: z.partialRecord(language, source).default({}),
  publicExamples: z.array(z.strictObject({ input: expected, expectedOutput: expected, label: title.optional() })).max(20).default([]),
  requiredDeliverables: z.array(deliverable).min(1).max(4),
  maxScore: z.number().int().min(1).max(10000),
});
const scheduling = {
  publishAt: instant.nullable().optional(), dueAt: instant.nullable().optional(),
  allowLate: z.boolean(), maxAttempts: z.number().int().positive().max(1000).nullable().optional(),
};
export const newAssignment = z.strictObject({ title, ...scheduling, revision: revisionConfig.omit({ title: true }) });
export const editAssignment = z.strictObject(scheduling).partial().extend({ version });
export const editAssignmentRevision = revisionConfig.extend({ version });
export const moveAssignment = z.strictObject({ lifecycle: z.enum(["CLOSED", "PUBLISHED", "ARCHIVED"]), version });
export const assignmentQuery = z.strictObject({
  ...pageQuery, track: slug.optional(), week: z.string().regex(/^\d{1,2}$/).transform(Number).pipe(z.number().int().min(1).max(40)).optional(),
  sessionId: z.uuid().optional(), status: z.enum(assignmentLifecycle.enumValues).optional(),
});
export const submissionQuery = z.strictObject({
  ...pageQuery, userId: z.uuid().optional(), status: z.enum(submissionStatus.enumValues).optional(),
});
export const newSubmission = z.strictObject({ language: language.optional(), refreshRevision: z.boolean().optional() });
export const editSubmission = z.strictObject({
  version, language: language.nullable().optional(), sourceCode: source.nullable().optional(),
  writtenResponse: boundedText(32_768).nullable().optional(), repositoryUrl: repository.nullable().optional(),
  fileIds: z.array(z.uuid()).max(10).refine((ids) => new Set(ids).size === ids.length).optional(),
});
const reviewText = (length: number) => z.string().trim().max(length).refine(value => !value.includes("\0"));
export const submissionGrade = z.strictObject({
  version, score: z.number().int().min(0).max(10000), feedback: reviewText(4000),
  lineComments: z.array(z.strictObject({
    line: z.number().int().positive().max(65_537), comment: reviewText(maxCommentLength).min(1),
  })).max(maxLineComments).optional(),
  overrideReason: reviewText(1000).min(1).optional(),
}).refine(input => !!input.feedback || !!input.lineComments?.length, { path: ["feedback"] });
export const ownProgressQuery = z.strictObject({ ...pageQuery, cohortId: z.uuid(), track: slug.optional() });
export const cohortProgressQuery = z.strictObject({
  ...pageQuery, track: slug.optional(), week: z.string().regex(/^\d{1,2}$/).transform(Number).pipe(z.number().int().min(1).max(40)).optional(),
});
