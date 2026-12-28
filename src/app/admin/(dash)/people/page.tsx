import { setRole } from "@/app/admin/actions";
import { InviteStaff } from "@/components/admin/editors";
import { QuickSelect } from "@/components/dash/form";
import { LoadError, Page, Panel, Table } from "@/components/dash/ui";
import { requireFounder } from "@/lib/auth";
import { day } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const metadata = { title: "People" };
const roles = [["founder", "Founder"], ["team", "Team"], ["client", "Client"]] as const;

export default async function People() {
  const me = await requireFounder();
  const { data, error } = await (await userClient()).from("profiles").select("*").order("created_at");
  const rows = ((data ?? []) as Profile[]).sort((a, b) => roles.findIndex(([r]) => r === a.role) - roles.findIndex(([r]) => r === b.role));
  return (
    <Page title="People" actions={<InviteStaff />}>
      <LoadError error={error} />
      <p className="mb-6 max-w-[68ch] text-mute">Founders see everything. Team members work on leads and projects but never see money or change the website. Clients see only their own projects. Invite clients from their client page.</p>
      <Panel>
        <Table label="People with a login" head={["Name", "Email", "Added", "Role"]}>
          {rows.map((p) => (
            <tr key={p.id}><td className="font-[560]">{p.full_name || "No name yet"}</td><td>{p.email}</td><td className="whitespace-nowrap">{day(p.created_at)}</td><td>{p.id === me.id ? "Founder (you)" : <QuickSelect action={setRole} hidden={{ id: p.id }} name="role" label={`Role of ${p.full_name || p.email}`} value={p.role} options={roles} />}</td></tr>
          ))}
        </Table>
      </Panel>
    </Page>
  );
}
