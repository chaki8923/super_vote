-- ============================================================================
-- 集計 RPC を anon から呼べないようにする
-- ============================================================================
-- 0001 では team_results() / vote_progress() を security definer で定義していた。
-- security definer の関数は RLS をバイパスするため、ブラウザに露出している
-- anon キーだけで
--     POST /rest/v1/rpc/team_results
-- を叩けば、発表前でも全チームの点数が取得できてしまっていた。
--
-- 対策を2段構えで入れる:
--   1. security invoker（既定）に戻す
--      → 呼び出し元の権限で実行されるので votes の RLS がそのまま効く。
--        service role は BYPASSRLS を持つため Server Action からは今まで通り集計できる。
--   2. EXECUTE 権限を anon / authenticated / public から剥奪する
--      → そもそも関数を呼べなくする。PostgreSQL は関数作成時に PUBLIC へ
--        EXECUTE を自動付与するため、明示的な revoke が必要。
-- ============================================================================

-- ---------------------------------------------------------------- 1. security invoker へ
create or replace function public.team_results()
returns table (
  team_id            smallint,
  team_name          text,
  team_slug          text,
  team_color         text,
  member_count       smallint,
  voter_count        bigint,
  total_score        bigint,
  avg_score          numeric,
  avg_planning       numeric,
  avg_implementation numeric,
  avg_uiux           numeric,
  avg_ai             numeric,
  avg_osekkai        numeric,
  rank               bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  with agg as (
    select
      t.id, t.name, t.slug, t.color, t.member_count,
      count(v.id) as vc,
      coalesce(sum(v.planning + v.implementation + v.uiux + v.ai + v.osekkai), 0) as total,
      case
        when count(v.id) = 0 then 0
        else round(
          sum(v.planning + v.implementation + v.uiux + v.ai + v.osekkai)::numeric
          / count(v.id), 3)
      end as avg_total,
      coalesce(round(avg(v.planning)::numeric, 2), 0)       as p,
      coalesce(round(avg(v.implementation)::numeric, 2), 0) as i,
      coalesce(round(avg(v.uiux)::numeric, 2), 0)           as u,
      coalesce(round(avg(v.ai)::numeric, 2), 0)             as a,
      coalesce(round(avg(v.osekkai)::numeric, 2), 0)        as o
    from public.teams t
    left join public.votes v on v.team_id = t.id
    group by t.id, t.name, t.slug, t.color, t.member_count
  )
  select
    id, name, slug, color, member_count, vc, total, avg_total, p, i, u, a, o,
    rank() over (order by avg_total desc, total desc, vc desc)
  from agg
  order by avg_total desc, total desc, vc desc;
$$;

create or replace function public.vote_progress(p_team_id smallint)
returns table (voted_count bigint, eligible_count bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select
    (select count(*) from public.votes where team_id = p_team_id),
    (select count(*) from public.voters where team_id is distinct from p_team_id);
$$;

-- ---------------------------------------------------------------- 2. EXECUTE 権限の剥奪
revoke all on function public.team_results() from public;
revoke all on function public.team_results() from anon, authenticated;
grant execute on function public.team_results() to service_role;

revoke all on function public.vote_progress(smallint) from public;
revoke all on function public.vote_progress(smallint) from anon, authenticated;
grant execute on function public.vote_progress(smallint) to service_role;

-- 以降、新規に関数を作っても PUBLIC へ自動付与されないようにしておく
alter default privileges in schema public revoke execute on functions from public;
