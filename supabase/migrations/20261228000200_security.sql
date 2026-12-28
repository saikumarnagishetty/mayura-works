-- MAYURA WORKS: who can see and change what.
--
--   founder  everything, including money, website content and people
--   team     day-to-day work: enquiries, leads, clients, projects, tasks, meetings, files
--   client   only the projects of the client record their login is linked to
--   anon     published website content, nothing else
--
-- Enquiries are never inserted straight from the browser. The server validates and
-- rate-limits them, then writes with the service role.

-- ---------------------------------------------------------------- helpers
create or replace function private.user_role()
returns public.app_role language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid())
$$;

create or replace function private.is_founder()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.user_role() = 'founder', false)
$$;

create or replace function private.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.user_role() in ('founder', 'team'), false)
$$;

create or replace function private.my_client_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select client_id from public.client_members where user_id = (select auth.uid())
$$;

create or replace function private.my_project_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select p.id from public.projects p
  join public.client_members m on m.client_id = p.client_id
  where m.user_id = (select auth.uid())
$$;

create or replace function private.safe_uuid(t text)
returns uuid language sql immutable set search_path = '' as $$
  select case when t ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then t::uuid end
$$;

-- ---------------------------------------------------------------- privileges
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public;
revoke all on all tables in schema private from public;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema private to authenticated, service_role;
grant execute on function private.user_role(), private.is_founder(), private.is_staff(),
  private.my_client_ids(), private.my_project_ids(), private.safe_uuid(text) to authenticated, service_role;

grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

grant select on public.site_content, public.founders, public.portfolio_items to anon;

grant select on all tables in schema public to authenticated;
grant insert, update, delete on
  public.clients, public.client_members, public.enquiries, public.leads, public.projects, public.milestones,
  public.tasks, public.meetings, public.notes, public.project_files, public.revision_requests, public.messages,
  public.invoices, public.invoice_items, public.payments, public.site_content, public.founders, public.portfolio_items
  to authenticated;
-- People may edit their own name and phone. Role and email are not writable from the API.
grant update (full_name, phone) on public.profiles to authenticated;
grant execute on function public.convert_lead(uuid, text),
  public.save_invoice(uuid, uuid, uuid, date, date, numeric, text, jsonb) to authenticated;

-- ---------------------------------------------------------------- row level security
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
alter table private.rate_limits enable row level security;
alter table private.invoice_counters enable row level security;

-- profiles
create policy "read own profile, staff read all" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_staff()));
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- clients
create policy "staff manage clients" on public.clients for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "clients read own record" on public.clients for select to authenticated
  using (id in (select private.my_client_ids()));

create policy "founders manage portal access" on public.client_members for all to authenticated
  using ((select private.is_founder())) with check ((select private.is_founder()));
create policy "staff read portal access" on public.client_members for select to authenticated
  using ((select private.is_staff()) or user_id = (select auth.uid()));

-- enquiries, leads, tasks, meetings, notes: staff only
create policy "staff read enquiries" on public.enquiries for select to authenticated using ((select private.is_staff()));
create policy "staff update enquiries" on public.enquiries for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "founders delete enquiries" on public.enquiries for delete to authenticated using ((select private.is_founder()));
create policy "staff read enquiry files" on public.enquiry_files for select to authenticated using ((select private.is_staff()));

create policy "staff manage leads" on public.leads for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "staff manage tasks" on public.tasks for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "staff manage meetings" on public.meetings for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "staff manage notes" on public.notes for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- projects and milestones
create policy "staff manage projects" on public.projects for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "clients read own projects" on public.projects for select to authenticated
  using (client_id in (select private.my_client_ids()));

create policy "staff manage milestones" on public.milestones for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "clients read own milestones" on public.milestones for select to authenticated
  using (project_id in (select private.my_project_ids()));

-- files: clients see deliverables and requirements, never internal files
create policy "staff manage files" on public.project_files for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "clients read shared files" on public.project_files for select to authenticated
  using (kind in ('requirement', 'deliverable') and project_id in (select private.my_project_ids()));
create policy "clients add requirements" on public.project_files for insert to authenticated
  with check (
    kind = 'requirement'
    and project_id in (select private.my_project_ids())
    and path like project_id::text || '/requirement/%'
  );

