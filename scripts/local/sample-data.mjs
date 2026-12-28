/**
 * Made-up records for trying the dashboards on your own computer. Nothing here is a real
 * client, project or payment, and none of it is ever sent to a real database: only
 * "npm run local -- --sample" uses this file, and only when the local database is empty.
 */
import { createClient } from "@supabase/supabase-js";

/** Logins that exist only in the local sample database. */
export const logins = {
  founder: { email: "founder@sample.test", password: "sample-founder-login", name: "Sample Founder", role: "founder", page: "/admin" },
  founder2: { email: "cofounder@sample.test", password: "sample-cofounder-login", name: "Sample Cofounder", role: "founder", page: "/admin" },
  team: { email: "team@sample.test", password: "sample-team-login", name: "Sample Designer", role: "team", page: "/admin" },
  cafe: { email: "cafe@sample.test", password: "sample-cafe-login", name: "Cafe Owner", role: "client", page: "/client" },
  clinic: { email: "clinic@sample.test", password: "sample-clinic-login", name: "Clinic Manager", role: "client", page: "/client" },
};

const ist = (offset = 0) => new Date(Date.now() + 5.5 * 36e5 + offset * 864e5).toISOString().slice(0, 10);
/** The given day of the month, some months back, and never later than today. */
const back = (months, day) => {
  const [y, m] = ist().split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - months, day)).toISOString().slice(0, 10);
  return d > ist() ? ist() : d;
};
const at = (offset, time) => new Date(`${ist(offset)}T${time}:00+05:30`).toISOString();

