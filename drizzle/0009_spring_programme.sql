ALTER TABLE "cohorts" DROP CONSTRAINT "cohort_dates_ordered";--> statement-breakpoint
ALTER TABLE "cohorts" ALTER COLUMN "registration_opens_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "cohorts" ALTER COLUMN "registration_closes_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "roadmap_weeks" ADD COLUMN "phase" varchar(120);--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohort_dates_ordered" CHECK ("cohorts"."starts_at" <= "cohorts"."ends_at" and (
    ("cohorts"."registration_opens_at" is null and "cohorts"."registration_closes_at" is null and not "cohorts"."registration_enabled")
    or ("cohorts"."registration_opens_at" is not null and "cohorts"."registration_closes_at" is not null
        and "cohorts"."registration_opens_at" < "cohorts"."registration_closes_at" and "cohorts"."registration_closes_at" <= "cohorts"."ends_at")));