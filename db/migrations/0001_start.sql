-- MAYURA WORKS on Cloudflare D1 (SQLite): tables, views and business rules.
-- Who may see and change what is in src/lib/db/rules.ts. Times are UTC text, "today" is Indian time.

-- ---------------------------------------------------------------- people and logins
create table profiles (
  id text primary key,
  email text not null unique,
  full_name text not null default '',
  phone text not null default '',
  role text not null default 'client' check (role in ('founder', 'team', 'client')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- These three are used only by src/lib/db/logins.ts. No dashboard request can reach them.
create table logins (
  user_id text primary key references profiles (id) on delete cascade,
  password_hash text
);
create table sessions (
  token_hash text primary key,
  user_id text not null references profiles (id) on delete cascade,
  expires_at text not null
);
create index sessions_user_idx on sessions (user_id);
create table login_links (
  token_hash text primary key,
  user_id text not null references profiles (id) on delete cascade,
  type text not null check (type in ('invite', 'recovery')),
  expires_at text not null
);

create table clients (
  id text primary key,
  name text not null check (length(name) between 1 and 160),
  business_name text not null default '' check (length(business_name) <= 160),
  email text not null default '',
  phone text not null default '',
  gstin text not null default '',
  address text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table client_members (
  client_id text not null references clients (id) on delete cascade,
  user_id text not null references profiles (id) on delete cascade,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (client_id, user_id)
);
create index client_members_user_idx on client_members (user_id);

-- ---------------------------------------------------------------- enquiries and leads
create table enquiries (
  id text primary key,
  full_name text not null check (length(full_name) between 2 and 120),
  business_name text not null default '' check (length(business_name) <= 160),
  email text not null check (length(email) <= 200),
  phone text not null check (length(phone) <= 30),
  services text not null check (json_valid(services) and json_array_length(services) between 1 and 10),
  budget_range text not null default '',
  deadline text,
  description text not null check (length(description) between 10 and 5000),
  status text not null default 'new' check (status in ('new', 'read', 'converted', 'spam')),
  notified_at text,
  notify_error text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index enquiries_created_idx on enquiries (created_at desc);

create table enquiry_files (
  id text primary key,
  enquiry_id text not null references enquiries (id) on delete cascade,
  path text not null unique,
  name text not null,
  size_bytes integer not null default 0,
  mime text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index enquiry_files_enquiry_idx on enquiry_files (enquiry_id);

create table leads (
  id text primary key,
  title text not null check (length(title) between 1 and 200),
  contact_name text not null default '',
  email text not null default '',
  phone text not null default '',
  stage text not null default 'new_lead' check (stage in ('new_lead', 'contacted', 'meeting_scheduled', 'proposal_sent', 'negotiation', 'confirmed', 'in_progress', 'completed', 'lost')),
  position real not null default 0,
  value_inr real check (value_inr is null or value_inr >= 0),
  owner_id text references profiles (id) on delete set null,
  client_id text references clients (id) on delete set null,
  enquiry_id text unique references enquiries (id) on delete set null,
  next_step text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index leads_stage_idx on leads (stage, position);
create index leads_owner_idx on leads (owner_id);
create index leads_client_idx on leads (client_id);

-- A new enquiry appears in the pipeline straight away.
create trigger enquiry_creates_lead after insert on enquiries
begin
  insert into leads (id, title, contact_name, email, phone, enquiry_id, position)
  values (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-a' || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
    substr(coalesce(nullif(new.business_name, ''), new.full_name) || ': ' || json_extract(new.services, '$[0]'), 1, 200),
    new.full_name, new.email, new.phone, new.id,
    coalesce((select min(position) from leads where stage = 'new_lead'), 0) - 1
  );
end;

-- ---------------------------------------------------------------- projects
create table projects (
  id text primary key,
  client_id text not null references clients (id) on delete restrict,
  lead_id text unique references leads (id) on delete set null,
  name text not null check (length(name) between 1 and 200),
  service text not null default '',
  summary text not null default '',
  status text not null default 'planning' check (status in ('planning', 'active', 'on_hold', 'review', 'completed', 'cancelled')),
  progress integer not null default 0 check (progress between 0 and 100),
  owner_id text references profiles (id) on delete set null,
  start_date text,
  deadline text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index projects_client_idx on projects (client_id);

create table milestones (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  due_date text,
  status text not null default 'upcoming' check (status in ('upcoming', 'in_progress', 'done')),
  position integer not null default 0,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index milestones_project_idx on milestones (project_id, position);

create table tasks (
  id text primary key,
  project_id text references projects (id) on delete cascade,
  title text not null check (length(title) between 1 and 240),
  details text not null default '',
  assignee_id text references profiles (id) on delete set null,
  created_by text references profiles (id) on delete set null,
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  due_date text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index tasks_project_idx on tasks (project_id);
create index tasks_assignee_idx on tasks (assignee_id, status);

create table meetings (
  id text primary key,
  title text not null check (length(title) between 1 and 200),
  starts_at text not null,
  duration_minutes integer not null default 30 check (duration_minutes between 5 and 600),
  location text not null default '',
  client_id text references clients (id) on delete set null,
  lead_id text references leads (id) on delete set null,
  agenda text not null default '',
  created_by text references profiles (id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index meetings_starts_idx on meetings (starts_at);

-- Internal notes: staff only, never visible in the client portal.
create table notes (
  id text primary key,
  entity_type text not null check (entity_type in ('client', 'lead', 'project', 'enquiry')),
  entity_id text not null,
  body text not null check (length(body) between 1 and 5000),
  author_id text references profiles (id) on delete set null,
  author_name text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index notes_entity_idx on notes (entity_type, entity_id, created_at desc);

create table project_files (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  kind text not null check (kind in ('requirement', 'deliverable', 'internal')),
  path text not null unique,
  name text not null check (length(name) between 1 and 255),
  size_bytes integer not null default 0,
  mime text not null default '',
  uploaded_by text references profiles (id) on delete set null,
  uploaded_by_name text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index project_files_project_idx on project_files (project_id, created_at desc);

create table revision_requests (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  details text not null default '' check (length(details) <= 5000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'declined')),
  response text not null default '',
  requested_by text references profiles (id) on delete set null,
  requested_by_name text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index revision_requests_project_idx on revision_requests (project_id, created_at desc);

create table messages (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  sender_id text references profiles (id) on delete set null,
  sender_name text not null default '',
  from_agency integer not null default 0,
  body text not null check (length(body) between 1 and 5000),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index messages_project_idx on messages (project_id, created_at);

-- ---------------------------------------------------------------- money
create table invoices (
  id text primary key,
  number text unique,
  client_id text not null references clients (id) on delete restrict,
  project_id text references projects (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'sent', 'void')),
  issue_date text not null,
  due_date text not null,
  gst_rate real not null default 0 check (gst_rate between 0 and 100),
  notes text not null default '',
  created_by text references profiles (id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  check (due_date >= issue_date)
);
create index invoices_client_idx on invoices (client_id);
create index invoices_project_idx on invoices (project_id);

create table invoice_items (
  id text primary key,
  invoice_id text not null references invoices (id) on delete cascade,
  description text not null check (length(description) between 1 and 500),
  quantity real not null default 1 check (quantity > 0),
  unit_price real not null check (unit_price >= 0),
  position integer not null default 0
);
create index invoice_items_invoice_idx on invoice_items (invoice_id, position);

create table payments (
  id text primary key,
  invoice_id text not null references invoices (id) on delete restrict,
  amount real not null check (amount > 0),
  paid_on text not null default (date('now', '+330 minutes')),
  method text not null default 'UPI',
  reference text not null default '',
  recorded_by text references profiles (id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index payments_invoice_idx on payments (invoice_id);
create index payments_date_idx on payments (paid_on);

create table invoice_counters (fiscal_year text primary key, last_number integer not null default 0);

-- Invoice numbers run in order inside each Indian financial year: MW-2627-0001
create trigger assign_invoice_number after insert on invoices
begin
  insert or ignore into invoice_counters (fiscal_year)
    values (printf('%02d%02d', (strftime('%Y', new.issue_date, '-3 months')) % 100, (strftime('%Y', new.issue_date, '-3 months') + 1) % 100));
  update invoice_counters set last_number = last_number + 1
    where fiscal_year = printf('%02d%02d', (strftime('%Y', new.issue_date, '-3 months')) % 100, (strftime('%Y', new.issue_date, '-3 months') + 1) % 100);
  update invoices set number = (
    select 'MW-' || fiscal_year || '-' || printf('%04d', last_number) from invoice_counters
    where fiscal_year = printf('%02d%02d', (strftime('%Y', new.issue_date, '-3 months')) % 100, (strftime('%Y', new.issue_date, '-3 months') + 1) % 100)
  ) where id = new.id;
end;
create trigger keep_invoice_number before update of number on invoices when old.number is not null and new.number is not old.number
begin
  select raise(abort, 'RULE:An invoice number cannot be changed');
end;

-- Amounts are added up in whole paise, so rounding never drifts.
create view invoice_overview as
with items as (
  select invoice_id, (sum(cast(round(quantity * 100) as integer) * cast(round(unit_price * 100) as integer)) + 50) / 100 as paise from invoice_items group by invoice_id
), received as (
  select invoice_id, sum(cast(round(amount * 100) as integer)) as paise from payments group by invoice_id
), sums as (
  select i.*, coalesce(t.paise, 0) as sub, (coalesce(t.paise, 0) * cast(round(i.gst_rate * 100) as integer) + 5000) / 10000 as tax, coalesce(r.paise, 0) as got
  from invoices i left join items t on t.invoice_id = i.id left join received r on r.invoice_id = i.id
)
select
  s.id, s.number, s.client_id, s.project_id, s.status, s.issue_date, s.due_date, s.gst_rate, s.notes, s.created_at,
  coalesce(nullif(c.business_name, ''), c.name) as client_name,
  p.name as project_name,
  s.sub / 100.0 as subtotal, s.tax / 100.0 as gst, (s.sub + s.tax) / 100.0 as total, s.got / 100.0 as paid, (s.sub + s.tax - s.got) / 100.0 as balance,
  case
    when s.status <> 'sent' then s.status
    when s.sub + s.tax - s.got <= 0 then 'paid'
    when s.due_date < date('now', '+330 minutes') then 'overdue'
    when s.got > 0 then 'part_paid'
    else 'due'
  end as state
from sums s
left join clients c on c.id = s.client_id
left join projects p on p.id = s.project_id;

-- A payment can never be larger than what is still owed.
create trigger check_payment before insert on payments
begin
  select raise(abort, 'RULE:Payments can only be recorded on a sent invoice')
    where (select status from invoices where id = new.invoice_id) <> 'sent';
  select raise(abort, 'RULE:This payment is more than the balance of the invoice')
    where (select round(balance * 100) from invoice_overview where id = new.invoice_id) < round(new.amount * 100);
end;

create view project_overview as
select
  p.*,
  coalesce(nullif(c.business_name, ''), c.name) as client_name,
  (select count(*) from milestones m where m.project_id = p.id) as milestone_count,
  (select count(*) from milestones m where m.project_id = p.id and m.status = 'done') as milestones_done,
  (select count(*) from revision_requests r where r.project_id = p.id and r.status in ('open', 'in_progress')) as open_revisions
from projects p
left join clients c on c.id = p.client_id;

create view revenue_by_month as
select substr(paid_on, 1, 7) || '-01' as month, sum(cast(round(amount * 100) as integer)) / 100.0 as received, count(*) as payments
from payments group by 1;

-- ---------------------------------------------------------------- AI calls
-- No sound is stored, only the words.
create table calls (
  id text primary key,
  status text not null default 'new' check (status in ('new', 'done')),
  caller_name text not null default '' check (length(caller_name) <= 120),
  business_name text not null default '' check (length(business_name) <= 160),
  phone text not null default '' check (length(phone) <= 30),
  email text not null default '' check (length(email) <= 200),
  need text not null default '' check (length(need) <= 2000),
  call_back_time text not null default '' check (length(call_back_time) <= 200),
  transcript text not null default '[]' check (json_valid(transcript) and length(transcript) < 200000),
  spoke integer not null generated always as (instr(transcript, '"who":"caller"') > 0) stored,
  seconds integer not null default 0 check (seconds between 0 and 3600),
  lead_id text references leads (id) on delete set null,
  started_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index calls_started_idx on calls (started_at desc);
create index calls_lead_idx on calls (lead_id);

-- Counts for the charts, by day and hour in Indian time.
create view call_stats as
select date(started_at, '+330 minutes') as day, cast(strftime('%H', started_at, '+330 minutes') as integer) as hour,
  count(*) as calls, sum(spoke) as spoke, sum(caller_name <> '') as details, sum(case when spoke then seconds else 0 end) as seconds
from calls group by 1, 2;

-- ---------------------------------------------------------------- website content
create table site_content (
  key text primary key check (length(key) between 2 and 60 and key not glob '*[^a-z0-9_]*'),
  value text not null check (json_valid(value)),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table founders (
  slug text primary key check (length(slug) between 2 and 40 and slug not glob '*[^a-z0-9-]*'),
  name text not null check (length(name) between 1 and 120),
  role text not null default 'Co-Founder',
  bio text not null default '' check (length(bio) <= 2000),
  photo_url text,
  links text not null default '[]' check (json_valid(links)),
  position integer not null default 0,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table portfolio_items (
  id text primary key,
  slug text not null unique check (length(slug) between 2 and 80 and slug not glob '*[^a-z0-9-]*'),
  title text not null check (length(title) between 1 and 160),
  is_concept integer not null default 1,
  client_name text not null default '',
  service text not null default '',
  summary text not null default '',
  cover_url text,
  link_url text,
  published integer not null default 0,
  position integer not null default 0,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table rate_limits (key text primary key, window_start integer not null, hits integer not null default 0);

insert into founders (slug, name, role, photo_url, position) values
  ('saikumar', 'Saikumar Nagishetty', 'Co-Founder', '/founders/saikumar.jpg', 1),
  ('ranjit', 'Ranjit', 'Co-Founder', '/founders/ranjit.jpg', 2),
  ('ganesh', 'Ganesh Ravi Chandhu', 'Co-Founder', '/founders/ganesh.jpg', 3);
