"use server";

import { revalidatePath } from "next/cache";

import {
  clearAdminCookie,
  isAdmin,
  issueAdminCookie,
  requireAdmin,
  verifyPasscode,
} from "@/lib/admin-auth";
import { isRankReady } from "@/lib/rank";
import { fetchSessionState, fetchTeams } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase/admin";
import { getVoterId } from "@/lib/voter-cookie";
import type { ActionResult, SessionState, TeamResult } from "@/lib/types";

// ---------------------------------------------------------------- 認証

export async function loginAdmin(passcode: string): Promise<ActionResult> {
  if (!verifyPasscode(passcode)) {
    // 総当たりを的に遅延を入れる
    await new Promise((r) => setTimeout(r, 600));
    return { ok: false, error: "パスコードが違います。" };
  }

  await issueAdminCookie();

  // 現在の参加者を管理者としてマークしておく（登録済みの場合のみ）
  const voterId = await getVoterId();
  if (voterId) {
    await getServiceClient().from("voters").update({ is_admin: true }).eq("id", voterId);
  }

  revalidatePath("/admin");
  return { ok: true, data: undefined };
}

export async function logoutAdmin(): Promise<ActionResult> {
  await clearAdminCookie();
  revalidatePath("/admin");
  return { ok: true, data: undefined };
}

export async function checkAdmin(): Promise<boolean> {
  return isAdmin();
}

// ---------------------------------------------------------------- 進行制御

async function updateSession(
  patch: Partial<Omit<SessionState, "id" | "updated_at">>,
): Promise<ActionResult<SessionState>> {
  await requireAdmin();

  const { data, error } = await getServiceClient()
    .from("session_state")
    .update(patch)
    .eq("id", 1)
    .select("*")
    .single();

  if (error || !data) {
    return { ok: false, error: `進行状態を更新できませんでした: ${error?.message}` };
  }
  return { ok: true, data: data as SessionState };
}

/**
 * 指定チームの投票受付を開始する。全参加者の画面が Realtime で切り替わる。
 *
 * 「締め切る」を押さずに次のチームの受付開始を押す進行は自然に起きるので、
 * 切り替えた時点で直前のチームを締切済みとして記録する。これが無いと
 * そのチームが永久に未締切のまま残り、順位が確定しなくなる。
 */
export async function openVoting(teamId: number): Promise<ActionResult<SessionState>> {
  await requireAdmin();
  const session = await fetchSessionState();

  const closed = new Set(session.closed_team_ids);

  if (session.active_team_id !== null && session.active_team_id !== teamId) {
    closed.add(session.active_team_id);
  }
  // これから開くチームはまだ終わっていないので締切リストから外す（再開に対応）
  closed.delete(teamId);

  return updateSession({
    phase: "voting",
    active_team_id: teamId,
    revealed_team_id: null,
    closed_team_ids: [...closed].sort((a, b) => a - b),
  });
}

/** 投票を締め切る。以降そのチームへの投票・編集はサーバー側で拒否される。 */
export async function closeVoting(): Promise<ActionResult<SessionState>> {
  await requireAdmin();
  const session = await fetchSessionState();

  const closed = new Set(session.closed_team_ids);
  if (session.active_team_id !== null) closed.add(session.active_team_id);

  return updateSession({
    phase: "intermission",
    active_team_id: null,
    closed_team_ids: [...closed].sort((a, b) => a - b),
  });
}

/**
 * 全チームの投票を締め切って順位を確定させる。
 *
 * 通常は各チームを順に締め切れば自然に確定するが、締切記録が揃わないまま
 * 進んでしまった場合の復旧手段としても使う。
 */
export async function finalizeVoting(): Promise<ActionResult<SessionState>> {
  await requireAdmin();
  const teams = await fetchTeams();

  return updateSession({
    phase: "intermission",
    active_team_id: null,
    closed_team_ids: teams.map((t) => t.id).sort((a, b) => a - b),
  });
}

/** 発表順を保存する（D&D で並び替えた結果）。 */
export async function setPresentationOrder(
  order: number[],
): Promise<ActionResult<SessionState>> {
  await requireAdmin();
  return updateSession({ presentation_order: order });
}

/** 1チームを発表する。参加者全員の画面が結果発表へ切り替わる。 */
export async function revealTeam(teamId: number): Promise<ActionResult<SessionState>> {
  await requireAdmin();
  const session = await fetchSessionState();

  const revealed = new Set(session.revealed_team_ids);
  revealed.add(teamId);

  return updateSession({
    phase: "reveal",
    active_team_id: null,
    revealed_team_id: teamId,
    revealed_team_ids: [...revealed],
  });
}

/** 待機画面（インターミッション）に戻す。 */
export async function backToIntermission(): Promise<ActionResult<SessionState>> {
  await requireAdmin();
  return updateSession({
    phase: "intermission",
    active_team_id: null,
    revealed_team_id: null,
  });
}

/**
 * 進行を最初からやり直す。投票データは消さず、発表済みフラグだけリセットする。
 * リハーサル後に本番へ戻すときに使う。
 */
