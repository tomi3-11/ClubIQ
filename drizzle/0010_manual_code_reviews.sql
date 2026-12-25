ALTER TABLE "submission_reviews" ADD COLUMN "reviewer_name" varchar(100);--> statement-breakpoint
ALTER TABLE "submission_reviews" ADD COLUMN "line_comments" jsonb DEFAULT '[]'::jsonb NOT NULL;