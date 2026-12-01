-- Open-ended calendar browsing is separate from the 14-day D4 candidate function.
create function public.d5_discovery_catalog(starts_at timestamptz, saved text[]) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with feeds as (select source, checked_at from public.d5_live_sources where checked_at > now()-interval '24 hours')
  select jsonb_build_object(
    'sources',(select coalesce(jsonb_object_agg(source,checked_at),'{}') from feeds),
    'events',(select coalesce(jsonb_agg(e.event),'[]') from public.d5_live_events e join feeds f
      on e.source=f.source and e.generation=f.checked_at where e.starts>=starts_at),
    'saved',(select coalesce(jsonb_agg(e.event),'[]') from public.d5_live_events e where e.id=any(saved)));
$$;
revoke all on function public.d5_discovery_catalog(timestamptz,text[]) from public, anon, authenticated;
grant execute on function public.d5_discovery_catalog(timestamptz,text[]) to service_role;
