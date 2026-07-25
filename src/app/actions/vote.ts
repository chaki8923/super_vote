"use server";

import { CRITERION_KEYS, COMMENT_MAX_LENGTH, SCORE_MAX, SCORE_MIN } from "@/lib/criteria";
import { fetchSessionState } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase/admin";
import { getVoterId } from "@/lib/voter-cookie";
import type { ActionResult, MyVote, Scores } from "@/lib/types";

function validateScores(scores: Scores): string | null {
  for (const key of CRITERION_KEYS) {
    const value = scores[key];
    if (!Number.isInteger(value) || value < SCORE_MIN || value > SCORE_MAX) {
      return `評価は${SCORE_MIN}〜${SCORE_MAX}の整数で入力してください。`;
    }
  }
  return null;
}

/**
 * 投票の登録／更新。
 *
 * 締切後の滑り込みや、受付中でないチームへの投票を防ぐため、
 * クライアントの状態を信用せずサーバー側で進行状態を再検証する。
 * 受付中は何度でも呼べて、その都度 UPSERT で上書きされる（＝編集可能）。
 */
export async function submitVote(input: {
  teamId: number;
  scores: Scores;
  comment: string;
}): Promise<ActionResult<MyVote>> {
  const voterId = await getVoterId();
  if (!voterId) {
    return { ok: false, error: "参加登録が確認できません。トップページから登録し直してください。" };
  }

  const scoreError = validateScores(input.scores);
  if (scoreError) return { ok: false, error: scoreError };

  const comment = input.comment.trim();
  if (comment.length === 0) {
    return { ok: false, error: "一言コメントは必須です。" };
  }
  if (comment.length > COMMENT_MAX_LENGTH) {
    return { ok: false, error: `コメントは${COMMENT_MAX_LENGTH}文字以内で入力してください。` };
  }

  // --- サーバー側で進行状態を再検証 ---
  const session = await fetchSessionState();
  if (session.phase !== "voting") {
    return { ok: false, error: "現在は投票を受け付けていません。" };
  }
  if (session.active_team_id !== input.teamId) {
    return { ok: false, error: "このチームへの投票は受付中ではありません。" };
  }

  const sb = getServiceClient();

  const { data: voter } = await sb
    .from("voters")
    .select("id, team_id")
    .eq("id", voterId)
    .maybeSingle();

  if (!voter) {
    return { ok: false, error: "参加登録が見つかりません。トップページから登録し直してください。" };
  }
  if (voter.team_id === input.teamId) {
    return { ok: false, error: "自分の所属チームには投票できません。" };
  }

  const { data, error } = await sb
    .from("votes")
    .upsert(
      {
        voter_id: voterId,
        team_id: input.teamId,
        ...input.scores,
        comment,
      },
      { onConflict: "voter_id,team_id" },
    )
    .select("team_id, planning, implementation, uiux, ai, osekkai, comment, updated_at")
    .single();

  if (error || !data) {
    return { ok: false, error: `投票を保存できませんでした: ${error?.message}` };
  }

  return { ok: true, data: data as MyVote };
}

/** 自分がそのチームに投じた票を返す（編集フォームの初期値に使う）。 */
export async function getMyVote(teamId: number): Promise<MyVote | null> {
  const voterId = await getVoterId();
  if (!voterId) return null;

  const { data, error } = await getServiceClient()
    .from("votes")
    .select("team_id, planning, implementation, uiux, ai, osekkai, comment, updated_at")
    .eq("voter_id", voterId)
    .eq("team_id", teamId)
    .maybeSingle();

  if (error || !data) return null;
  return data as MyVote;
}

/** 自分が投票済みのチーム ID 一覧（進捗表示用）。 */
export async function getMyVotedTeamIds(): Promise<number[]> {
  const voterId = await getVoterId();
  if (!voterId) return [];

  const { data } = await getServiceClient()
    .from("votes")
    .select("team_id")
    .eq("voter_id", voterId);

  return (data ?? []).map((row) => row.team_id as number);
}
