import { ButtonLink } from "@/components/ui/button";
import { springIntake } from "@/shared/programme";
import { cohortStatus } from "./catalogue";
import { readCohort } from "./data";
import { publishedNotice } from "./privacy/notice";
import styles from "./learning.module.css";

export async function StudioCallout() {
  const { data, unavailable } = await readCohort(springIntake.slug);
  const notice = Boolean(publishedNotice());
  const open = data?.registrationOpen && notice;
  return (
    <section className={styles.callout} aria-labelledby="studio-cohort">
      <div>
        <p className={styles.label}>Friday Studio</p>
        <h2 id="studio-cohort">{data?.name ?? springIntake.name}</h2>
        <p>{data ? cohortStatus(data, notice) : unavailable
          ? "Registration status is temporarily unavailable." : "Registration dates to be announced"}</p>
      </div>
      <ButtonLink pill href={data ? `/register/${data.slug}` : "/#intake-title"}>
        {open ? "Join Friday Studio" : "View cohort details"}
      </ButtonLink>
    </section>
  );
}
