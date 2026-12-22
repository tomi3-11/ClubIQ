import { fileDownload } from "@/components/ui/rich-document";
import { languageLabels, type Submission } from "./work-types";
import { panel } from "../workspace";

export function SubmissionSnapshot({ submission }: { submission: Submission }) {
  return (
    <section className={panel}>
      <h2>{submission.status === "DRAFT" ? "Saved draft" : "Submitted work"}</h2>
      {submission.language && <p className="text-sm text-muted">{languageLabels[submission.language]}</p>}
      {submission.sourceCode && <pre className="max-h-[32rem] overflow-auto rounded-lg bg-sage p-4"><code>{submission.sourceCode}</code></pre>}
      {submission.writtenResponse && <p className="max-w-[75ch] whitespace-pre-wrap break-words">{submission.writtenResponse}</p>}
      {submission.repositoryUrl && /^https:\/\//i.test(submission.repositoryUrl) && (
        <a href={submission.repositoryUrl} rel="external noreferrer" className="w-fit break-all underline">Open repository</a>
      )}
      {submission.files.some((file) => file.state === "READY") && (
        <ul className="m-0 list-disc pl-5">
          {submission.files.filter((file) => file.state === "READY").map((file) => (
            <li key={file.id}><a href={fileDownload(file.id)} className="break-all underline">{file.name}</a></li>
          ))}
        </ul>
      )}
    </section>
  );
}
