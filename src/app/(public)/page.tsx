import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import styles from "./home.module.css";

export default function HomePage() {
  return (
    <main className={styles.home}>
      <div className={styles.intro}>
        <p className={styles.eyebrow}>App Factory · USIU-Africa</p>
        <h1 className="display-title">ClubIQ</h1>
        <p className={styles.description}>The learning and club management workspace for App Factory.</p>
      </div>

      <section className={`surface-inverse ${styles.release}`} aria-labelledby="release-title">
        <h2 id="release-title">In development</h2>
        <p>Member sign-in and cohort registration will be available in a later release.</p>
        <ButtonLink href="/api/v1/health" variant="accent" pill>
          Check API health <ArrowRight size={18} aria-hidden="true" />
        </ButtonLink>
      </section>
    </main>
  );
}