-- revisions and messages
create policy "staff manage revisions" on public.revision_requests for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "clients read own revisions" on public.revision_requests for select to authenticated
  using (project_id in (select private.my_project_ids()));
create policy "clients request revisions" on public.revision_requests for insert to authenticated
  with check (project_id in (select private.my_project_ids()));

create policy "staff read messages" on public.messages for select to authenticated using ((select private.is_staff()));
create policy "staff send messages" on public.messages for insert to authenticated with check ((select private.is_staff()));
create policy "clients read own messages" on public.messages for select to authenticated
  using (project_id in (select private.my_project_ids()));
create policy "clients send messages" on public.messages for insert to authenticated
  with check (project_id in (select private.my_project_ids()));

-- money: founders manage, clients read their own once it has been sent
create policy "founders manage invoices" on public.invoices for all to authenticated
  using ((select private.is_founder())) with check ((select private.is_founder()));
create policy "clients read own invoices" on public.invoices for select to authenticated
  using (status <> 'draft' and client_id in (select private.my_client_ids()));

create policy "founders manage invoice lines" on public.invoice_items for all to authenticated
  using ((select private.is_founder())) with check ((select private.is_founder()));
create policy "clients read own invoice lines" on public.invoice_items for select to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id and i.status <> 'draft' and i.client_id in (select private.my_client_ids())));

create policy "founders manage payments" on public.payments for all to authenticated
  using ((select private.is_founder())) with check ((select private.is_founder()));
create policy "clients read own payments" on public.payments for select to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id and i.status <> 'draft' and i.client_id in (select private.my_client_ids())));

-- website content
create policy "anyone reads content" on public.site_content for select to anon, authenticated using (true);
create policy "founders edit content" on public.site_content for all to authenticated
  using ((select private.is_founder())) with check ((select private.is_founder()));
create policy "anyone reads founders" on public.founders for select to anon, authenticated using (true);
create policy "founders edit founders" on public.founders for all to authenticated
  using ((select private.is_founder())) with check ((select private.is_founder()));
create policy "anyone reads published work" on public.portfolio_items for select to anon, authenticated using (published);
create policy "founders manage portfolio" on public.portfolio_items for all to authenticated
  using ((select private.is_founder())) with check ((select private.is_founder()));

-- ---------------------------------------------------------------- roles
create or replace function public.set_user_role(p_user_id uuid, p_role public.app_role)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_founder() then
    raise exception 'Only a founder can change roles' using errcode = '42501';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'You cannot change your own role' using errcode = 'P0001';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
end $$;
revoke all on function public.set_user_role(uuid, public.app_role) from public, anon;
grant execute on function public.set_user_role(uuid, public.app_role) to authenticated;

-- ---------------------------------------------------------------- storage
insert into storage.buckets (id, name, public, file_size_limit) values
  ('public-media', 'public-media', true, 8388608),
  ('project-files', 'project-files', false, 52428800),
  ('enquiry-attachments', 'enquiry-attachments', false, 10485760)
on conflict (id) do nothing;

create policy "founders write public media" on storage.objects for all to authenticated
  using (bucket_id = 'public-media' and (select private.is_founder()))
  with check (bucket_id = 'public-media' and (select private.is_founder()));

create policy "staff read enquiry attachments" on storage.objects for select to authenticated
  using (bucket_id = 'enquiry-attachments' and (select private.is_staff()));

create policy "staff manage project files" on storage.objects for all to authenticated
  using (bucket_id = 'project-files' and (select private.is_staff()))
  with check (bucket_id = 'project-files' and (select private.is_staff()));

-- Paths are <project id>/<kind>/<file>. Clients reach only their own projects,
-- can read shared kinds, and can add files only under "requirement".
create policy "clients read own project files" on storage.objects for select to authenticated
  using (
    bucket_id = 'project-files'
    and private.safe_uuid((storage.foldername(name))[1]) in (select private.my_project_ids())
    and (storage.foldername(name))[2] in ('requirement', 'deliverable')
  );
create policy "clients upload requirements" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'project-files'
    and private.safe_uuid((storage.foldername(name))[1]) in (select private.my_project_ids())
    and (storage.foldername(name))[2] = 'requirement'
  );
