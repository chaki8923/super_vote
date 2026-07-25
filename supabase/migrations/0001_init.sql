-- ============================================================================
-- ハッカソン リアルタイム投票システム 初期スキーマ
-- ============================================================================
-- 設計方針:
--   * anon キー(ブラウザ)で読めるのは teams と session_state のみ。
--     votes / voters には anon ポリシーを一切作らないため、他人の票の改ざんも
--     発表前の結果の覗き見も構造的に不可能。全ての票操作は service role キーを
--     使う Server Action 経由でのみ行われる。
--   * Realtime で配信するのは session_state の1行だけ。管理者の進行操作が
--     全参加者の画面に即座に反映される。
--   * 順位決定は「合計 ÷ 実際の投票者数」= 平均点。自チームに投票できないルール上
--     7人チームは他チームからの投票者が24人、6人チームは25人となり合計では不利
--     になるため、平均で比較して公平性を担保する。
-- ============================================================================

-- ============ teams ============
create table public.teams (
  id            smallint primary key,
  name          text not null unique,
  slug          text not null unique,
  member_count  smallint not null,
  color         text not null,          -- 発表演出のテーマカラー
  display_order smallint not null
);

insert into public.teams (id, name, slug, member_count, color, display_order) values
  (1, 'れあかつ',                     'reakatsu',    6, '#22d3ee', 1),
  (2, '赤ちゃんズ',                   'akachanz',    6, '#f472b6', 2),
  (3, 'おせっ会 ジャイアントきりん組', 'giant-kirin', 6, '#fbbf24', 3),
  (4, 'THINK-R',                      'think-r',     6, '#a78bfa', 4),
  (5, 'Oh!世界',                      'oh-sekai',    6, '#34d399', 5);

-- 7人のチームが確定したら member_count を UPDATE するだけでよい。
-- スコア計算は「実際に投票した人数」で割るため member_count には依存しない(表示用)。
--   例: update public.teams set member_count = 7 where slug = 'think-r';

-- ============ voters ============
create table public.voters (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(trim(name)) between 1 and 40),
  team_id    smallint not null references public.teams(id),
  is_admin   boolean not null default false,
  created_at timestamptz not null default now()
);
create index voters_team_id_idx on public.voters (team_id);

-- ============ votes ============
create table public.votes (
  id             uuid primary key default gen_random_uuid(),
  voter_id       uuid not null references public.voters(id) on delete cascade,
  team_id        smallint not null references public.teams(id),
  planning       smallint not null check (planning       between 1 and 5),  -- 企画力
  implementation smallint not null check (implementation between 1 and 5),  -- 実装力
  uiux           smallint not null check (uiux           between 1 and 5),  -- UI/UX
  ai             smallint not null check (ai             between 1 and 5),  -- AI
  osekkai        smallint not null check (osekkai        between 1 and 5),  -- おせっかい
  comment        text not null check (char_length(trim(comment)) between 1 and 200),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (voter_id, team_id)   -- 1人1チーム1票。締切までの編集は UPSERT で行う
);
create index votes_team_id_idx on public.votes (team_id);

-- 自分の所属チームには投票できない。アプリ側の制御に加えて DB でも保証する。
create or replace function public.prevent_self_vote() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.voters v
    where v.id = new.voter_id and v.team_id = new.team_id
  ) then
    raise exception '自分の所属チームには投票できません';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger votes_guard
  before insert or update on public.votes
  for each row execute function public.prevent_self_vote();

-- ============ session_state（進行状態・常に1行のみ） ============
create table public.session_state (
  id                 smallint primary key default 1 check (id = 1),
  phase              text not null default 'lobby'
                       check (phase in ('lobby','voting','intermission','reveal','final_ranking')),
  active_team_id     smallint references public.teams(id),  -- voting 中の投票対象チーム
  revealed_team_id   smallint references public.teams(id),  -- reveal 中の発表対象チーム
  presentation_order smallint[] not null default '{}',      -- 管理者が D&D で決めた発表順
  revealed_team_ids  smallint[] not null default '{}',      -- 発表済み(結果を開示してよい)
  closed_team_ids    smallint[] not null default '{}',      -- 投票を締め切った(集計対象)
  updated_at         timestamptz not null default now()
);

insert into public.session_state (id) values (1);

create or replace function public.touch_session_state() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger session_state_touch
  before update on public.session_state
  for each row execute function public.touch_session_state();

-- ============ 集計 RPC: 平均点で順位を決定 ============
-- avg_score = 合計点 ÷ 実際にそのチームへ投票した人数 (0.000 〜 25.000)
-- 同点時のタイブレーク: 合計点 → 投票者数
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
security definer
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

-- ============ 管理者用: 投票進捗 ============
-- 「今この瞬間、何人が対象チームに投票済みか」を返す。
create or replace function public.vote_progress(p_team_id smallint)
returns table (voted_count bigint, eligible_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.votes where team_id = p_team_id),
    (select count(*) from public.voters where team_id is distinct from p_team_id);
$$;

-- ============ RLS ============
alter table public.teams         enable row level security;
alter table public.voters        enable row level security;
alter table public.votes         enable row level security;
alter table public.session_state enable row level security;

-- anon(ブラウザ)が読めるのはこの2つだけ。session_state は Realtime 購読に必須。
create policy teams_read
  on public.teams for select
  to anon, authenticated
  using (true);

create policy session_state_read
  on public.session_state for select
  to anon, authenticated
  using (true);

-- voters / votes には anon 向けポリシーを意図的に作らない。
-- RLS 有効かつポリシー無し = anon からは完全に不可視・書き込み不可。
-- service role は RLS をバイパスするため Server Action からのみ操作できる。

-- ============ Realtime ============
-- 進行状態の1行だけを配信する。ペイロードが小さく多端末でも軽い。
alter publication supabase_realtime add table public.session_state;