export async function resetProgress(): Promise<ActionResult<SessionState>> {
  await requireAdmin();
  return updateSession({
    phase: "lobby",
    active_team_id: null,
    revealed_team_id: null,
    revealed_team_ids: [],
    closed_team_ids: [],
  });
}

/** リハーサル用: 全ての投票データを削除する。 */
export async function clearAllVotes(): Promise<ActionResult> {
  await requireAdmin();
  const { error } = await getServiceClient()
    .from("votes")
    .delete()
    .not("id", "is", null); // 全件

  if (error) return { ok: false, error: `投票の削除に失敗しました: ${error.message}` };
  return { ok: true, data: undefined };
}

/**
 * 1チーム分の投票だけを削除して、そのチームの投票をやり直せるようにする。
 *
 * 票を消したチームは締切リストからも外す。外さないと「投票が0件なのに
 * 締切済み」の状態が生まれ、そのチームが平均0点で最下位に入ったまま
 * 順位が確定してしまう。
 */
export async function clearTeamVotes(teamId: number): Promise<ActionResult> {
  await requireAdmin();
  const sb = getServiceClient();

  const { error } = await sb.from("votes").delete().eq("team_id", teamId);
  if (error) {
    return { ok: false, error: `投票の削除に失敗しました: ${error.message}` };
  }

  const session = await fetchSessionState();
  const closed = session.closed_team_ids.filter((id) => id !== teamId);
  const revealed = session.revealed_team_ids.filter((id) => id !== teamId);

  const result = await updateSession({
    closed_team_ids: closed,
    revealed_team_ids: revealed,
    // 発表中のチームを消した場合は発表対象からも外す
    revealed_team_id: session.revealed_team_id === teamId ? null : session.revealed_team_id,
  });

  if (!result.ok) return result;
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------- 監視

export type VoterProgress = {
  id: string;
  name: string;
  /** null は所属なし（観覧・運営・メンター）。全チームが投票対象になる */
  teamId: number | null;
  /** 投票済みのチーム ID */
  votedTeamIds: number[];
};

export type AdminOverview = {
  totalVoters: number;
  /** どのチームにも所属していない投票者の数 */
  noTeamCount: number;
  perTeam: {
    teamId: number;
    votedCount: number;
    eligibleCount: number;
  }[];
  /**
   * 参加者ごとの投票状況。誰が未投票かを管理画面で名前まで出すために使う。
   * 数十名規模なので毎回まるごと返しても軽い。
   */
  voters: VoterProgress[];
  /** 全チーム締切済みか。false のあいだ順位は信用できない */
  rankReady: boolean;
  /** rankReady のときだけ入る。発表順を組むために管理者だけが見られる */
  ranks: { teamId: number; rank: number; avgScore: number }[] | null;
};

/**
 * 管理画面の投票進捗パネル用。votes は anon から読めないのでここで集約する。
 * 全チームの投票が締め切られている場合は、発表順を組むための順位も返す。
 */
export async function getAdminOverview(): Promise<AdminOverview> {
  await requireAdmin();
  const sb = getServiceClient();

  const [{ data: voters }, { data: votes }, session, teams] = await Promise.all([
    sb.from("voters").select("id, name, team_id").order("created_at"),
    sb.from("votes").select("team_id, voter_id"),
    fetchSessionState(),
    fetchTeams(),
  ]);

  const voterList = (voters ?? []) as { id: string; name: string; team_id: number | null }[];
  const voteList = (votes ?? []) as { team_id: number; voter_id: string }[];
  const rankReady = isRankReady(session, teams);

  let ranks: AdminOverview["ranks"] = null;
  if (rankReady) {
    const { data } = await sb.rpc("team_results");
    ranks = ((data ?? []) as TeamResult[]).map((r) => ({
      teamId: r.team_id,
      rank: r.rank,
      avgScore: r.avg_score,
    }));
  }

  // voter_id → 投票済みチーム の索引を1回だけ作る
  const votedByVoter = new Map<string, number[]>();
  for (const vote of voteList) {
    const list = votedByVoter.get(vote.voter_id);
    if (list) list.push(vote.team_id);
    else votedByVoter.set(vote.voter_id, [vote.team_id]);
  }

  return {
    totalVoters: voterList.length,
    noTeamCount: voterList.filter((v) => v.team_id === null).length,
    perTeam: teams.map((team) => ({
      teamId: team.id,
      votedCount: voteList.filter((v) => v.team_id === team.id).length,
      // 自チームには投票できないので、そのチーム所属者を除いた人数が母数。
      // 所属なし（null）は全チームで母数に含まれる。
      eligibleCount: voterList.filter((v) => v.team_id !== team.id).length,
    })),
    voters: voterList.map((v) => ({
      id: v.id,
      name: v.name,
      teamId: v.team_id,
      votedTeamIds: votedByVoter.get(v.id) ?? [],
    })),
    rankReady,
    ranks,
  };
}
