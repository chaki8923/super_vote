"use server";

import { isRankReady } from "@/lib/rank";
import { fetchSessionState, fetchTeams } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/admin-auth";
import type { CommentItem, RevealPayload, TeamResult } from "@/lib/types";

async function fetchAllResults(): Promise<TeamResult[]> {
  const { data, error } = await getServiceClient().rpc("team_results");
  if (error) {
    throw new Error(`集計に失敗しました: ${error.message}`);
  }
  return (data ?? []) as TeamResult[];
}

async function fetchComments(teamId: number): Promise<CommentItem[]> {
  // votes.voter_id → voters.id の外部キー越しに投稿者名を引く。
  // service role で読むので RLS は関与しない（anon からは votes ごと不可視のまま）。
  const { data, error } = await getServiceClient()
    .from("votes")
    .select("id, comment, voters(name)")
    .eq("team_id", teamId)
    .order("created_at");

  if (error) {
    throw new Error(`コメントを取得できませんでした: ${error.message}`);
  }

  return (data ?? []).map((row) => {
    // 多対一の埋め込みは実際にはオブジェクトで返るが、
    // 型の上では配列にもなり得るのでどちらも受けられるようにしておく
    const voters = row.voters as { name: string } | { name: string }[] | null;
    const name = (Array.isArray(voters) ? voters[0]?.name : voters?.name) ?? "匿名";

    return {
      id: row.id as string,
      comment: row.comment as string,
      name,
    };
  });
}

/**
 * 発表中チームの結果とコメントを返す。
 *
 * revealed_team_ids に含まれるチームしか返さないため、DevTools から
 * 未発表チームの点数を先取りすることはできない。
 */
export async function getRevealPayload(
  teamId: number,
): Promise<RevealPayload | null> {
  const session = await fetchSessionState();

  const allowed =
    session.revealed_team_ids.includes(teamId) || (await isAdmin());
  if (!allowed) return null;

  const [results, teams] = await Promise.all([fetchAllResults(), fetchTeams()]);
  const result = results.find((r) => r.team_id === teamId);
  if (!result) return null;

  return {
    result,
    comments: await fetchComments(teamId),
    rankReady: isRankReady(session, teams),
  };
}
