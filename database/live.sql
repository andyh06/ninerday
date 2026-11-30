create table public.d5_live_sources (
  source text primary key, attempted_at timestamptz, checked_at timestamptz
);
insert into public.d5_live_sources(source) values ('campusevents'), ('ninerengage');
create table public.d5_live_events (
  id text primary key, source text not null references public.d5_live_sources(source),
  generation timestamptz not null, starts timestamptz not null, event jsonb not null
);
create index on public.d5_live_events(source,generation,starts);
create table public.d5_live_exclusions (hash text primary key);
alter table public.d5_live_sources enable row level security;
alter table public.d5_live_events enable row level security;
alter table public.d5_live_exclusions enable row level security;
revoke all on public.d5_live_sources, public.d5_live_events, public.d5_live_exclusions from public, anon, authenticated;
grant select, update on public.d5_live_sources to service_role;
grant select, insert, update on public.d5_live_events to service_role;
grant select on public.d5_live_exclusions to service_role;

create function public.d5_claim_feeds() returns table(source text, attempted_at timestamptz)
language sql security invoker set search_path = '' as $$
  update public.d5_live_sources s set attempted_at=now()
  where s.attempted_at is null or s.attempted_at < now()-interval '10 minutes'
  returning s.source,s.attempted_at;
$$;
create function public.d5_publish_feed(feed text, stamp timestamptz, items jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.d5_live_sources where source=feed and attempted_at=stamp for update;
  if not found then return; end if;
  insert into public.d5_live_events(id,source,generation,starts,event)
    select distinct on (e->>'id') e->>'id',feed,stamp,(e->>'start_at')::timestamptz,e
    from jsonb_array_elements(items) e
    where e->>'source_id'=feed and not exists (
      select 1 from public.d5_live_exclusions x where x.hash in (e->>'id', e->>'duplicate_key'))
    on conflict(id) do update set generation=excluded.generation,starts=excluded.starts,event=excluded.event;
  update public.d5_live_sources set checked_at=stamp where source=feed;
end;
$$;
create function public.d5_current_window(starts_at timestamptz, saved text[]) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with feeds as (select * from public.d5_live_sources where checked_at > now()-interval '24 hours'),
  items as (
    select e.event from public.d5_live_events e join feeds f on f.source=e.source
    where (e.generation=f.checked_at and e.starts >= starts_at and e.starts < starts_at + interval '336 hours')
       or e.id=any(saved)
  )
  select jsonb_build_object('sources',(select coalesce(jsonb_object_agg(source,checked_at),'{}') from feeds),
    'events',(select coalesce(jsonb_agg(event),'[]') from items));
$$;
revoke all on function public.d5_claim_feeds(), public.d5_publish_feed(text,timestamptz,jsonb), public.d5_current_window(timestamptz,text[]) from public, anon, authenticated;
grant execute on function public.d5_claim_feeds(), public.d5_publish_feed(text,timestamptz,jsonb), public.d5_current_window(timestamptz,text[]) to service_role;
