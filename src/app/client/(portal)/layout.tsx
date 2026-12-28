import { Shell } from "@/components/dash/Shell";
import { requireClient } from "@/lib/auth";

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const me = await requireClient();
  return <Shell home="/client" title="Client portal" person={me.full_name || me.email} items={[["/client", "Projects"], ["/client/invoices", "Invoices"], ["/client/account", "Your account"]]}>{children}</Shell>;
}
