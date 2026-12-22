import { redirect } from "next/navigation";
import { requireAccount } from "./session";

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const { entry } = await searchParams;
  const { me } = await requireAccount(entry === "signin" ? "/account?entry=signin" : "/account");
  if (entry === "signin" && me.membership?.status === "ACTIVE") {
    redirect(me.membership.role === "LEADER" ? "/admin" : "/app");
  }
  redirect("/account/applications");
}
