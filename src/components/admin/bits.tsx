import { addNote, remove } from "@/app/admin/actions";
import { Area, Form } from "@/components/dash/form";
import { Empty, Panel } from "@/components/dash/ui";
import { when } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import type { Note } from "@/lib/types";

export const Delete = ({ table, id, to, what, label = "Delete" }: { table: string; id: string; to?: string; what: string; label?: string }) => (
  <Form action={remove} hidden={{ table, id, to }} submit={label} confirm={`Delete ${what}? This cannot be undone.`} danger className="">{null}</Form>
);

/** Notes that only founders and the team can read. */
export async function Notes({ type, id }: { type: "client" | "lead" | "project" | "enquiry"; id: string }) {
  const { data } = await (await userClient()).from("notes").select("*").eq("entity_type", type).eq("entity_id", id).order("created_at", { ascending: false });
  const notes = (data ?? []) as Note[];
  return (
    <Panel title="Internal notes">
      <Form action={addNote} hidden={{ entity_type: type, entity_id: id }} submit="Add note" clear quiet>
        <Area name="body" label="Note" hideLabel rows={3} placeholder="Only founders and the team can see this" />
      </Form>
      <ul className="mt-5 divide-y divide-line">
        {notes.map((n) => (
          <li key={n.id} className="flex items-start justify-between gap-4 py-3">
            <div className="min-w-0"><p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{n.body}</p><p className="mt-1 text-[1rem] text-mute">{n.author_name}, {when(n.created_at)}</p></div>
            <Delete table="notes" id={n.id} what="this note" />
          </li>
        ))}
      </ul>
      {!notes.length && <Empty>No notes yet.</Empty>}
    </Panel>
  );
}

/** Label and value pairs. */
export const Facts = ({ rows }: { rows: (readonly [string, React.ReactNode])[] }) => (
  <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[max-content_1fr]">
    {rows.filter(([, v]) => v !== "" && v !== null && v !== undefined).map(([k, v]) => <div key={k} className="contents"><dt className="text-mute">{k}</dt><dd className="min-w-0 [overflow-wrap:anywhere] max-sm:-mt-2">{v}</dd></div>)}
  </dl>
);
