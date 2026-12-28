-- MAYURA WORKS: tables, types, views and business rules.
-- Access rules live in 20261228000200_security.sql.

create schema if not exists private;

-- ---------------------------------------------------------------- types
create type public.app_role as enum ('founder', 'team', 'client');
create type public.enquiry_status as enum ('new', 'read', 'converted', 'spam');
create type public.lead_stage as enum (
  'new_lead', 'contacted', 'meeting_scheduled', 'proposal_sent', 'negotiation',
  'confirmed', 'in_progress', 'completed', 'lost'
);
create type public.project_status as enum ('planning', 'active', 'on_hold', 'review', 'completed', 'cancelled');
create type public.task_status as enum ('todo', 'doing', 'done');
create type public.task_priority as enum ('low', 'normal', 'high');
create type public.milestone_status as enum ('upcoming', 'in_progress', 'done');
create type public.invoice_status as enum ('draft', 'sent', 'void');
create type public.file_kind as enum ('requirement', 'deliverable', 'internal');
create type public.revision_status as enum ('open', 'in_progress', 'resolved', 'declined');

-- ---------------------------------------------------------------- people
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text not null default '',
  role public.app_role not null default 'client',
  created_at timestamptz not null default now()
);
comment on column public.profiles.role is 'Never taken from sign-up data. Changed only by the service role or by a founder through set_user_role().';

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  business_name text not null default '' check (char_length(business_name) <= 160),
  email text not null default '',
  phone text not null default '',
  gstin text not null default '',
  address text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.client_members (
  client_id uuid not null references public.clients (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (client_id, user_id)
);
create index client_members_user_idx on public.client_members (user_id);

-- ---------------------------------------------------------------- enquiries and leads
create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  business_name text not null default '' check (char_length(business_name) <= 160),
  email text not null check (char_length(email) <= 200),
  phone text not null check (char_length(phone) <= 30),
  services text[] not null check (cardinality(services) between 1 and 10),
  budget_range text not null default '',
  deadline date,
  description text not null check (char_length(description) between 10 and 5000),
  status public.enquiry_status not null default 'new',
  notified_at timestamptz,
  notify_error text,
  created_at timestamptz not null default now()
);
create index enquiries_created_idx on public.enquiries (created_at desc);

create table public.enquiry_files (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  path text not null unique,
  name text not null,
  size_bytes bigint not null default 0,
  mime text not null default '',
  created_at timestamptz not null default now()
);
create index enquiry_files_enquiry_idx on public.enquiry_files (enquiry_id);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  contact_name text not null default '',
  email text not null default '',
  phone text not null default '',
  stage public.lead_stage not null default 'new_lead',
  position double precision not null default 0,
  value_inr numeric(12, 2) check (value_inr is null or value_inr >= 0),
  owner_id uuid references public.profiles (id) on delete set null,
  client_id uuid references public.clients (id) on delete set null,
  enquiry_id uuid unique references public.enquiries (id) on delete set null,
  next_step text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leads_stage_idx on public.leads (stage, position);
create index leads_owner_idx on public.leads (owner_id);
create index leads_client_idx on public.leads (client_id);

-- ---------------------------------------------------------------- projects
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete restrict,
  lead_id uuid references public.leads (id) on delete set null,
  name text not null check (char_length(name) between 1 and 200),
  service text not null default '',
  summary text not null default '',
  status public.project_status not null default 'planning',
  progress int not null default 0 check (progress between 0 and 100),
  owner_id uuid references public.profiles (id) on delete set null,
  start_date date,
  deadline date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_client_idx on public.projects (client_id);
create index projects_deadline_idx on public.projects (deadline);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  due_date date,
  status public.milestone_status not null default 'upcoming',
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index milestones_project_idx on public.milestones (project_id, position);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 240),
  details text not null default '',
  assignee_id uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'normal',
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_project_idx on public.tasks (project_id);
create index tasks_assignee_idx on public.tasks (assignee_id, status);

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  starts_at timestamptz not null,
  duration_minutes int not null default 30 check (duration_minutes between 5 and 600),
  location text not null default '',
  client_id uuid references public.clients (id) on delete set null,
  lead_id uuid references public.leads (id) on delete set null,
  agenda text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index meetings_starts_idx on public.meetings (starts_at);

