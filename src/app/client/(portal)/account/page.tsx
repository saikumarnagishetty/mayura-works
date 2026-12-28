import { Account } from "@/components/dash/Account";
import { requireClient } from "@/lib/auth";

export const metadata = { title: "Your account" };

export default async function AccountPage() {
  return <Account viewer={await requireClient()} />;
}
