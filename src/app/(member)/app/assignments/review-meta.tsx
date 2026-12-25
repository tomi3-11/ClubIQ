import { UserRoundCheck } from "lucide-react";
import { WorkspaceTime } from "../learning";
import type { Submission } from "./work-types";
import styles from "./code-review.module.css";

export function ManualBadge() {
  return <span className={styles.badge}><UserRoundCheck aria-hidden size={16} />Manual review only</span>;
}

export function Signature({ review }: { review: Submission["reviews"][number] }) {
  return <div className={styles.signature}>
    <span className={styles.avatar} aria-hidden>{review.reviewerName.split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join("")}</span>
    <div>
      <p>Reviewed by <strong>{review.reviewerName}</strong></p>
      <p><WorkspaceTime value={review.createdAt} /></p>
    </div>
  </div>;
}
