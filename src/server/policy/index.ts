import "server-only";
import { ApiError } from "@/server/http/errors";

export interface Identity {
  userId: string;
  verifiedEmail: string | null;
  disabledAt: Date | null;
}

interface Membership {
  role: "MEMBER" | "LEADER";
  status: "ACTIVE" | "SUSPENDED" | "REMOVED";
}

type EnrollmentStatus = "ACTIVE" | "COMPLETED" | "WITHDRAWN" | "REVOKED";
type Operation = "read" | "participate" | "manage";

interface Resource {
  visibility: "public" | "member" | "cohort" | "leader";
  cohortId?: string;
  ownerUserId?: string;
}

export interface PolicyReader {
  identity(): Promise<Identity | null>;
  membership?(userId: string): Promise<Membership | null>;
  enrollment?(userId: string, cohortId: string): Promise<EnrollmentStatus | null>;
  resource?(resourceType: string, id: string): Promise<Resource | null>;
  submissionOwner?(submissionId: string): Promise<string | null>;
}

function forbidden(): never {
  throw new ApiError("FORBIDDEN", "You do not have access to this action.");
}

function notFound(): never {
  throw new ApiError("NOT_FOUND", "The resource was not found.");
}

export function createPolicy(reader: PolicyReader) {
  async function requireIdentity() {
    const identity = await reader.identity();
    if (!identity) throw new ApiError("UNAUTHENTICATED", "Sign in is required.");
    if (!identity.verifiedEmail || identity.disabledAt) forbidden();
    return { userId: identity.userId, verifiedEmail: identity.verifiedEmail };
  }

  async function requireMember() {
    const identity = await requireIdentity();
    const membership = await reader.membership?.(identity.userId);
    if (membership?.status !== "ACTIVE") forbidden();
    return { ...identity, role: membership.role };
  }

  async function requireLeader() {
    const member = await requireMember();
    if (member.role !== "LEADER") forbidden();
    return member;
  }

  async function hasCohortAccess(member: Awaited<ReturnType<typeof requireMember>>, cohortId: string, mode: Operation) {
    if (mode === "manage") return member.role === "LEADER";
    if (mode === "read" && member.role === "LEADER") return true;
    const status = await reader.enrollment?.(member.userId, cohortId);
    return status === "ACTIVE" || (mode === "read" && status === "COMPLETED");
  }

  async function requireCohortAccess(cohortId: string, mode: Operation) {
    const member = await requireMember();
    if (!(await hasCohortAccess(member, cohortId, mode))) forbidden();
    return member;
  }

  async function requireResourceAccess(resourceType: string, id: string, operation: Operation) {
    const resource = await reader.resource?.(resourceType, id);
    if (!resource) notFound();
    if (operation === "read" && resource.visibility === "public" && !resource.ownerUserId) return resource;

    try {
      const member = await requireMember();
      if (operation === "manage" && member.role === "LEADER") return resource;
      if (operation === "read" && member.role === "LEADER") return resource;
      if (resource.ownerUserId && resource.ownerUserId !== member.userId) notFound();
      if (operation === "read" && resource.visibility === "member") return resource;

      if (resource.visibility !== "leader" && resource.cohortId && operation !== "manage" &&
          await hasCohortAccess(member, resource.cohortId, operation)) {
        return resource;
      }
    } catch (cause) {
      if (!(cause instanceof ApiError) || (cause.status !== 401 && cause.status !== 403)) throw cause;
    }
    return notFound();
  }

  async function assertOwnSubmission(userId: string, submissionId: string) {
    const identity = await requireIdentity();
    if (identity.userId !== userId || await reader.submissionOwner?.(submissionId) !== userId) notFound();
  }

  return { requireIdentity, requireMember, requireLeader, requireCohortAccess, requireResourceAccess, assertOwnSubmission };
}
