import { NewLead } from "@/components/admin/editors";
import { Pipeline } from "@/components/admin/Pipeline";
import { LoadError, Page } from "@/components/dash/ui";
import { requireStaff } from "@/lib/auth";
import { people } from "@/lib/options";
import { userClient } from "@/lib/supabase/server";
import type { Lead } from "@/lib/types";

export const metadata = { title: "Pipeline" };

export default async function PipelinePage() {
  await requireStaff();
  const [{ data, error }, staff] = await Promise.all([(await userClient()).from("leads").select("*").order("position").limit(1000), people()]);
  return (
    <Page title="Pipeline" actions={<NewLead people={staff} />}>
      <LoadError error={error} />
      <Pipeline leads={(data ?? []) as Lead[]} people={staff} />
    </Page>
  );
}
