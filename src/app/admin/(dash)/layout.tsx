import { Shell, type NavItem } from "@/components/dash/Shell";
import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  const db = await userClient();
  const [{ count }, calls] = await Promise.all([
    db.from("enquiries").select("id", { count: "exact", head: true }).eq("status", "new"),
    db.from("calls").select("id", { count: "exact", head: true }).eq("status", "new").neq("caller_name", ""),
  ]);
  const items: NavItem[] = [
    ["/admin", "Overview"], ["/admin/enquiries", "Enquiries", count ?? 0], ["/admin/calls", "AI calls", calls.count ?? 0], ["/admin/pipeline", "Pipeline"], ["/admin/clients", "Clients"], ["/admin/projects", "Projects"],
    ["/admin/tasks", "Tasks"], ["/admin/meetings", "Meetings"],
    ...(me.role === "founder" ? ([["/admin/invoices", "Invoices"], ["/admin/revenue", "Revenue"], ["/admin/portfolio", "Portfolio"], ["/admin/content", "Website content"], ["/admin/people", "People"]] as NavItem[]) : []),
    ["/admin/account", "Your account"],
  ];
  return <Shell home="/admin" title={me.role === "founder" ? "Founder dashboard" : "Team dashboard"} items={items} person={me.full_name || me.email}>{children}</Shell>;
}
