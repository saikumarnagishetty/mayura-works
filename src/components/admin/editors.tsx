"use client";

import { saveClient, saveLead, saveMeeting, saveMilestone, savePortfolio, saveProject, saveTask, inviteClient, inviteStaff, addPayment, convertLead } from "@/app/admin/actions";
import { Area, Field, Form, Modal, Select } from "@/components/dash/form";
import { services } from "@/content/services";
import { localInput, today } from "@/lib/format";
import type { PortfolioItem } from "@/lib/site";
import { leadStages, priorities, projectStatuses, taskStatuses, type Client, type Lead, type Meeting, type Milestone, type Project, type Task } from "@/lib/types";

/* Forms for adding and editing records. The same fields serve both, so they can never drift apart. */

type Opt = readonly (readonly [string, string, ...string[]])[];
const pairs = (o: Opt) => o.map(([v, l]) => [v, l] as const);
const serviceNames = services.map((s) => [s.name, s.name] as const);
const two = "grid gap-4 sm:grid-cols-2";

export function LeadFields({ lead, people }: { lead?: Lead; people: Opt }) {
  return (
    <>
      <Field name="title" label="Lead" defaultValue={lead?.title} hint={lead ? undefined : "For example: Sri Lakshmi Stores, website"} />
      <div className={two}>
        <Field name="contact_name" label="Contact name" defaultValue={lead?.contact_name} />
        <Field name="phone" label="Phone" type="tel" defaultValue={lead?.phone} />
        <Field name="email" label="Email" type="email" defaultValue={lead?.email} />
        <Field name="value_inr" label="Expected value in ₹" inputMode="decimal" defaultValue={lead?.value_inr ?? ""} />
        <Select name="stage" label="Stage" options={leadStages} defaultValue={lead?.stage ?? "new_lead"} />
        <Select name="owner_id" label="Owner" options={pairs(people)} empty="Nobody yet" defaultValue={lead?.owner_id ?? ""} />
      </div>
      <Field name="next_step" label="Next step" defaultValue={lead?.next_step} />
    </>
  );
}
export const NewLead = ({ people }: { people: Opt }) => (
  <Modal open="Add lead" title="Add a lead" main>{(close) => <Form action={saveLead} submit="Add lead" onDone={close}><LeadFields people={people} /></Form>}</Modal>
);
export const ConvertLead = ({ lead }: { lead: Lead }) => (
  <Modal open="Turn into a project" title="Turn this lead into a project" main>
    {() => (
      <Form action={convertLead} hidden={{ id: lead.id }} submit="Create project">
        <p className="text-mute">This creates the client if they are new, opens a project for them, and moves the lead to In Progress.</p>
        <Field name="name" label="Project name" defaultValue={lead.title.replace(": ", ", ")} />
      </Form>
    )}
  </Modal>
);

export function ClientFields({ client }: { client?: Client }) {
  return (
    <>
      <div className={two}>
        <Field name="name" label="Contact name" defaultValue={client?.name} />
        <Field name="business_name" label="Business name" defaultValue={client?.business_name} />
        <Field name="email" label="Email" type="email" defaultValue={client?.email} />
        <Field name="phone" label="Phone" type="tel" defaultValue={client?.phone} />
      </div>
      <Field name="gstin" label="GSTIN" defaultValue={client?.gstin} hint="Printed on their invoices. Leave empty if they have none." />
      <Area name="address" label="Billing address" rows={3} defaultValue={client?.address} />
    </>
  );
}
export const NewClient = () => (
  <Modal open="Add client" title="Add a client" main>{(close) => <Form action={saveClient} submit="Add client" onDone={close}><ClientFields /></Form>}</Modal>
);
export const InviteClient = ({ client }: { client: Client }) => (
  <Modal open="Invite to portal" title="Invite to the client portal">
    {(close) => (
      <Form action={inviteClient} hidden={{ client_id: client.id }} submit="Create login" onDone={close}>
        <p className="text-mute">They will see only the projects, files and invoices of {client.business_name || client.name}.</p>
        <Field name="full_name" label="Their name" defaultValue={client.name} />
        <Field name="email" label="Their email" type="email" defaultValue={client.email} />
      </Form>
    )}
  </Modal>
);
export const InviteStaff = () => (
  <Modal open="Add a person" title="Add a founder or team member" main>
    {(close) => (
      <Form action={inviteStaff} submit="Create login" onDone={close}>
        <Field name="full_name" label="Name" />
        <Field name="email" label="Email" type="email" />
        <Select name="role" label="Role" options={[["team", "Team: projects and leads, no money"], ["founder", "Founder: everything"]]} />
      </Form>
    )}
  </Modal>
);