-- Internal notes: staff only, never visible in the client portal.
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('client', 'lead', 'project', 'enquiry')),
  entity_id uuid not null,
  body text not null check (char_length(body) between 1 and 5000),
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null default '',
  created_at timestamptz not null default now()
);
create index notes_entity_idx on public.notes (entity_type, entity_id, created_at desc);

create table public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind public.file_kind not null,
  path text not null unique,
  name text not null check (char_length(name) between 1 and 255),
  size_bytes bigint not null default 0,
  mime text not null default '',
  uploaded_by uuid references public.profiles (id) on delete set null,
  uploaded_by_name text not null default '',
  created_at timestamptz not null default now()
);
create index project_files_project_idx on public.project_files (project_id, created_at desc);

create table public.revision_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  details text not null default '' check (char_length(details) <= 5000),
  status public.revision_status not null default 'open',
  response text not null default '',
  requested_by uuid references public.profiles (id) on delete set null,
  requested_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index revision_requests_project_idx on public.revision_requests (project_id, created_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  sender_name text not null default '',
  from_agency boolean not null default false,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index messages_project_idx on public.messages (project_id, created_at);

-- ---------------------------------------------------------------- money
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  number text unique,
  client_id uuid not null references public.clients (id) on delete restrict,
  project_id uuid references public.projects (id) on delete set null,
  status public.invoice_status not null default 'draft',
  issue_date date not null default current_date,
  due_date date not null default (current_date + 14),
  gst_rate numeric(5, 2) not null default 0 check (gst_rate between 0 and 100),
  notes text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_date >= issue_date)
);
create index invoices_client_idx on public.invoices (client_id);
create index invoices_project_idx on public.invoices (project_id);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 500),
  quantity numeric(10, 2) not null default 1 check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  position int not null default 0
);
create index invoice_items_invoice_idx on public.invoice_items (invoice_id, position);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  paid_on date not null default current_date,
  method text not null default 'UPI',
  reference text not null default '',
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index payments_invoice_idx on public.payments (invoice_id);
create index payments_date_idx on public.payments (paid_on);

create table private.invoice_counters (
  fiscal_year text primary key,
  last_number int not null default 0
);

-- ---------------------------------------------------------------- website content
create table public.site_content (
  key text primary key check (key ~ '^[a-z0-9_]{2,60}$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.founders (
  slug text primary key check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(name) between 1 and 120),
  role text not null default 'Co-Founder',
  bio text not null default '' check (char_length(bio) <= 2000),
  photo_url text,
  links jsonb not null default '[]'::jsonb,
  position int not null default 0,
  updated_at timestamptz not null default now()
);

create table public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  title text not null check (char_length(title) between 1 and 160),
  is_concept boolean not null default true,
  client_name text not null default '',
  service text not null default '',
  summary text not null default '',
  cover_url text,
  link_url text,
  published boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- rate limiting
create table private.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits int not null default 0
);

-- ================================================================= functions

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['clients', 'leads', 'projects', 'tasks', 'invoices', 'revision_requests', 'site_content', 'founders', 'portfolio_items']
  loop
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function private.touch_updated_at()', t);
  end loop;
end $$;

-- Every new login starts as a client with access to nothing.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- A new enquiry appears in the pipeline straight away.
create or replace function private.lead_from_enquiry()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.leads (title, contact_name, email, phone, enquiry_id, position)
  values (
    left(coalesce(nullif(new.business_name, ''), new.full_name) || ': ' || new.services[1], 200),
    new.full_name, new.email, new.phone, new.id,
    coalesce((select min(position) from public.leads where stage = 'new_lead'), 0) - 1
  );
  return new;
end $$;

create trigger enquiry_creates_lead
  after insert on public.enquiries
  for each row execute function private.lead_from_enquiry();

-- Names and sides on messages, files, notes and revisions come from the signed-in
-- profile, so a client cannot write a message that looks like it came from the agency.
create or replace function private.stamp_author()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = (select auth.uid());
  if tg_table_name = 'messages' then
    if p.id is not null then
      new.sender_id := p.id;
      new.sender_name := coalesce(nullif(p.full_name, ''), p.email);
      new.from_agency := p.role in ('founder', 'team');
    end if;
  elsif tg_table_name = 'notes' then
    if p.id is not null then
      new.author_id := p.id;
      new.author_name := coalesce(nullif(p.full_name, ''), p.email);
    end if;
  elsif tg_table_name = 'project_files' then
    if p.id is not null then
      new.uploaded_by := p.id;
      new.uploaded_by_name := coalesce(nullif(p.full_name, ''), p.email);
    end if;
  elsif tg_table_name = 'revision_requests' then
    if p.id is not null then
      new.requested_by := p.id;
      new.requested_by_name := coalesce(nullif(p.full_name, ''), p.email);
      if p.role = 'client' then
        new.status := 'open';
        new.response := '';
      end if;
    end if;
  end if;
  return new;
