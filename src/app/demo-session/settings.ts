import "server-only";

export const demoRoles = ["regular", "member", "leader"] as const;

export function demoEmail(role: typeof demoRoles[number]) {
  return `${role}@clubiq.example.test`;
}
