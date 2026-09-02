import "server-only";

import { getServiceClient } from "./supabase/admin";
import type { CommentItem } from "./types";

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