export function ProjectFields({ project, clients, people, clientId }: { project?: Project; clients: Opt; people: Opt; clientId?: string }) {
  return (
    <>
      <Field name="name" label="Project name" defaultValue={project?.name} />
      <div className={two}>
        <Select name="client_id" label="Client" options={pairs(clients)} empty="Choose a client" defaultValue={project?.client_id ?? clientId ?? ""} />
        <Select name="service" label="Service" options={serviceNames} empty="Not set" defaultValue={project?.service ?? ""} />
        <Select name="status" label="Status" options={projectStatuses} defaultValue={project?.status ?? "planning"} />
        <Field name="progress" label="Progress, 0 to 100" type="number" min={0} max={100} defaultValue={project?.progress ?? 0} />
        <Field name="start_date" label="Start" type="date" defaultValue={project?.start_date ?? today()} />
        <Field name="deadline" label="Deadline" type="date" defaultValue={project?.deadline ?? ""} />
        <Select name="owner_id" label="Lead founder" options={pairs(people)} empty="Not set" defaultValue={project?.owner_id ?? ""} />
      </div>
      <Area name="summary" label="Summary" hint="The client sees this in their portal." defaultValue={project?.summary} />
    </>
  );
}
export const NewProject = (p: { clients: Opt; people: Opt; clientId?: string }) => (
  <Modal open="Add project" title="Add a project" main>{() => <Form action={saveProject} submit="Create project"><ProjectFields {...p} /></Form>}</Modal>
);

export const MilestoneEditor = ({ milestone, projectId, position }: { milestone?: Milestone; projectId: string; position: number }) => (
  <Modal open={milestone ? "Edit" : "Add milestone"} title={milestone ? "Edit milestone" : "Add a milestone"}>
    {(close) => (
      <Form action={saveMilestone} hidden={{ id: milestone?.id, project_id: projectId, position: String(milestone?.position ?? position) }} submit={milestone ? "Save" : "Add milestone"} onDone={close}>
        <Field name="title" label="Milestone" defaultValue={milestone?.title} />
        <Field name="due_date" label="Due" type="date" defaultValue={milestone?.due_date ?? ""} />
      </Form>
    )}
  </Modal>
);

export const TaskEditor = ({ task, people, projects, projectId, me }: { task?: Task; people: Opt; projects?: Opt; projectId?: string; me?: string }) => (
  <Modal open={task ? "Edit" : "Add task"} title={task ? "Edit task" : "Add a task"} main={!task}>
    {(close) => (
      <Form action={saveTask} hidden={{ id: task?.id, ...(projects ? {} : { project_id: projectId }) }} submit={task ? "Save" : "Add task"} onDone={close}>
        <Field name="title" label="Task" defaultValue={task?.title} />
        <div className={two}>
          <Select name="assignee_id" label="Assigned to" options={pairs(people)} empty="Nobody yet" defaultValue={task?.assignee_id ?? me ?? ""} />
          <Field name="due_date" label="Due" type="date" defaultValue={task?.due_date ?? ""} />
          <Select name="priority" label="Priority" options={priorities} defaultValue={task?.priority ?? "normal"} />
          <Select name="status" label="Status" options={taskStatuses} defaultValue={task?.status ?? "todo"} />
        </div>
        {projects && <Select name="project_id" label="Project" options={pairs(projects)} empty="No project" defaultValue={task?.project_id ?? ""} />}
        <Area name="details" label="Details" defaultValue={task?.details} />
      </Form>
    )}
  </Modal>
);

