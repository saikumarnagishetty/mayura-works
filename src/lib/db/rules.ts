/*
 * Who can see and change what. The query builder in client.ts puts the matching rule inside
 * every statement it sends, so a page that forgets to check still cannot reach the wrong rows.
 *
 *   founder  everything, including money, website content and people
 *   team     day-to-day work: enquiries, leads, clients, projects, tasks, meetings, files
 *   client   only the projects of the client record their login is linked to
 *   visitor  published website content, nothing else
 *
 * A table or an action that is not listed here is refused.
 */

export type Actor = { kind: "visitor" } | { kind: "server" } | { kind: "user"; id: string };
export type Rule = { select?: string; insert?: string; update?: string; delete?: string; /** the only columns an update may touch */ columns?: string[]; /** filled in by the database, whatever was sent */ stamp?: Record<string, string> };

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Everything the server itself may use. Logins, sessions and counters are deliberately missing. */
export const tables = [
  "profiles", "clients", "client_members", "enquiries", "enquiry_files", "leads", "projects", "milestones", "tasks", "meetings", "notes", "project_files", "revision_requests",
  "messages", "invoices", "invoice_items", "payments", "calls", "site_content", "founders", "portfolio_items", "invoice_overview", "project_overview", "revenue_by_month", "call_stats",
];

/** Pieces of SQL that answer a question about one signed-in person. */
export function person(id: string) {
  if (!uuid.test(id)) throw new Error("Not a user id");
  const me = `'${id}'`, role = `(select role from profiles where id = ${me})`;
  const clients = `(select client_id from client_members where user_id = ${me})`;
  return {
    me, role, clients,
    founder: `coalesce(${role} = 'founder', 0)`,
    staff: `coalesce(${role} in ('founder', 'team'), 0)`,
    projects: `(select id from projects where client_id in ${clients})`,
    name: `(select coalesce(nullif(full_name, ''), email) from profiles where id = ${me})`,
  };
}

function forUser(id: string): Record<string, Rule> {
  const { me, founder, staff, clients, projects, name } = person(id);
  const all = (rule: string): Rule => ({ select: rule, insert: rule, update: rule, delete: rule });
  const billed = `invoice_id in (select id from invoices where status <> 'draft' and client_id in ${clients})`;
  return {
    profiles: { select: `id = ${me} or ${staff}`, update: `id = ${me}`, columns: ["full_name", "phone"] },
    clients: { ...all(staff), select: `${staff} or id in ${clients}` },
    client_members: { ...all(founder), select: `${staff} or user_id = ${me}` },
    enquiries: { select: staff, update: staff, delete: founder, columns: ["status"] },
    enquiry_files: { select: staff },
    leads: all(staff),
    tasks: all(staff),
    meetings: all(staff),
    notes: { ...all(staff), stamp: { author_id: me, author_name: name } },
    projects: { ...all(staff), select: `${staff} or client_id in ${clients}` },
    project_overview: { select: `${staff} or client_id in ${clients}` },
    milestones: { ...all(staff), select: `${staff} or project_id in ${projects}` },
    // clients see deliverables and requirements, never internal files
    project_files: {
      ...all(staff),
      select: `${staff} or (kind in ('requirement', 'deliverable') and project_id in ${projects})`,
      insert: `${staff} or (kind = 'requirement' and project_id in ${projects} and path like project_id || '/requirement/%')`,
      stamp: { uploaded_by: me, uploaded_by_name: name },
    },
    // names and sides come from the login, so a client cannot write as the agency
    revision_requests: {
      ...all(staff),
      select: `${staff} or project_id in ${projects}`, insert: `${staff} or project_id in ${projects}`,
      stamp: { requested_by: me, requested_by_name: name, status: "'open'", response: "''" },
    },
    messages: {
      select: `${staff} or project_id in ${projects}`, insert: `${staff} or project_id in ${projects}`,
      stamp: { sender_id: me, sender_name: name, from_agency: staff },
    },
    // money: founders manage, clients read their own once it has been sent
    invoices: { select: `${founder} or (status <> 'draft' and client_id in ${clients})`, update: founder, delete: founder, columns: ["status"] },
    invoice_overview: { select: `${founder} or (status <> 'draft' and client_id in ${clients})` },
    invoice_items: { select: `${founder} or ${billed}` },
    payments: { ...all(founder), select: `${founder} or ${billed}` },
    revenue_by_month: { select: founder },
    calls: { select: staff, update: staff, delete: founder, columns: ["status"] },
    call_stats: { select: staff },
    site_content: { ...all(founder), select: "1" },
    founders: { ...all(founder), select: "1" },
    portfolio_items: { ...all(founder), select: `published or ${founder}` },
  };
}

const visitor: Record<string, Rule> = { site_content: { select: "1" }, founders: { select: "1" }, portfolio_items: { select: "published" } };
const server: Rule = { select: "1", insert: "1", update: "1", delete: "1" };

export function rulesFor(actor: Actor): (table: string) => Rule | undefined {
  if (actor.kind === "server") return (t) => (tables.includes(t) ? server : undefined);
  const map = actor.kind === "user" ? forUser(actor.id) : visitor;
  return (t) => (Object.hasOwn(map, t) ? map[t] : undefined);
}

export const buckets = ["public-media", "project-files", "enquiry-attachments"] as const;
export type Bucket = (typeof buckets)[number];
const inProject = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/(requirement|deliverable|internal)\/[\w.-]{1,160}$/;
const plain = /^[\w-]{1,60}\/[\w.-]{1,160}$/;

/** The rule for one file, as SQL, or null when nobody may touch that path. Project paths are <project id>/<kind>/<file>. */
export function fileRule(actor: Actor, bucket: Bucket, path: string, write: boolean): string | null {
  const project = inProject.exec(path);
  if (path.includes("..") || !(bucket === "project-files" ? project : plain.test(path))) return null;
  if (actor.kind === "server") return "1";
  if (bucket === "public-media" && !write) return "1";
  if (actor.kind === "visitor") return null;
  const { founder, staff, projects } = person(actor.id);
  if (bucket === "public-media") return founder;
  if (bucket === "enquiry-attachments") return write ? null : staff;
  const shared = write ? project![2] === "requirement" : project![2] !== "internal";
  return shared ? `(${staff} or '${project![1]}' in ${projects})` : staff;
}
