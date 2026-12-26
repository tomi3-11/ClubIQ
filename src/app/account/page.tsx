import { redirect } from "next/navigation";
import { portalHome, requireAccount } from "./session";

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const { entry } = await searchParams;
  const { me } = await requireAccount(entry === "signin" ? "/account?entry=signin" : "/account");
  redirect(entry === "signin" || !me.membership ? portalHome(me) : "/account/applications");
}
