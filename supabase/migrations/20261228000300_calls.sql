-- Calls to the AI agent on the website. The server writes them with the service role;
-- founders and the team read them in the dashboard. No sound is stored, only the words.
create type public.call_status as enum ('new', 'done');

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  status public.call_status not null default 'new',
  caller_name text not null default '' check (char_length(caller_name) <= 120),
  business_name text not null default '' check (char_length(business_name) <= 160),
  phone text not null default '' check (char_length(phone) <= 30),
  email text not null default '' check (char_length(email) <= 200),
  need text not null default '' check (char_length(need) <= 2000),
  call_back_time text not null default '' check (char_length(call_back_time) <= 200),
  transcript jsonb not null default '[]' check (jsonb_typeof(transcript) = 'array' and pg_column_size(transcript) < 200000),
  spoke boolean not null generated always as (transcript @> '[{"who": "caller"}]') stored,
  seconds int not null default 0 check (seconds between 0 and 3600),
  lead_id uuid references public.leads (id) on delete set null,
  started_at timestamptz not null default now()
);
create index calls_started_idx on public.calls (started_at desc);
create index calls_lead_idx on public.calls (lead_id);

-- Counts for the charts, by day and hour in Indian time. It follows the reader's own access.
create view public.call_stats with (security_invoker = true) as
select (started_at at time zone 'Asia/Kolkata')::date as day,
  extract(hour from started_at at time zone 'Asia/Kolkata')::int as hour,
  count(*)::int as calls,
  count(*) filter (where spoke)::int as spoke,
  count(*) filter (where caller_name <> '')::int as details,
  coalesce(sum(seconds) filter (where spoke), 0)::int as seconds
from public.calls group by 1, 2;

alter table public.calls enable row level security;
revoke all on public.calls, public.call_stats from anon, authenticated;
grant select, delete on public.calls to authenticated;
grant select on public.call_stats to authenticated;
grant update (status) on public.calls to authenticated;
grant all on public.calls to service_role;
grant select on public.call_stats to service_role;

create policy "staff read calls" on public.calls for select to authenticated using ((select private.is_staff()));
create policy "staff update calls" on public.calls for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "founders delete calls" on public.calls for delete to authenticated using ((select private.is_founder()));
