import { describe, expect, it } from "vitest";
import { createPolicy, type PolicyReader } from "@/server/policy";

const identity = async () => ({ userId: "user-1", verifiedEmail: "eva@example.org", disabledAt: null });
const member: PolicyReader["membership"] = async () => ({ role: "MEMBER", status: "ACTIVE" });

describe("domain policy", () => {
  it("requires a verified, enabled identity and grants no membership by default", async () => {
    await expect(createPolicy({ identity: async () => null }).requireIdentity()).rejects.toMatchObject({ status: 401 });
    for (const change of [{ verifiedEmail: null }, { disabledAt: new Date() }]) {
      const policy = createPolicy({ identity: async () => ({ ...(await identity()), ...change }) });
      await expect(policy.requireIdentity()).rejects.toMatchObject({ status: 403 });
    }
    const applicant = createPolicy({ identity });
    await expect(applicant.requireIdentity()).resolves.toMatchObject({ userId: "user-1" });
    await expect(applicant.requireMember()).rejects.toMatchObject({ status: 403 });
  });

  it("loads current membership and distinguishes historical reads from participation", async () => {
    let status: "ACTIVE" | "SUSPENDED" = "ACTIVE";
    const policy = createPolicy({
      identity,
      membership: async () => ({ status, role: "MEMBER" }),
      enrollment: async (_, cohortId) => cohortId === "old-cohort" ? "COMPLETED" : null,
    });
    await expect(policy.requireCohortAccess("old-cohort", "read")).resolves.toMatchObject({ role: "MEMBER" });
    await expect(policy.requireCohortAccess("old-cohort", "participate")).rejects.toMatchObject({ status: 403 });
    await expect(policy.requireCohortAccess("other-cohort", "read")).rejects.toMatchObject({ status: 403 });
    status = "SUSPENDED";
    await expect(policy.requireCohortAccess("old-cohort", "read")).rejects.toMatchObject({ status: 403 });
  });

  it("indistinguishably denies absent, private, and cross-cohort resources", async () => {
    const resource: PolicyReader["resource"] = async (_, id) => {
      if (id === "public") return { visibility: "public" };
      if (id === "private") return { visibility: "cohort", cohortId: "cohort-a" };
      if (id === "other-owner") return { visibility: "member", ownerUserId: "user-2" };
      return null;
    };
    const visitor = createPolicy({ identity: async () => null, resource });
    await expect(visitor.requireResourceAccess("roadmap", "public", "read")).resolves.toEqual({ visibility: "public" });
    for (const id of ["absent", "private", "other-owner"]) {
      await expect(visitor.requireResourceAccess("file", id, "read")).rejects.toMatchObject({ status: 404 });
      await expect(createPolicy({ identity, membership: member, resource })
        .requireResourceAccess("file", id, "read")).rejects.toMatchObject({ status: 404, message: "The resource was not found." });
    }
  });

  it("allows leader review, but disallows participation without enrolment and impersonation", async () => {
    const policy = createPolicy({
      identity,
      membership: async () => ({ role: "LEADER", status: "ACTIVE" }),
      resource: async () => ({ visibility: "cohort", cohortId: "cohort-a", ownerUserId: "user-2" }),
      submissionOwner: async () => "user-2",
    });
    await expect(policy.requireResourceAccess("submission", "id", "read")).resolves.toBeDefined();
    await expect(policy.requireCohortAccess("cohort-a", "manage")).resolves.toBeDefined();
    await expect(policy.requireCohortAccess("cohort-a", "participate")).rejects.toMatchObject({ status: 403 });
    await expect(policy.requireResourceAccess("submission", "id", "participate")).rejects.toMatchObject({ status: 404 });
    await expect(policy.assertOwnSubmission("user-2", "id")).rejects.toMatchObject({ status: 404 });
  });
});
