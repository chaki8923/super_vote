-- ============================================================================
-- 総合ランキング画面の廃止に伴い phase から final_ranking を外す
-- ============================================================================
-- 順位は各チームの発表演出（phase = 'reveal'）の中で出すようになったため、
-- 総合ランキング専用のフェーズは不要になった。
--
-- リハーサル中に final_ranking のまま止まっていても安全に流せるよう、
-- 制約を張り替える前に既存の行を intermission へ寄せる。
-- ============================================================================

update public.session_state
set phase = 'intermission'
where phase = 'final_ranking';

alter table public.session_state
  drop constraint session_state_phase_check;

alter table public.session_state
  add constraint session_state_phase_check
  check (phase in ('lobby', 'voting', 'intermission', 'reveal'));
