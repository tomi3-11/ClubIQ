import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { check, date, index, integer, pgEnum, pgTable, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";
import { users } from "./identity";
import { files } from "./reporting";

const instant = (name: string) => timestamp(name, { withTimezone: true });
const changes = () => ({
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
  version: integer().notNull().default(1),
});
export const partnerStatus = pgEnum("partner_status", ["PROSPECT", "ACTIVE", "INACTIVE"]);
export const contractStatus = pgEnum("contract_status", ["DRAFT", "ACTIVE", "EXPIRED", "TERMINATED"]);

export const partners = pgTable("partners", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  name: varchar({ length: 180 }).notNull(),
  organisationType: varchar("organisation_type", { length: 120 }),
  websiteUrl: varchar("website_url", { length: 1024 }),
  contactName: varchar("contact_name", { length: 120 }),
  contactEmail: varchar("contact_email", { length: 254 }),
  notes: varchar({ length: 3000 }),
  status: partnerStatus().notNull(),
  relationshipStartedAt: instant("relationship_started_at"),
  archivedAt: instant("archived_at"),
  ...changes(),
}, (t) => [
  index("partners_name_idx").on(sql`lower(${t.name})`),
  index("partners_created_idx").on(t.createdAt, t.id),
  index("partners_status_created_idx").on(t.status, t.createdAt, t.id),
]);

export const contracts = pgTable("contracts", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  partnerId: uuid("partner_id").notNull().references(() => partners.id, { onDelete: "restrict" }),
  title: varchar({ length: 180 }).notNull(),
  description: varchar({ length: 2000 }),
  effectiveOn: date("effective_on"),
  expiresOn: date("expires_on"),
  status: contractStatus().notNull(),
  ownerUserId: uuid("owner_user_id").references(() => users.id, { onDelete: "restrict" }),
  renewalNote: varchar("renewal_note", { length: 2000 }),
  archivedAt: instant("archived_at"),
  ...changes(),
}, (t) => [
  index("contracts_partner_created_idx").on(t.partnerId, t.createdAt, t.id),
  index("contracts_owner_idx").on(t.ownerUserId),
  index("contracts_expiry_idx").on(t.expiresOn),
  check("contract_effective_expiry", sql`${t.effectiveOn} <= ${t.expiresOn}`),
]);

export const contractDocuments = pgTable("contract_documents", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  contractId: uuid("contract_id").notNull().references(() => contracts.id, { onDelete: "restrict" }),
  fileId: uuid("file_id").notNull().unique().references(() => files.id, { onDelete: "restrict" }),
  revisionNumber: integer("revision_number").notNull(),
  uploadedByUserId: uuid("uploaded_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdAt: instant("created_at").notNull().defaultNow(),
}, (t) => [
  unique().on(t.contractId, t.revisionNumber),
  index("contract_documents_uploader_idx").on(t.uploadedByUserId),
  check("contract_document_revision", sql`${t.revisionNumber} > 0`),
]);
