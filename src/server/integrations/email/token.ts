import "server-only";
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

const purpose = "clubiq:email:member-invite:v1";

function deliveryKey(secret: string) {
  return Buffer.from(hkdfSync("sha256", secret, "", purpose, 32));
}

export function hashInviteToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function sealInviteToken(token: string, secret: string, inviteId: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deliveryKey(secret), iv);
  cipher.setAAD(Buffer.from(inviteId));
  return Buffer.concat([iv, cipher.update(token, "utf8"), cipher.final(), cipher.getAuthTag()]).toString("base64url");
}

export function openInviteToken(sealed: string, secret: string, inviteId: string) {
  const bytes = Buffer.from(sealed, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", deliveryKey(secret), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(inviteId));
  decipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString("utf8");
}