export async function addSampleData({ url, anonKey, serviceKey }) {
  const open = (key) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const ok = ({ data, error }, what = "") => { if (error) throw new Error(`Sample data, ${what}: ${error.message}`); return data; };
  const service = open(serviceKey);
  const who = {};
  for (const [key, l] of Object.entries(logins)) {
    const { user } = ok(await service.auth.admin.createUser({ email: l.email, password: l.password, email_confirm: true, user_metadata: { full_name: l.name } }), l.email);
    if (l.role !== "client") ok(await service.from("profiles").update({ role: l.role }).eq("id", user.id).select(), "role");
    const db = open(anonKey);
    ok(await db.auth.signInWithPassword({ email: l.email, password: l.password }), "sign in");
    who[key] = { id: user.id, db };
  }
  const f = who.founder.db;
  // one row at a time, so a column that a row leaves out gets its default value
  const add = async (table, rows, db = f) => {
    const out = [];
    for (const row of [rows].flat()) out.push(...ok(await db.from(table).insert(row).select(), table));
    return out;
  };

  // saving an enquiry also creates its lead, as it does on the website
  await add("enquiries", [
    { full_name: "Sample Visitor", business_name: "Sample Bakery", email: "bakery@sample.test", phone: "+91 90000 00001", services: ["Website Design and Development", "SEO"], budget_range: "₹50,000 to ₹1,00,000", description: "Sample enquiry. We have one shop and take orders by phone. We would like a website where people can see the menu and order cakes two days ahead.", deadline: ist(45) },
    { full_name: "Another Visitor", business_name: "", email: "visitor@sample.test", phone: "+91 90000 00002", services: ["Logo and Brand Identity"], budget_range: "Not sure yet", description: "Sample enquiry. I am opening a small yoga studio and need a logo, colours and a sign board design." },
  ], service);
  await add("leads", [
    { title: "Sample Gym, app idea", contact_name: "Gym Owner", phone: "+91 90000 00003", stage: "contacted", value_inr: 180000, owner_id: who.founder.id, next_step: "Send three app examples", position: 1 },
    { title: "Sample School, website", contact_name: "School Office", email: "school@sample.test", stage: "meeting_scheduled", value_inr: 90000, owner_id: who.founder2.id, next_step: "Prepare a sitemap", position: 1 },
    { title: "Sample Jeweller, 3D catalogue", contact_name: "Shop Manager", stage: "proposal_sent", value_inr: 240000, owner_id: who.founder.id, next_step: "Call about the proposal", position: 1 },
    { title: "Sample Builder, walkthrough film", contact_name: "Site Engineer", stage: "negotiation", value_inr: 320000, owner_id: who.founder2.id, position: 1 },
    { title: "Sample Travels, SEO", contact_name: "Travel Desk", stage: "lost", value_inr: 30000, next_step: "Ask again in six months", position: 1 },
  ]);

  const [cafe, clinic] = await add("clients", [
    { name: "Cafe Owner", business_name: "Sample Cafe", email: logins.cafe.email, phone: "+91 90000 00010", address: "12 Example Street\nHyderabad 500001" },
    { name: "Clinic Manager", business_name: "Sample Clinic", email: logins.clinic.email, phone: "+91 90000 00020", address: "8 Example Road\nWarangal 506001" },
  ]);
  await add("client_members", [{ client_id: cafe.id, user_id: who.cafe.id }, { client_id: clinic.id, user_id: who.clinic.id }]);
  const [site, brand, booking] = await add("projects", [
    { client_id: cafe.id, name: "Cafe website", service: "Website Design and Development", status: "active", progress: 60, owner_id: who.founder.id, start_date: ist(-30), deadline: ist(12), summary: "A five page website with the menu, opening hours and table requests." },
    { client_id: cafe.id, name: "Cafe brand kit", service: "Logo and Brand Identity", status: "completed", progress: 100, owner_id: who.founder2.id, start_date: ist(-90), deadline: ist(-40), summary: "Logo, colours and menu card design." },
    { client_id: clinic.id, name: "Appointment booking", service: "SaaS and Business Applications", status: "review", progress: 85, owner_id: who.founder2.id, start_date: ist(-50), deadline: ist(-2), summary: "Patients pick a doctor and a time, and the front desk confirms." },
  ]);
  await add("milestones", [
    { project_id: site.id, title: "Sitemap and wireframes", status: "done", due_date: ist(-20), position: 1 }, { project_id: site.id, title: "Home and menu page design", status: "done", due_date: ist(-8), position: 2 },
    { project_id: site.id, title: "Build all five pages", status: "in_progress", due_date: ist(5), position: 3 }, { project_id: site.id, title: "Testing and launch", status: "upcoming", due_date: ist(12), position: 4 },
    { project_id: booking.id, title: "Booking flow", status: "done", position: 1 }, { project_id: booking.id, title: "Front desk review", status: "in_progress", due_date: ist(-2), position: 2 },
  ]);
  await add("tasks", [
    { project_id: site.id, title: "Compress menu photos", assignee_id: who.founder.id, due_date: ist(1), priority: "high", status: "doing" }, { project_id: site.id, title: "Write the opening hours section", assignee_id: who.team.id, due_date: ist(3) },
    { project_id: booking.id, title: "Fix the reminder message text", assignee_id: who.founder.id, due_date: ist(-1), priority: "high" }, { title: "Update our own price list", assignee_id: who.founder2.id, due_date: ist(9), priority: "low" },
  ]);
  await add("meetings", [
    { title: "Cafe website review", starts_at: at(1, "11:00"), duration_minutes: 45, client_id: cafe.id, location: "Sample Cafe", agenda: "Look at the menu page together" },
    { title: "Clinic handover", starts_at: at(4, "16:30"), duration_minutes: 30, client_id: clinic.id, location: "https://meet.example.com/sample" }, { title: "First call", starts_at: at(-6, "10:00"), duration_minutes: 30, client_id: clinic.id },
  ]);
  await add("messages", { project_id: site.id, body: "The menu page is ready for you to see. Please check the prices." });
  await add("messages", { project_id: site.id, body: "Looks good. The filter coffee price should be 60." }, who.cafe.db);
  await add("messages", { project_id: booking.id, body: "Please try the booking page on your phone." });
  await add("revision_requests", { project_id: site.id, title: "Bigger photos on the home page", details: "The first photo looks small on my phone." }, who.cafe.db);
  await add("notes", { entity_type: "client", entity_id: cafe.id, body: "Prefers calls after 4 pm." });
  for (const [project, kind, name, text] of [[site, "requirement", "menu-prices.txt", "Sample menu prices"], [site, "deliverable", "home-page-notes.txt", "Sample deliverable"], [site, "internal", "costing.txt", "Sample internal costing"], [booking, "deliverable", "user-guide.txt", "Sample user guide"]]) {
    const path = `${project.id}/${kind}/${crypto.randomUUID()}-${name}`, bytes = new TextEncoder().encode(`${text}\n`);
    ok(await f.storage.from("project-files").upload(path, bytes, { contentType: "text/plain" }), name);
    await add("project_files", { project_id: project.id, kind, path, name, size_bytes: bytes.length, mime: "text/plain" });
  }
  // one invoice in every state, with small round amounts
  const bill = async (client, project, issue, due, gst, items, state, paid = []) => {
    const id = ok(await f.rpc("save_invoice", { p_id: null, p_client_id: client.id, p_project_id: project?.id ?? null, p_issue_date: issue, p_due_date: due, p_gst_rate: gst, p_notes: "Sample invoice, not a real bill.", p_items: items }), "invoice");
    if (state !== "draft") ok(await f.from("invoices").update({ status: "sent" }).eq("id", id).select(), "send");
    if (paid.length) await add("payments", paid.map(([amount, paid_on, method]) => ({ invoice_id: id, amount, paid_on, method })));
    if (state === "void") ok(await f.from("invoices").update({ status: "void" }).eq("id", id).select(), "void");
  };
  await bill(cafe, brand, back(4, 3), back(4, 17), 0, [{ description: "Logo and brand kit", quantity: 1, unit_price: 30000 }], "sent", [[10000, back(4, 5), "UPI"], [20000, back(3, 12), "UPI"]]);
  await bill(clinic, booking, back(2, 2), back(2, 16), 18, [{ description: "Booking app, first half", quantity: 1, unit_price: 50000 }], "sent", [[59000, back(2, 14), "Bank transfer"]]);
  await bill(cafe, site, ist(-20), ist(-6), 0, [{ description: "Website design", quantity: 1, unit_price: 20000 }, { description: "Extra page", quantity: 2, unit_price: 2500 }], "sent", [[15000, back(0, 2), "UPI"]]);
  await bill(clinic, booking, ist(-3), ist(11), 18, [{ description: "Booking app, second half", quantity: 1, unit_price: 50000 }], "sent");
  await bill(cafe, site, ist(), ist(14), 0, [{ description: "Website launch support", quantity: 1, unit_price: 8000 }], "draft");
}
