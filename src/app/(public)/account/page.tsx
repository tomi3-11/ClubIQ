import { redirect } from "next/navigation";
import { requireAccount } from "./session";

export default async function AccountPage() {
  await requireAccount("/account");
  redirect("/account/applications");
}