end $$;

create trigger stamp_author before insert on public.messages for each row execute function private.stamp_author();
create trigger stamp_author before insert on public.notes for each row execute function private.stamp_author();
create trigger stamp_author before insert on public.project_files for each row execute function private.stamp_author();
create trigger stamp_author before insert on public.revision_requests for each row execute function private.stamp_author();

-- Invoice numbers run in order inside each Indian financial year: MW-2627-0001
create or replace function private.assign_invoice_number()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  y int := extract(year from new.issue_date)::int;
  fy text;
  n int;
begin
  if tg_op = 'UPDATE' then
    new.number := old.number;
    return new;
  end if;
  if extract(month from new.issue_date) < 4 then
    y := y - 1;
  end if;
  fy := lpad((y % 100)::text, 2, '0') || lpad(((y + 1) % 100)::text, 2, '0');
  insert into private.invoice_counters as c (fiscal_year, last_number) values (fy, 1)
    on conflict (fiscal_year) do update set last_number = c.last_number + 1
    returning last_number into n;
  new.number := 'MW-' || fy || '-' || lpad(n::text, 4, '0');
  return new;
end $$;

create trigger assign_invoice_number
  before insert or update on public.invoices
  for each row execute function private.assign_invoice_number();

-- A payment can never be larger than what is still owed.
create or replace function private.check_payment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  inv public.invoices;
  total numeric;
  paid numeric;
begin
  select * into inv from public.invoices where id = new.invoice_id for update;
  if inv.status <> 'sent' then
    raise exception 'Payments can only be recorded on a sent invoice' using errcode = 'P0001';
  end if;
  select round(coalesce(sum(quantity * unit_price), 0) * (1 + inv.gst_rate / 100), 2)
    into total from public.invoice_items where invoice_id = inv.id;
  select coalesce(sum(amount), 0) into paid from public.payments where invoice_id = inv.id;
  if paid + new.amount > total then
    raise exception 'This payment is more than the balance of %', to_char(total - paid, 'FM999999990.00') using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger check_payment before insert on public.payments for each row execute function private.check_payment();

