import { Clock3, FileCheck2, LockKeyhole } from "lucide-react";
import { readCohort, type PublicCohort } from "@/app/(public)/data";
import { publishedNotice } from "@/app/(public)/privacy/notice";
import { applicationsHref } from "@/app/account/links";
import type { Account } from "@/app/account/session";
import { browseApplications } from "@/server/modules/admissions/applications";
import { springIntake } from "@/shared/programme";
import { Spotlight } from "./overview";
import { WorkspaceShell } from "./workspace";

const decisions = {
  PENDING: {
    title: "Your application is under review",
    message: "A club leader will review your Friday Studio application. Member access opens after approval.",
  },
  APPROVED: {
    title: "Your application was approved",
    message: "Your membership is currently inactive. Contact a club leader about access to Friday Studio.",
  },
  REJECTED: {
    title: "Your application was declined",
    message: "View your Friday Studio application for the decision and any feedback from the club.",
  },
  WITHDRAWN: {
    title: "You withdrew your application",
    message: "Contact a club leader if you’d like to reopen your Friday Studio application.",
  },
};

function registrationAction(cohort?: PublicCohort, unavailable?: boolean) {
  const datesPending = "Registration dates will be announced here.";
  if (!cohort) {
    return {
      action: "About Friday Studio", href: "/#intake-title",
      message: unavailable ? "Registration status is temporarily unavailable." : datesPending,
    };
  }

  const href = `/register/${cohort.slug}`;
  if (cohort.registrationOpen && publishedNotice()) return { action: "Start application", href };

  let message = "Registration is currently closed.";
  if (cohort.registrationOpen) message = "Applications are paused while the privacy notice is unavailable.";
  else if (cohort.lifecycle === "UPCOMING" && !cohort.registrationOpensAt) message = datesPending;
  return { action: "View cohort details", href, message };
}

async function RegistrationPrompt({ account }: { account: Account }) {
  const { data: cohort, unavailable } = await readCohort(springIntake.slug);
  const application = cohort && (await browseApplications(account.db, { userId: account.me.user.id }, {
    limit: 1, cohortId: cohort.id,
  })).data[0];
  if (application) {
    const decision = decisions[application.status];
    return (
      <Spotlight label={application.cohort.name} icon={application.status === "PENDING" ? Clock3 : FileCheck2}
        title={decision.title} action="View application" href={applicationsHref({ id: application.id })}>
        <p>{decision.message}</p>
      </Spotlight>
    );
  }

  const { action, href, message } = registrationAction(cohort, unavailable);
  return (
    <Spotlight label="Member access" icon={LockKeyhole} title="Register for Friday Studio" action={action} href={href}>
      <p>A club leader will review your application. Once approved, you can access your cohort’s sessions, assignments and progress.</p>
      {message && <p className="font-semibold text-on-primary">{message}</p>}
    </Spotlight>
  );
}

export function RegistrationOverview({ account }: { account: Account }) {
  return (
    <WorkspaceShell title="Overview" navigation={{
      current: "overview", displayName: account.me.user.displayName, view: "regular", cohorts: [],
    }}>
      <RegistrationPrompt account={account} />
    </WorkspaceShell>
  );
}
