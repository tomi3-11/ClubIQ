import { FlaskConical } from "lucide-react";
import { cookies, headers } from "next/headers";
import { localDemo } from "@/server/auth/local-demo";
import { readAccount } from "../(public)/account/session";
import { demoEmail, demoRoles } from "./settings";
import styles from "./toolbar.module.css";

export async function DemoToolbar() {
  const demo = localDemo((await headers()).get("host"));
  if (!demo) return null;
  const enabled = (await cookies()).has(demo.cookieName);
  const account = enabled ? await readAccount() : null;
  const active = account?.state === "verified"
    ? demoRoles.find(role => demoEmail(role) === account.me.user.email) : undefined;

  return (
    <aside aria-label="Local development" className={`public-type ${styles.bar}`}>
      <form action="/demo-session" method="post" className={styles.controls}>
        <button type="submit" role="switch" name="role" value={enabled ? "off" : "member"}
          aria-label="Demo mode" aria-checked={enabled} className={styles.toggle}>
          <FlaskConical size={16} aria-hidden="true" />
          <span>Demo<span className={styles.wide}> mode</span></span>
          <span aria-hidden="true" className={styles.track} />
        </button>
        {enabled ? (
          <div role="group" aria-label="Demo role" className={styles.roles}>
            {demoRoles.map(role => (
              <button key={role} type="submit" name="role" value={role} aria-pressed={active === role}
                disabled={active === role}>
                <span>{role[0].toUpperCase() + role.slice(1)}</span>
              </button>
            ))}
          </div>
        ) : <span className={styles.hint}>Preview as a member</span>}
      </form>
    </aside>
  );
}
