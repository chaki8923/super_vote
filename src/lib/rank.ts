import type { SessionState, Team } from "./types";

/**
 * 全チームの投票が締め切られ、順位が確定しているか。
 *
 * team_results() は5チーム全体で順位を計算するため、1チームでも未締切だと
 * 順位が信用できない（未投票チームは平均0で下位に入り、他チームの順位が
 * 繰り上がる）。発表画面と管理画面の双方で、順位を出すかどうかの判断に使う。
 */
export function isRankReady(session: SessionState, teams: Team[]): boolean {
  return teams.length > 0 && teams.every((t) => session.closed_team_ids.includes(t.id));
}
