import { expect, it, vi } from "vitest";
import { canonicalEmail, personalEmail } from "@/server/auth/email";
import { safeAuthRedirect } from "@/server/auth/handler";
import { githubProfile, verifiedProviderEmail } from "@/server/auth/providers";

it("normalizes case and spacing without folding dots or plus tags", () => {
  expect(canonicalEmail(" First.Last+Club@Example.COM ")).toBe("first.last+club@example.com");
  expect(canonicalEmail("name＠example.com")).toBeNull();
  expect(canonicalEmail("user@example.com,other@example.com")).toBeNull();
  expect(personalEmail("u@dept.usiu.ac.ke")).toBeNull();
  expect(personalEmail("u@notusiu.ac.ke")).toBe("u@notusiu.ac.ke");
  expect(personalEmail("u@dept.school.example", "*.school.example,=other.example")).toBeNull();
  expect(personalEmail("u@dept.other.example", "=other.example")).toBe("u@dept.other.example");
});

it("requires a Google verified claim and a personal address", () => {
  expect(verifiedProviderEmail("google", { sub: "123", email_verified: true, email: "U+Google@example.com" }))
    .toBe("u+google@example.com");
  for (const claim of [
    { email_verified: false, email: "u@example.com" },
    { email_verified: "true", email: "u@example.com" },
    { email_verified: true, email: "u@USIU.ac.ke" },
    { email_verified: true },
  ]) expect(verifiedProviderEmail("google", { sub: "123", ...claim })).toBeNull();
});

it("uses only the verified primary GitHub email", async () => {
  const profile = { id: 3, login: "person", email: "public@example.com" };
  const verified = { email: "  Verified@example.com  ", primary: true, verified: true };
  const call = (entries: unknown, status = 200) => vi.fn(async (url: RequestInfo | URL) =>
    String(url).endsWith("/emails") ? Response.json(entries, { status }) : Response.json(profile));
  const fetchEmails = call([verified]);
  expect(await githubProfile("token", fetchEmails)).toMatchObject({ email: "verified@example.com", email_verified: true });
  expect(fetchEmails).toHaveBeenCalledWith("https://api.github.com/user/emails",
    expect.objectContaining({ headers: expect.objectContaining({ Authorization: "Bearer token" }) }));
  for (const entries of [[], [{ ...verified, verified: false }], [{ ...verified, primary: false }], [verified, verified]]) {
    expect(await githubProfile("token", call(entries))).toMatchObject({ email: null });
  }
  expect(await githubProfile("token", call([], 403))).toMatchObject({ email: null });
});

it("allows callback paths on the configured application origin", () => {
  const origin = "https://club.example";
  expect(safeAuthRedirect("/register/test", origin)).toBe(origin + "/register/test");
  for (const unsafe of ["https://else.example/me", "//else.example", "/\\else.example", "/api/v1/internal/jobs/drain"]) {
    expect(safeAuthRedirect(unsafe, origin)).toBe(origin + "/");
  }
});
