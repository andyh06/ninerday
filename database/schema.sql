create table public.d5_catalog_snapshots (
  artifact_id text primary key,
  catalog_sha256 text not null check (length(catalog_sha256) = 64),
  events jsonb not null check (jsonb_typeof(events) = 'array'),
  event_count integer generated always as (jsonb_array_length(events)) stored
);
alter table public.d5_catalog_snapshots enable row level security;
revoke all on public.d5_catalog_snapshots from public, anon, authenticated, service_role;
grant select on public.d5_catalog_snapshots to service_role;

-- Include saved events even when they fall outside the search window.
-- D4 applies its original deduplication, grouping and scoring after retrieval.
create function public.d5_catalog_window(
  snapshot text, starts timestamptz, ends timestamptz, saved text[]
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'catalog_sha256', s.catalog_sha256, 'count', s.event_count, 'events',
    coalesce((select jsonb_agg(e) from jsonb_array_elements(s.events) as e
      where (e->>'id') = any(saved) or
            ((e->>'status') = 'active' and (e->>'start_at')::timestamptz >= starts
              and (e->>'start_at')::timestamptz < ends)), '[]'::jsonb)
  ) from public.d5_catalog_snapshots s where s.artifact_id = snapshot;
$$;
revoke all on function public.d5_catalog_window(text,timestamptz,timestamptz,text[]) from public, anon, authenticated;
grant execute on function public.d5_catalog_window(text,timestamptz,timestamptz,text[]) to service_role;
