/* Work that touches several tables at once. Each one saves everything or nothing. */
import { Refused, type Driver, type Param, type Row, type Statement } from "./client.ts";
import { person, type Actor } from "./rules.ts";

const now = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')", today = "date('now', '+330 minutes')";
const noAccess = () => new Refused("42501", "This account may not do that");
const cents = (n: number) => Math.round(n * 100) / 100;

async function user(db: Driver, actor: Actor, need: "founder" | "staff") {
  if (actor.kind !== "user") throw noAccess();
  const p = person(actor.id);
  if (!Number((await db.all({ sql: `select ${p[need]} as ok`, params: [] }))[0].ok)) throw noAccess();
  return p;
}
const first = async (db: Driver, sql: string, ...params: Param[]): Promise<Row | undefined> => (await db.all({ sql, params }))[0];

export const operations = {
  /** Fixed-window limit. True while the caller is inside it. */
  async hit_rate_limit(db: Driver, actor: Actor, a: { p_key: string; p_limit: number; p_window_seconds: number }) {
    if (actor.kind !== "server") throw noAccess();
    const t = Math.floor(Date.now() / 1000), old = t - a.p_window_seconds;
    const [, hit] = await db.batch([
      { sql: "delete from rate_limits where window_start < ?", params: [t - 172800] },
      { sql: "insert into rate_limits (key, window_start, hits) values (?, ?, 1) on conflict (key) do update set hits = case when window_start < ? then 1 else hits + 1 end, window_start = case when window_start < ? then excluded.window_start else window_start end returning hits", params: [a.p_key, t, old, old] },
    ]);
    return Number(hit[0].hits) <= a.p_limit;
  },

  async set_user_role(db: Driver, actor: Actor, a: { p_user_id: string; p_role: string }) {
    const p = await user(db, actor, "founder");
    if (`'${a.p_user_id}'` === p.me) throw new Refused("P0001", "You cannot change your own role");
    await db.all({ sql: `update profiles set role = ? where id = ? and ${p.founder} returning id`, params: [a.p_role, a.p_user_id] });
    return null;
  },

  /** Won a lead: create (or reuse) the client and open a project. */
  async convert_lead(db: Driver, actor: Actor, a: { p_lead_id: string; p_project_name: string }) {
    const p = await user(db, actor, "staff");
    const made = () => first(db, "select id from projects where lead_id = ?", a.p_lead_id);
    const lead = await first(db, "select * from leads where id = ?", a.p_lead_id);
    if (!lead) throw new Refused("P0002", "Lead not found");
    const before = await made();
    if (before) return before.id;
    const enquiry = lead.enquiry_id ? await first(db, "select * from enquiries where id = ?", lead.enquiry_id as string) : undefined;
    let client = (lead.client_id ?? (lead.email ? (await first(db, "select id from clients where lower(email) = lower(?) limit 1", lead.email as string))?.id : null)) as string | null;
    const project = crypto.randomUUID(), steps: Statement[] = [];
    if (!client) {
      client = crypto.randomUUID();
      steps.push({ sql: "insert into clients (id, name, business_name, email, phone) values (?, ?, ?, ?, ?)", params: [client, String(lead.contact_name || lead.title).slice(0, 160), (enquiry?.business_name as string) ?? "", lead.email as string, lead.phone as string] });
    }
    steps.push(
      {
        sql: `insert into projects (id, client_id, lead_id, name, service, summary, start_date, deadline, owner_id) select ?, ?, ?, ?, ?, ?, ${today}, case when ? >= ${today} then ? end, ? where ${p.staff}`,
        params: [project, client, a.p_lead_id, a.p_project_name, enquiry ? (JSON.parse(enquiry.services as string)[0] ?? "") : "", (enquiry?.description as string) ?? "", (enquiry?.deadline as string) ?? null, (enquiry?.deadline as string) ?? null, lead.owner_id as string | null],
      },
      { sql: `update leads set client_id = ?, stage = 'in_progress', updated_at = ${now} where id = ?`, params: [client, a.p_lead_id] },
    );
    if (enquiry) steps.push({ sql: "update enquiries set status = 'converted' where id = ?", params: [enquiry.id as string] });
    try {
      await db.batch(steps);
    } catch (e) {
      const other = await made(); // two people pressed the button together
      if (other) return other.id;
      throw e;
    }
    return project;
  },

  /** Saves an invoice with its lines. Only a draft can be edited. */
  async save_invoice(db: Driver, actor: Actor, a: { p_id: string | null; p_client_id: string; p_project_id: string | null; p_issue_date: string; p_due_date: string; p_gst_rate: number; p_notes: string | null; p_items: { description: string; quantity: number; unit_price: number }[] }) {
    const p = await user(db, actor, "founder");
    if (!a.p_items.length) throw new Refused("P0001", "Add at least one line to the invoice");
    if (a.p_project_id && !(await first(db, "select 1 from projects where id = ? and client_id = ?", a.p_project_id, a.p_client_id))) throw new Refused("P0001", "That project belongs to a different client");
    const items = a.p_items.map((i, position) => ({ id: crypto.randomUUID(), description: i.description, quantity: cents(i.quantity), unit_price: cents(i.unit_price), position }));
    // beyond this the paise no longer fit in the numbers the database adds up
    if (items.reduce((n, i) => n + i.quantity * i.unit_price, 0) > 1e12) throw new Refused("P0001", "That total is too large");
    const id = a.p_id ?? crypto.randomUUID();
    const values: Param[] = [a.p_client_id, a.p_project_id, a.p_issue_date, a.p_due_date, cents(a.p_gst_rate), a.p_notes ?? ""];
    const draft = "exists (select 1 from invoices where id = ? and status = 'draft')";
    const [saved] = await db.batch([
      a.p_id
        ? { sql: `update invoices set client_id = ?, project_id = ?, issue_date = ?, due_date = ?, gst_rate = ?, notes = ?, updated_at = ${now} where id = ? and status = 'draft' and ${p.founder} returning id`, params: [...values, id] }
        : { sql: `insert into invoices (id, client_id, project_id, issue_date, due_date, gst_rate, notes, created_by) select ?, ?, ?, ?, ?, ?, ?, ${p.me} where ${p.founder} returning id`, params: [id, ...values] },
      { sql: `delete from invoice_items where invoice_id = ? and ${draft}`, params: [id, id] },
      { sql: `insert into invoice_items (id, invoice_id, description, quantity, unit_price, position) select value ->> 'id', ?, value ->> 'description', value ->> 'quantity', value ->> 'unit_price', value ->> 'position' from json_each(?) where ${draft}`, params: [id, JSON.stringify(items), id] },
    ]);
    if (!saved.length) throw new Refused("P0001", "Only a draft invoice can be edited");
    return id;
  },
};
