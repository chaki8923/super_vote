import "server-only";

import { getServiceClient } from "./supabase/admin";
import type { CommentItem, TeamCommentItem } from "./types";

/** votes の1行を CommentItem に均す。 */
function toCommentItem(row: Record<string, unknown>): CommentItem {
  // 多対一の埋め込みは実際にはオブジェクトで返るが、
  // 型の上では配列にもなり得るのでどちらも受けられるようにしておく
  const voters = row.voters as { name: string } | { name: string }[] | null;
  const name = (Array.isArray(voters) ? voters[0]?.name : voters?.name) ?? "匿名";

  return {
    id: row.id as string,
    comment: row.comment as string,
    name,
  };
}

/**
 * 指定チームに届いたコメントを投稿順に返す。
 *
 * 認可は呼び出し側の責任。発表フロー（getRevealPayload）は
 * revealed_team_ids で絞ってから呼ぶ。
 */
export async function fetchTeamComments(teamId: number): Promise<CommentItem[]> {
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

  return (data ?? []).map(toCommentItem);
}

/**
 * 全チーム分のコメントを1回のクエリで返す。
 *
 * チームごとに5回投げる代わりに team_id を持たせて一括で取り、
 * チーム名・色は呼び出し側で fetchTeams() の結果と突き合わせる。
 * 認可は呼び出し側の責任。
 */
export async function fetchAllComments(): Promise<TeamCommentItem[]> {
  const { data, error } = await getServiceClient()
    .from("votes")
    .select("id, team_id, comment, voters(name)")
    .order("team_id")
    .order("created_at");

  if (error) {
    throw new Error(`コメントを取得できませんでした: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    ...toCommentItem(row),
    team_id: row.team_id as number,
  }));
}