export const MeetingEditor = ({ meeting, clients, leads, leadId, clientId }: { meeting?: Meeting; clients: Opt; leads: Opt; leadId?: string; clientId?: string }) => (
  <Modal open={meeting ? "Edit" : "Add meeting"} title={meeting ? "Edit meeting" : "Add a meeting"} main={!meeting && !leadId && !clientId}>
    {(close) => (
      <Form action={saveMeeting} hidden={{ id: meeting?.id }} submit={meeting ? "Save" : "Add meeting"} onDone={close}>
        <Field name="title" label="Meeting" defaultValue={meeting?.title} />
        <div className={two}>
          <Field name="starts_at" label="Starts, Indian time" type="datetime-local" defaultValue={meeting ? localInput(meeting.starts_at) : ""} />
          <Field name="duration_minutes" label="Minutes" type="number" min={5} max={600} defaultValue={meeting?.duration_minutes ?? 30} />
          <Select name="client_id" label="Client" options={pairs(clients)} empty="None" defaultValue={meeting?.client_id ?? clientId ?? ""} />
          <Select name="lead_id" label="Lead" options={pairs(leads)} empty="None" defaultValue={meeting?.lead_id ?? leadId ?? ""} />
        </div>
        <Field name="location" label="Place or video link" defaultValue={meeting?.location} />
        <Area name="agenda" label="Agenda" defaultValue={meeting?.agenda} />
      </Form>
    )}
  </Modal>
);

export const PaymentEditor = ({ invoiceId, balance }: { invoiceId: string; balance: number }) => (
  <Modal open="Record payment" title="Record a payment" main>
    {(close) => (
      <Form action={addPayment} hidden={{ invoice_id: invoiceId }} submit="Record payment" onDone={close}>
        <p className="text-mute">Use this after the money has reached your account. It does not collect anything.</p>
        <div className={two}>
          <Field name="amount" label="Amount in ₹" inputMode="decimal" defaultValue={balance} />
          <Field name="paid_on" label="Received on" type="date" defaultValue={today()} />
          <Select name="method" label="How" options={["UPI", "Bank transfer", "Card", "Cash", "Cheque"].map((m) => [m, m] as const)} />
          <Field name="reference" label="Reference" hint="UTR or cheque number" />
        </div>
      </Form>
    )}
  </Modal>
);

export const PortfolioEditor = ({ item }: { item?: PortfolioItem }) => (
  <Modal open={item ? "Edit" : "Add work"} title={item ? "Edit work" : "Add work"} main={!item}>
    {(close) => (
      <Form action={savePortfolio} hidden={{ id: item?.id }} submit={item ? "Save" : "Add work"} onDone={close}>
        <Field name="title" label="Title" defaultValue={item?.title} />
        <div className={two}>
          <Select name="kind" label="What is it?" options={[["concept", "Concept project"], ["client", "Real client project"]]} defaultValue={item && !item.is_concept ? "client" : "concept"} hint="Concepts are always labelled as concepts on the website." />
          <Field name="client_name" label="Client name" defaultValue={item?.client_name} hint="Only for real client work, with their permission." />
          <Select name="service" label="Service" options={serviceNames} empty="Not set" defaultValue={item?.service ?? ""} />
          <Field name="position" label="Order" type="number" min={0} max={999} defaultValue={item?.position ?? 0} hint="Lower numbers come first." />
        </div>
        <Area name="summary" label="Summary" rows={3} defaultValue={item?.summary} />
        <Field name="link_url" label="Link" type="url" placeholder="https://" defaultValue={item?.link_url ?? ""} />
        <Field name="cover" label={item?.cover_url ? "Replace the picture" : "Picture"} type="file" accept="image/jpeg,image/png,image/webp" hint="JPG, PNG or WebP, up to 4 MB. Wide pictures look best." />
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="published" value="yes" defaultChecked={item?.published} className="h-5 w-5 accent-gold" />Show on the website</label>
      </Form>
    )}
  </Modal>
);
