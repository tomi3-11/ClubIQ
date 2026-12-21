import "server-only";
import { privacyNoticeVersion } from "@/server/modules/admissions/applications";

export function publishedNotice() {
  const version = privacyNoticeVersion();
  const text = process.env.PRIVACY_NOTICE_TEXT?.trim();
  return version && text ? { version, text } : undefined;
}
