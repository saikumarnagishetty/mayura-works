import { Account } from "@/components/dash/Account";
import { requireStaff } from "@/lib/auth";

export const metadata = { title: "Your account" };

export default async function AccountPage() {
  return <Account viewer={await requireStaff()} />;
}
