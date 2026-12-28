/**
 * Proves the access rules against a real PostgreSQL running the real migrations.
 * Uses the same supabase-js client as the website. Run with: npm run test:rls
 */
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createBackend } from "../local/backend.mjs";

let be, service, anon;
const people = {}, ids = {};
const open = (key = be.anonKey) => createClient(be.url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { assert.equal(error, null, error?.message); return data; };
const blocked = ({ data, error }) => assert.ok(error || !data?.length, "this should have been refused");

async function person(name, role) {
  const password = randomUUID();
  const { user } = ok(await service.auth.admin.createUser({ email: `${name}@example.test`, password, email_confirm: true, user_metadata: { full_name: name, role: "founder" } }));
  if (role !== "client") ok(await service.from("profiles").update({ role }).eq("id", user.id).select());
  const db = open();
  ok(await db.auth.signInWithPassword({ email: `${name}@example.test`, password }));
  return { id: user.id, db };
}

before(async () => {
  be = await createBackend({ port: 0 });
  service = open(be.serviceKey);
  anon = open();
  for (const [n, r] of [["founder", "founder"], ["founder2", "founder"], ["team", "team"], ["asha", "client"], ["bala", "client"], ["stranger", "client"]]) people[n] = await person(n, r);
  const f = people.founder.db;
  for (const n of ["asha", "bala"]) {
    const c = ok(await f.from("clients").insert({ name: n, email: `${n}@example.test` }).select().single());
    ok(await f.from("client_members").insert({ client_id: c.id, user_id: people[n].id }).select());
    const p = ok(await f.from("projects").insert({ client_id: c.id, name: `${n} site` }).select().single());
    ok(await f.from("milestones").insert({ project_id: p.id, title: `${n} design` }).select());
    ok(await f.from("messages").insert({ project_id: p.id, body: `hello ${n}` }).select());
    ok(await f.from("notes").insert({ entity_type: "project", entity_id: p.id, body: "internal" }).select());
    ok(await f.from("tasks").insert({ project_id: p.id, title: "internal task" }).select());
    ok(await f.from("revision_requests").insert({ project_id: p.id, title: `${n} change` }).select());
    for (const kind of ["requirement", "deliverable", "internal"]) {
      const path = `${p.id}/${kind}/${n}.txt`;
      ok(await f.storage.from("project-files").upload(path, new TextEncoder().encode(`${n} ${kind}`), { contentType: "text/plain" }));
      ok(await f.from("project_files").insert({ project_id: p.id, kind, path, name: `${n}.txt` }).select());
    }
    const items = [{ description: "Design", quantity: 2, unit_price: 5000 }];
    const inv = { p_id: null, p_client_id: c.id, p_project_id: p.id, p_issue_date: "2026-12-01", p_due_date: "2027-12-15", p_gst_rate: 18, p_notes: "", p_items: items };
    const sent = ok(await f.rpc("save_invoice", inv)), draft = ok(await f.rpc("save_invoice", inv));
    ok(await f.from("invoices").update({ status: "sent" }).eq("id", sent).select());
    ok(await f.from("payments").insert({ invoice_id: sent, amount: 1800 }).select());
    ids[n] = { client: c.id, project: p.id, sent, draft };
  }
});
after(() => be.close());

test("sign-up data cannot grant a role", async () => {
  const me = ok(await people.asha.db.from("profiles").select("role").eq("id", people.asha.id).single());
  assert.equal(me.role, "client");
  blocked(await people.asha.db.from("profiles").update({ role: "founder" }).eq("id", people.asha.id).select());
  blocked(await people.asha.db.rpc("set_user_role", { p_user_id: people.asha.id, p_role: "founder" }));
});

test("a client sees only their own records in every table", async () => {
  const tables = { clients: 1, projects: 1, project_overview: 1, milestones: 1, messages: 1, revision_requests: 1, project_files: 2, invoices: 1, invoice_items: 1, payments: 1, invoice_overview: 1, client_members: 1, profiles: 1 };
  for (const [table, n] of Object.entries(tables)) {
    const rows = ok(await people.asha.db.from(table).select("*"));
    assert.equal(rows.length, n, `${table} returned ${rows.length} rows`);
    assert.ok(!JSON.stringify(rows).includes(ids.bala.client) && !JSON.stringify(rows).includes(ids.bala.project), `${table} leaked the other client`);
  }
});

test("asking for another client's records by id returns nothing", async () => {
  const db = people.asha.db, b = ids.bala;
  blocked(await db.from("clients").select().eq("id", b.client));
  blocked(await db.from("projects").select().eq("id", b.project));
  for (const t of ["milestones", "messages", "revision_requests", "project_files"]) blocked(await db.from(t).select().eq("project_id", b.project));
  blocked(await db.from("invoice_overview").select().eq("id", b.sent));
  blocked(await db.from("payments").select().eq("invoice_id", b.sent));
});

test("a client cannot write into another client's project", async () => {
  const db = people.asha.db, p = ids.bala.project;
  blocked(await db.from("messages").insert({ project_id: p, body: "hi" }).select());
  blocked(await db.from("revision_requests").insert({ project_id: p, title: "hi" }).select());
  blocked(await db.from("project_files").insert({ project_id: p, kind: "requirement", path: `${p}/requirement/x.txt`, name: "x" }).select());
  assert.ok((await db.storage.from("project-files").upload(`${p}/requirement/x.txt`, new Uint8Array([1]))).error);
  assert.ok((await db.storage.from("project-files").createSignedUrl(`${p}/deliverable/bala.txt`, 60)).error);
  assert.ok((await db.storage.from("project-files").download(`${p}/requirement/bala.txt`)).error);
});

test("a client can use their own portal", async () => {
  const db = people.asha.db, p = ids.asha.project;
  const m = ok(await db.from("messages").insert({ project_id: p, body: "Looks good", from_agency: true, sender_name: "Founder", sender_id: people.founder.id }).select().single());
  assert.deepEqual([m.from_agency, m.sender_name, m.sender_id], [false, "asha", people.asha.id], "the message must be signed by the real sender");
  const r = ok(await db.from("revision_requests").insert({ project_id: p, title: "Bigger logo", status: "resolved", response: "done" }).select().single());
  assert.deepEqual([r.status, r.response], ["open", ""]);
  ok(await db.storage.from("project-files").upload(`${p}/requirement/logo.txt`, new TextEncoder().encode("logo")));
  ok(await db.from("project_files").insert({ project_id: p, kind: "requirement", path: `${p}/requirement/logo.txt`, name: "logo.txt" }).select());
  const link = ok(await db.storage.from("project-files").createSignedUrl(`${p}/deliverable/asha.txt`, 60));
  assert.equal(await (await fetch(link.signedUrl)).text(), "asha deliverable");
});

test("internal material and drafts stay internal", async () => {
  const db = people.asha.db, p = ids.asha.project;
  for (const t of ["notes", "tasks", "leads", "meetings", "enquiries", "enquiry_files"]) assert.equal(ok(await db.from(t).select()).length, 0, t);
  assert.ok((await db.storage.from("project-files").createSignedUrl(`${p}/internal/asha.txt`, 60)).error);
  assert.ok((await db.storage.from("project-files").upload(`${p}/deliverable/fake.txt`, new Uint8Array([1]))).error);
  blocked(await db.from("project_files").insert({ project_id: p, kind: "deliverable", path: `${p}/deliverable/fake.txt`, name: "x" }).select());
  blocked(await db.from("invoices").select().eq("id", ids.asha.draft));
});

test("a client cannot change projects, milestones, invoices or payments", async () => {
  const db = people.asha.db, a = ids.asha;
  blocked(await db.from("projects").update({ progress: 100 }).eq("id", a.project).select());
  blocked(await db.from("milestones").update({ status: "done" }).eq("project_id", a.project).select());
  blocked(await db.from("invoices").update({ status: "void" }).eq("id", a.sent).select());
  blocked(await db.from("payments").insert({ invoice_id: a.sent, amount: 1 }).select());
  blocked(await db.from("client_members").insert({ client_id: ids.bala.client, user_id: people.asha.id }).select());
  blocked(await db.from("projects").delete().eq("id", a.project).select());
  blocked(await db.rpc("convert_lead", { p_lead_id: randomUUID(), p_project_name: "x" }));
});

test("a login with no client record sees nothing", async () => {
  for (const t of ["clients", "projects", "messages", "invoices", "project_files"]) assert.equal(ok(await people.stranger.db.from(t).select()).length, 0, t);
});

test("visitors reach published website content and nothing else", async () => {
  assert.equal(ok(await anon.from("founders").select()).length, 3);
  for (const t of ["profiles", "clients", "projects", "enquiries", "leads", "invoices", "messages", "notes", "payments", "invoice_overview", "project_overview", "revenue_by_month"]) assert.ok((await anon.from(t).select()).error, t);
  assert.ok((await anon.from("enquiries").insert({ full_name: "Bot", email: "b@example.test", phone: "9999999999", services: ["x"], description: "spam spam spam" })).error);
  assert.ok((await anon.rpc("hit_rate_limit", { p_key: "x", p_limit: 1, p_window_seconds: 60 })).error);
  assert.ok((await anon.from("site_content").insert({ key: "hero_intro", value: "x" })).error);
  ok(await people.founder.db.from("portfolio_items").insert({ slug: "draft-item", title: "Draft" }).select());
  assert.equal(ok(await anon.from("portfolio_items").select()).length, 0);
});

test("team members do the work but not the money, content or roles", async () => {
  const db = people.team.db;
  assert.equal(ok(await db.from("projects").select()).length, 2);
  ok(await db.from("tasks").insert({ title: "Write copy", assignee_id: people.founder.id }).select());
  assert.equal(ok(await db.from("invoice_overview").select()).length, 0);
  assert.equal(ok(await db.from("payments").select()).length, 0);
  blocked(await db.rpc("save_invoice", { p_id: null, p_client_id: ids.asha.client, p_project_id: null, p_issue_date: "2026-12-01", p_due_date: "2026-12-15", p_gst_rate: 0, p_notes: "", p_items: [{ description: "x", quantity: 1, unit_price: 1 }] }));
  blocked(await db.from("site_content").insert({ key: "hero_intro", value: "x" }).select());
  blocked(await db.from("founders").update({ name: "x" }).eq("slug", "ranjit").select());
  blocked(await db.rpc("set_user_role", { p_user_id: people.asha.id, p_role: "founder" }));
  blocked(await db.from("client_members").insert({ client_id: ids.bala.client, user_id: people.stranger.id }).select());
});

test("founders change roles, but not their own", async () => {
  const db = people.founder.db;
  ok(await db.rpc("set_user_role", { p_user_id: people.stranger.id, p_role: "team" }));
  assert.equal(ok(await people.stranger.db.from("projects").select()).length, 2);
  ok(await db.rpc("set_user_role", { p_user_id: people.stranger.id, p_role: "client" }));
  assert.equal(ok(await people.stranger.db.from("projects").select()).length, 0);
  assert.ok((await db.rpc("set_user_role", { p_user_id: people.founder.id, p_role: "client" })).error);
});

test("money adds up and cannot be overpaid", async () => {
  const db = people.founder.db;
  const i = ok(await db.from("invoice_overview").select().eq("id", ids.asha.sent).single());
  assert.deepEqual([Number(i.subtotal), Number(i.gst), Number(i.total), Number(i.paid), Number(i.balance), i.state], [10000, 1800, 11800, 1800, 10000, "part_paid"]);
  assert.match(i.number, /^MW-2627-\d{4}$/);
  assert.match((await db.from("payments").insert({ invoice_id: i.id, amount: 10000.01 })).error.message, /more than the balance/);
  assert.ok((await db.from("payments").insert({ invoice_id: ids.asha.draft, amount: 1 })).error, "a draft cannot be paid");
  ok(await db.from("payments").insert({ invoice_id: i.id, amount: 10000 }).select());
  assert.equal(ok(await db.from("invoice_overview").select("state").eq("id", i.id).single()).state, "paid");
  assert.ok((await db.rpc("save_invoice", { p_id: i.id, p_client_id: ids.asha.client, p_project_id: null, p_issue_date: "2026-12-01", p_due_date: "2026-12-15", p_gst_rate: 0, p_notes: "", p_items: [{ description: "x", quantity: 1, unit_price: 1 }] })).error, "a sent invoice is locked");
  assert.ok((await db.rpc("save_invoice", { p_id: null, p_client_id: ids.asha.client, p_project_id: ids.bala.project, p_issue_date: "2026-12-01", p_due_date: "2026-12-15", p_gst_rate: 0, p_notes: "", p_items: [{ description: "x", quantity: 1, unit_price: 1 }] })).error, "projects cannot cross clients");
});

test("an enquiry becomes a lead, then a client and a project", async () => {
  const id = randomUUID();
  ok(await service.from("enquiries").insert({ id, full_name: "Meena Rao", business_name: "Rao Dental", email: "meena@example.test", phone: "9876543210", services: ["AI Automation"], description: "Please automate reminders", deadline: "2030-01-01" }).select());
  const db = people.founder.db;
  const lead = ok(await db.from("leads").select().eq("enquiry_id", id).single());
  assert.equal(lead.stage, "new_lead");
  const project = ok(await db.rpc("convert_lead", { p_lead_id: lead.id, p_project_name: "Reminders" }));
  assert.equal(ok(await db.rpc("convert_lead", { p_lead_id: lead.id, p_project_name: "Again" })), project, "converting twice must not duplicate");
  assert.equal(ok(await db.from("enquiries").select("status").eq("id", id).single()).status, "converted");
  assert.equal(ok(await db.from("project_overview").select("client_name").eq("id", project).single()).client_name, "Rao Dental");
});

test("AI calls are for founders and the team only", async () => {
  const call = ok(await service.from("calls").insert({ caller_name: "Ravi", phone: "9000000000", seconds: 60, transcript: [{ who: "agent", text: "Hello" }, { who: "caller", text: "Hi" }] }).select().single());
  assert.equal(call.spoke, true);
  for (const db of [anon, people.asha.db, people.stranger.db]) {
    blocked(await db.from("calls").select());
    blocked(await db.from("call_stats").select());
    blocked(await db.from("calls").insert({ caller_name: "x" }).select("id"));
    blocked(await db.from("calls").update({ status: "done" }).eq("id", call.id).select("id"));
    blocked(await db.from("calls").delete().eq("id", call.id).select("id"));
  }
  const team = people.team.db;
  ok(await team.from("calls").update({ status: "done" }).eq("id", call.id).select().single());
  blocked(await team.from("calls").update({ need: "changed" }).eq("id", call.id).select("id"));
  blocked(await team.from("calls").delete().eq("id", call.id).select("id"));
  assert.deepEqual(ok(await team.from("call_stats").select("calls,spoke,details,seconds")), [{ calls: 1, spoke: 1, details: 1, seconds: 60 }]);
  assert.equal(ok(await people.founder.db.from("calls").delete().eq("id", call.id).select("id")).length, 1);
});

test("the rate limit closes after the allowed number", async () => {
  const hit = async () => ok(await service.rpc("hit_rate_limit", { p_key: "t", p_limit: 2, p_window_seconds: 60 }));
  assert.deepEqual([await hit(), await hit(), await hit()], [true, true, false]);
});
