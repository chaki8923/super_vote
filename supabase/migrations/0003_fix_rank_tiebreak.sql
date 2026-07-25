-- ============================================================================
-- 順位のタイブレークから「投票者数に依存する指標」を排除する
-- ============================================================================
-- 0001 では同点時のタイブレークを
--     rank() over (order by avg_total desc, total desc, vc desc)
-- としていた。これは平均点で公平化した意味を打ち消してしまう。
--
-- 実証: 全5チームが全員から全項目4点（＝実力が完全に互角）を得た場合
--     6人チーム: 投票者25名 × 20点 = 合計 500点, 平均 20.000
--     7人チーム: 投票者24名 × 20点 = 合計 480点, 平均 20.000
--   平均は一致するが、タイブレークが total desc を見るため
--   7人チームだけが 5 位に沈んでいた。
--   total と voter_count はどちらも「他チームからの投票者数」の差
--   （7人チーム=24名 / 6人チーム=25名）をそのまま反映する指標なので、
--   タイブレークに使うと人数差の不利が復活する。
--
-- 対策: 順位は平均点のみで決める。平均が同じなら本当の同順位として扱う。
--       表示順だけは実行ごとにぶれないよう display_order で固定する。
-- ============================================================================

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
      t.id, t.name, t.slug, t.color, t.member_count, t.display_order,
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
    group by t.id, t.name, t.slug, t.color, t.member_count, t.display_order
  )
  select
    id, name, slug, color, member_count, vc, total, avg_total, p, i, u, a, o,
    -- 順位は平均点だけで決める。合計点・投票者数は投票者数の差を含むため使わない。
    rank() over (order by avg_total desc)
  from agg
  order by avg_total desc, display_order;
$$;

revoke all on function public.team_results() from public;
revoke all on function public.team_results() from anon, authenticated;
grant execute on function public.team_results() to service_role;
