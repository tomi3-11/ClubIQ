import type { revisionDto } from "@/server/modules/assignments/service";
import type { getSubmission } from "@/server/modules/assignments/submissions";
import type { getEvaluation, listEvaluations } from "@/server/modules/evaluation/service";
import type { getFile } from "@/server/modules/files/service";

export type Revision = ReturnType<typeof revisionDto>;
export type Submission = Awaited<ReturnType<typeof getSubmission>>;
export type Evaluation = Awaited<ReturnType<typeof getEvaluation>>;
export type EvaluationEntry = Awaited<ReturnType<typeof listEvaluations>>["data"][number];
export type DraftFile = Awaited<ReturnType<typeof getFile>>;
export type Language = Revision["allowedLanguages"][number];

export const languageLabels = { javascript: "JavaScript", python: "Python", cpp: "C++" } as const;
export const deliverableLabels = { code: "Source code", text: "Written response", repository: "Repository URL", pdf: "PDF attachment" } as const;
export const kindLabels = { CODE: "Code", REPORT: "Report", PROJECT: "Project" } as const;
export const submissionLabels = {
  DRAFT: "Draft", SUBMITTED: "Submitted", EVALUATING: "Evaluating", REVIEW_PENDING: "Awaiting review",
  EVALUATION_FAILED: "Evaluation unavailable", GRADED: "Graded",
} as const;
