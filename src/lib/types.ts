/** Rows as the API returns them. Kept by hand to match supabase/migrations. */
export type Id = string;

export const leadStages = [
  ["new_lead", "New Lead"], ["contacted", "Contacted"], ["meeting_scheduled", "Meeting Scheduled"], ["proposal_sent", "Proposal Sent"],
  ["negotiation", "Negotiation"], ["confirmed", "Confirmed"], ["in_progress", "In Progress"], ["completed", "Completed"], ["lost", "Lost"],
] as const;
export type LeadStage = (typeof leadStages)[number][0];

export const projectStatuses = [["planning", "Planning"], ["active", "Active"], ["on_hold", "On hold"], ["review", "In review"], ["completed", "Completed"], ["cancelled", "Cancelled"]] as const;
export const taskStatuses = [["todo", "To do"], ["doing", "Doing"], ["done", "Done"]] as const;
export const priorities = [["low", "Low"], ["normal", "Normal"], ["high", "High"]] as const;
export const milestoneStatuses = [["upcoming", "Upcoming"], ["in_progress", "In progress"], ["done", "Done"]] as const;
export const revisionStatuses = [["open", "Open"], ["in_progress", "In progress"], ["resolved", "Resolved"], ["declined", "Declined"]] as const;
export const fileKinds = [["deliverable", "Deliverable (client can download)"], ["requirement", "Requirement (client can see)"], ["internal", "Internal (founders and team only)"]] as const;
export const enquiryStatuses = [["new", "New"], ["read", "Read"], ["converted", "Became a project"], ["spam", "Spam"]] as const;
export const callStatuses = [["new", "New"], ["done", "Handled"]] as const;
export const invoiceStates: Record<string, string> = { draft: "Draft", due: "Due", part_paid: "Part paid", overdue: "Overdue", paid: "Paid", void: "Cancelled" };

export type Enquiry = { id: Id; full_name: string; business_name: string; email: string; phone: string; services: string[]; budget_range: string; deadline: string | null; description: string; status: string; notified_at: string | null; notify_error: string | null; created_at: string };
export type Call = { id: Id; status: string; caller_name: string; business_name: string; phone: string; email: string; need: string; call_back_time: string; transcript: { who: "caller" | "agent"; text: string }[]; seconds: number; lead_id: Id | null; started_at: string };
export type EnquiryFile = { id: Id; enquiry_id: Id; path: string; name: string; size_bytes: number; mime: string };
export type Lead = { id: Id; title: string; contact_name: string; email: string; phone: string; stage: LeadStage; position: number; value_inr: number | null; owner_id: Id | null; client_id: Id | null; enquiry_id: Id | null; next_step: string; created_at: string; updated_at: string };
export type Client = { id: Id; name: string; business_name: string; email: string; phone: string; gstin: string; address: string; created_at: string };
export type Project = { id: Id; client_id: Id; lead_id: Id | null; name: string; service: string; summary: string; status: string; progress: number; owner_id: Id | null; start_date: string | null; deadline: string | null; created_at: string; client_name: string; milestone_count: number; milestones_done: number; open_revisions: number };
export type Milestone = { id: Id; project_id: Id; title: string; due_date: string | null; status: string; position: number };
export type Task = { id: Id; project_id: Id | null; title: string; details: string; assignee_id: Id | null; status: string; priority: string; due_date: string | null; created_at: string };
export type Meeting = { id: Id; title: string; starts_at: string; duration_minutes: number; location: string; client_id: Id | null; lead_id: Id | null; agenda: string };
export type Note = { id: Id; body: string; author_name: string; author_id: Id | null; created_at: string };
export type ProjectFile = { id: Id; project_id: Id; kind: string; path: string; name: string; size_bytes: number; uploaded_by_name: string; created_at: string };
export type Revision = { id: Id; project_id: Id; title: string; details: string; status: string; response: string; requested_by_name: string; created_at: string };
export type Message = { id: Id; project_id: Id; sender_name: string; from_agency: boolean; body: string; created_at: string };
export type Invoice = { id: Id; number: string; client_id: Id; project_id: Id | null; status: string; issue_date: string; due_date: string; gst_rate: number; notes: string; client_name: string; project_name: string | null; subtotal: number; gst: number; total: number; paid: number; balance: number; state: string };
export type InvoiceItem = { id: Id; invoice_id: Id; description: string; quantity: number; unit_price: number; position: number };
export type Payment = { id: Id; invoice_id: Id; amount: number; paid_on: string; method: string; reference: string };
export type Profile = { id: Id; email: string; full_name: string; phone: string; role: "founder" | "team" | "client"; created_at: string };

export const label = (list: readonly (readonly [string, string])[], value: string) => list.find(([v]) => v === value)?.[1] ?? value;