-- Fixed-window rate limit. Returns true while the caller is inside the limit.
create or replace function public.hit_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  delete from private.rate_limits where window_start < now() - interval '2 days';
  insert into private.rate_limits as r (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into n;
  return n <= p_limit;
end $$;

-- ================================================================= views
-- security_invoker makes each view obey the row rules of whoever is asking.

create view public.invoice_overview with (security_invoker = true) as
select
  i.id, i.number, i.client_id, i.project_id, i.status, i.issue_date, i.due_date, i.gst_rate, i.notes, i.created_at,
  coalesce(nullif(c.business_name, ''), c.name) as client_name,
  p.name as project_name,
  t.subtotal,
  round(t.subtotal * i.gst_rate / 100, 2) as gst,
  round(t.subtotal * (1 + i.gst_rate / 100), 2) as total,
  pay.paid,
  round(t.subtotal * (1 + i.gst_rate / 100), 2) - pay.paid as balance,
  case
    when i.status <> 'sent' then i.status::text
    when round(t.subtotal * (1 + i.gst_rate / 100), 2) - pay.paid <= 0 then 'paid'
    when i.due_date < current_date then 'overdue'
    when pay.paid > 0 then 'part_paid'
    else 'due'
  end as state
from public.invoices i
left join public.clients c on c.id = i.client_id
left join public.projects p on p.id = i.project_id
cross join lateral (
  select coalesce(sum(quantity * unit_price), 0)::numeric(14, 2) as subtotal
  from public.invoice_items where invoice_id = i.id
) t
cross join lateral (
  select coalesce(sum(amount), 0)::numeric(14, 2) as paid
  from public.payments where invoice_id = i.id
) pay;

create view public.project_overview with (security_invoker = true) as
select
  p.*,
  coalesce(nullif(c.business_name, ''), c.name) as client_name,
  (select count(*) from public.milestones m where m.project_id = p.id)::int as milestone_count,
  (select count(*) from public.milestones m where m.project_id = p.id and m.status = 'done')::int as milestones_done,
  (select count(*) from public.revision_requests r where r.project_id = p.id and r.status in ('open', 'in_progress'))::int as open_revisions
from public.projects p
left join public.clients c on c.id = p.client_id;

create view public.revenue_by_month with (security_invoker = true) as
select date_trunc('month', paid_on)::date as month, sum(amount)::numeric(14, 2) as received, count(*)::int as payments
from public.payments group by 1;

-- ================================================================= operations

-- Won a lead: create (or reuse) the client and open a project, in one step.
create or replace function public.convert_lead(p_lead_id uuid, p_project_name text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  l public.leads;
  e public.enquiries;
  cid uuid;
  pid uuid;
begin
  select * into l from public.leads where id = p_lead_id;
  if l.id is null then
    raise exception 'Lead not found' using errcode = 'P0002';
  end if;
  select id into pid from public.projects where lead_id = l.id limit 1;
  if pid is not null then
    return pid;
  end if;
  select * into e from public.enquiries where id = l.enquiry_id;
  cid := l.client_id;
  if cid is null and l.email <> '' then
    select id into cid from public.clients where lower(email) = lower(l.email) limit 1;
  end if;
  if cid is null then
    insert into public.clients (name, business_name, email, phone)
    values (coalesce(nullif(l.contact_name, ''), l.title), coalesce(e.business_name, ''), l.email, l.phone)
    returning id into cid;
  end if;
  insert into public.projects (client_id, lead_id, name, service, summary, status, start_date, deadline, owner_id)
  values (cid, l.id, p_project_name, coalesce(e.services[1], ''), coalesce(e.description, ''), 'planning', current_date,
          case when e.deadline >= current_date then e.deadline end, l.owner_id)
  returning id into pid;
  update public.leads set client_id = cid, stage = 'in_progress' where id = l.id;
  if e.id is not null then
    update public.enquiries set status = 'converted' where id = e.id;
  end if;
  return pid;
end $$;

-- Saves an invoice with its lines in one transaction.
create or replace function public.save_invoice(
  p_id uuid, p_client_id uuid, p_project_id uuid, p_issue_date date, p_due_date date,
  p_gst_rate numeric, p_notes text, p_items jsonb
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  iid uuid := p_id;
begin
  if jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one line to the invoice' using errcode = 'P0001';
  end if;
  if p_project_id is not null and not exists (
    select 1 from public.projects where id = p_project_id and client_id = p_client_id
  ) then
    raise exception 'That project belongs to a different client' using errcode = 'P0001';
  end if;
  if iid is null then
    insert into public.invoices (client_id, project_id, issue_date, due_date, gst_rate, notes, created_by)
    values (p_client_id, p_project_id, p_issue_date, p_due_date, p_gst_rate, coalesce(p_notes, ''), (select auth.uid()))
    returning id into iid;
  else
    update public.invoices
      set client_id = p_client_id, project_id = p_project_id, issue_date = p_issue_date, due_date = p_due_date,
          gst_rate = p_gst_rate, notes = coalesce(p_notes, '')
      where id = iid and status = 'draft';
    if not found then
      raise exception 'Only a draft invoice can be edited' using errcode = 'P0001';
    end if;
    delete from public.invoice_items where invoice_id = iid;
  end if;
  insert into public.invoice_items (invoice_id, description, quantity, unit_price, position)
  select iid, x ->> 'description', (x ->> 'quantity')::numeric, (x ->> 'unit_price')::numeric, (ord - 1)::int
  from jsonb_array_elements(p_items) with ordinality as t (x, ord);
  return iid;
end $$;

-- ================================================================= starting content
insert into public.founders (slug, name, role, photo_url, position) values
  ('saikumar', 'Saikumar Nagishetty', 'Co-Founder', '/founders/saikumar.jpg', 1),
  ('ranjit', 'Ranjit', 'Co-Founder', '/founders/ranjit.jpg', 2),
  ('ganesh', 'Ganesh Ravi Chandhu', 'Co-Founder', '/founders/ganesh.jpg', 3);
