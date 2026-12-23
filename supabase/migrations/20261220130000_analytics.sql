-- First-party site analytics (Samuel 2026-12-20): page views and time on page, counted by the site itself.
-- No cookies, no third parties, no raw IP or user agent: visitor_hash is sha256(salt + UTC date + ip + ua),
-- truncated, so it changes every day. Written by src/app/api/a/route.ts through public.analytics_track(), read by
-- /stats and `npm run stats` through public.analytics_summary(). Both functions are for the service role only;
-- the schema is not exposed and the table has RLS on with no policies.
--
-- Applied 2026-12-23 to the Supabase project the site uses (the paywall's `openround` project). For another project, apply it there and
-- set ANALYTICS_SALT and STATS_KEY on the deployment (README, Analytics).

create schema if not exists analytics;
revoke all on schema analytics from public, anon, authenticated;

create table if not exists analytics.events (
  id bigint generated always as identity primary key,
  ts timestamptz not null default now(),
  type text not null check (type in ('pageview', 'leave')),
  session_id text not null check (char_length(session_id) between 8 and 64),
  visitor_hash text not null check (char_length(visitor_hash) between 8 and 64),
  path text not null check (char_length(path) between 1 and 512),
  referrer_host text check (char_length(referrer_host) <= 255),
  utm_source text check (char_length(utm_source) <= 100),
  utm_medium text check (char_length(utm_medium) <= 100),
  utm_campaign text check (char_length(utm_campaign) <= 100),
  country text check (char_length(country) <= 8),
  device text check (device in ('phone', 'tablet', 'desktop')),
  -- leave only: visible milliseconds on the page since the last leave event of the same view.
  duration_ms integer check (duration_ms between 0 and 86400000)
);

create index if not exists events_ts_idx on analytics.events (ts);
create index if not exists events_path_ts_idx on analytics.events (path, ts);
create index if not exists events_session_ts_idx on analytics.events (session_id, ts);

alter table analytics.events enable row level security;
revoke all on analytics.events from public, anon, authenticated;

-- ---------- views (for the SQL editor; /stats reads analytics_summary) ----------

-- One row per visit (browser-tab session): when, who (daily hash), pages seen, visible time.
create or replace view analytics.sessions with (security_invoker = true) as
select
  session_id,
  min(visitor_hash) as visitor_hash,
  min(ts) as started,
  max(ts) as ended,
  count(*) filter (where type = 'pageview') as pageviews,
  coalesce(sum(duration_ms) filter (where type = 'leave'), 0) as time_ms,
  min(referrer_host) as referrer_host,
  min(country) as country,
  min(device) as device
from analytics.events
group by session_id;

create or replace view analytics.daily_visitors with (security_invoker = true) as
select
  (ts at time zone 'utc')::date as day,
  count(distinct visitor_hash) as visitors,
  count(distinct session_id) as visits,
  count(*) filter (where type = 'pageview') as pageviews
from analytics.events
group by 1;

create or replace view analytics.daily_time_on_site with (security_invoker = true) as
select
  (started at time zone 'utc')::date as day,
  round(avg(time_ms)) as avg_time_ms,
  percentile_cont(0.5) within group (order by time_ms) as median_time_ms,
  round(avg(pageviews), 2) as pages_per_visit,
  round(avg((pageviews > 1)::int), 3) as share_moving_on
from analytics.sessions
group by 1;

create or replace view analytics.daily_paths with (security_invoker = true) as
select
  (ts at time zone 'utc')::date as day,
  path,
  count(*) filter (where type = 'pageview') as pageviews,
  count(distinct visitor_hash) as visitors,
  coalesce(sum(duration_ms) filter (where type = 'leave'), 0) as time_ms
from analytics.events
group by 1, 2;

create or replace view analytics.daily_referrers with (security_invoker = true) as
select (started at time zone 'utc')::date as day, referrer_host, count(*) as visits
from analytics.sessions
where referrer_host is not null
group by 1, 2;

-- Path-to-path moves: consecutive page views within one visit.
create or replace view analytics.moves with (security_invoker = true) as
select (ts at time zone 'utc')::date as day, from_path, path as to_path, count(*) as moves
from (
  select ts, path, lag(path) over (partition by session_id order by ts, id) as from_path
  from analytics.events
  where type = 'pageview'
) v
where from_path is not null and from_path <> path
group by 1, 2, 3;

-- ---------- functions (service role only) ----------

create or replace function public.analytics_track(
  p_type text,
  p_session text,
  p_visitor text,
  p_path text,
  p_referrer text default null,
  p_utm_source text default null,
  p_utm_medium text default null,
  p_utm_campaign text default null,
  p_country text default null,
  p_device text default null,
  p_duration integer default null
) returns void
language sql
security definer
set search_path = ''
as $$
  insert into analytics.events (type, session_id, visitor_hash, path, referrer_host, utm_source, utm_medium, utm_campaign, country, device, duration_ms)
  values (p_type, p_session, p_visitor, p_path, p_referrer, p_utm_source, p_utm_medium, p_utm_campaign, p_country, p_device, p_duration);
$$;

-- Everything /stats shows for the last p_hours: totals, time on site, pages per visit, top paths, referrers, moves.
-- A visit counts only if it has a page view in the window (a late leave event alone is not a visit). visitor_hash
-- changes every UTC day, so `visitors` is distinct people only within one day (the 24-hour window); longer windows
-- read `avg_daily_visitors` (over the window's full days from the first day with visits; 0 until one full day)
-- and `daily`: one row per UTC day of the window (ceil(p_hours / 24) days ending today, today so far included,
-- days without visits as 0).
create or replace function public.analytics_summary(p_hours integer) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with e as (
    select * from analytics.events where ts >= now() - make_interval(hours => p_hours)
  ),
  s as (
    select
      session_id,
      count(*) filter (where type = 'pageview') as pageviews,
      coalesce(sum(duration_ms) filter (where type = 'leave'), 0) as time_ms,
      min(referrer_host) as referrer_host
    from e
    group by session_id
    having count(*) filter (where type = 'pageview') > 0
  ),
  d as (
    select
      g.day::date as day,
      (select count(distinct x.visitor_hash) from analytics.events x
        where x.type = 'pageview' and x.ts >= g.day at time zone 'utc' and x.ts < (g.day + interval '1 day') at time zone 'utc') as visitors,
      (select count(distinct x.session_id) from analytics.events x
        where x.type = 'pageview' and x.ts >= g.day at time zone 'utc' and x.ts < (g.day + interval '1 day') at time zone 'utc') as visits
    from generate_series(
      ((now() at time zone 'utc')::date - (ceil(p_hours / 24.0)::int - 1))::timestamp,
      (now() at time zone 'utc')::date::timestamp,
      interval '1 day'
    ) as g(day)
  ),
  m as (
    select path, lag(path) over (partition by session_id order by ts, id) as from_path
    from e
    where type = 'pageview'
  )
  select jsonb_build_object(
    'hours', p_hours,
    'visitors', (select count(distinct visitor_hash) from e where type = 'pageview'),
    -- Full days only: from the first day with visits, today (partial) left out; `daily` still lists today.
    'avg_daily_visitors', (
      select coalesce(round(avg(visitors), 1), 0) from d
      where day < (now() at time zone 'utc')::date and day >= (select min(day) from d where visitors > 0)
    ),
    'daily', (select jsonb_agg(jsonb_build_object('day', day, 'visitors', visitors, 'visits', visits) order by day) from d),
    'visits', (select count(*) from s),
    'pageviews', (select count(*) from e where type = 'pageview'),
    'avg_time_ms', (select coalesce(round(avg(time_ms)), 0) from s),
    'median_time_ms', (select coalesce(percentile_cont(0.5) within group (order by time_ms), 0) from s),
    'pages_per_visit', (select coalesce(round(avg(pageviews), 2), 0) from s),
    'share_moving_on', (select coalesce(round(avg((pageviews > 1)::int), 3), 0) from s),
    'top_paths', coalesce((
      select jsonb_agg(t order by t.pageviews desc, t.path) from (
        select path, count(*) filter (where type = 'pageview') as pageviews, coalesce(sum(duration_ms) filter (where type = 'leave'), 0) as time_ms
        from e group by path order by 2 desc, path limit 10
      ) t
    ), '[]'::jsonb),
    'top_referrers', coalesce((
      select jsonb_agg(t order by t.visits desc, t.referrer_host) from (
        select referrer_host, count(*) as visits from s where referrer_host is not null group by 1 order by 2 desc, 1 limit 10
      ) t
    ), '[]'::jsonb),
    'top_moves', coalesce((
      select jsonb_agg(t order by t.moves desc, t.from_path, t.to_path) from (
        select from_path, path as to_path, count(*) as moves from m where from_path is not null and from_path <> path group by 1, 2 order by 3 desc, 1, 2 limit 10
      ) t
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.analytics_track(text, text, text, text, text, text, text, text, text, text, integer) from public, anon, authenticated;
revoke all on function public.analytics_summary(integer) from public, anon, authenticated;
grant execute on function public.analytics_track(text, text, text, text, text, text, text, text, text, text, integer) to service_role;
grant execute on function public.analytics_summary(integer) to service_role;
