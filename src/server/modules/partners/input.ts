import { z } from "zod";
import { contractStatus, partnerStatus } from "@/server/db/schema";
import { pageQuery } from "@/server/http/pagination";
import { version } from "@/server/modules/admissions/input";

const title = z.string().trim().min(2).max(180);
const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable().optional();
const https = z.url({ protocol: /^https$/ }).max(1024).refine((value) => {
  const url = new URL(value);
  return !url.username && !url.password;
});
export const newPartner = z.strictObject({
  name: title, organisationType: optionalText(120), websiteUrl: https.nullable().optional(), contactName: optionalText(120),
  contactEmail: z.email().max(254).nullable().optional(), notes: optionalText(3000), status: z.enum(partnerStatus.enumValues),
  relationshipStartedAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)).nullable().optional(),
});
export const editPartner = newPartner.partial().extend({ version });
const boolean = z.enum(["true", "false"]).transform((value) => value === "true");
export const partnerQuery = z.strictObject({
  ...pageQuery, status: z.enum(partnerStatus.enumValues).optional(), search: z.string().trim().min(1).max(120).optional(),
  archived: boolean.optional(),
});
export const newContract = z.strictObject({
  title, description: optionalText(2000), effectiveOn: z.iso.date().nullable().optional(), expiresOn: z.iso.date().nullable().optional(),
  status: z.enum(contractStatus.enumValues), ownerUserId: z.uuid().nullable().optional(), renewalNote: optionalText(2000),
});
export const editContract = newContract.partial().extend({ version });
export const contractQuery = z.strictObject({
  ...pageQuery, status: z.enum(contractStatus.enumValues).optional(), isExpired: boolean.optional(), expiryDueSoon: boolean.optional(),
  archived: boolean.optional(),
});
export const attachDocument = z.strictObject({ version, fileId: z.uuid() });
export const archive = z.strictObject({ version });
