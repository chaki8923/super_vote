"use server";

import { getServiceClient } from "@/lib/supabase/admin";
import { getVoterId, setVoterCookie, clearVoterCookie } from "@/lib/voter-cookie";
import type { ActionResult, Voter } from "@/lib/types";

/** Cookie の voter_id から現在の参加者を引く。未登録なら null。 */
export async function getCurrentVoter(): Promise<Voter | null> {
  const voterId = await getVoterId();
  if (!voterId) return null;

  const { data, error } = await getServiceClient()
    .from("voters")
    .select("id, name, team_id, is_admin")
    .eq("id", voterId)
    .maybeSingle();

  if (error || !data) return null;
  return data as Voter;
}

/**
 * 参加登録。既に Cookie を持っていれば同じ行を更新する（重複登録を防ぐ）。
 *
 * 所属チームを変更した場合、変更後の自チームに対して既に投じていた票は
 * 「自チームには投票できない」ルールに反するため削除する。
 */
export async function registerVoter(input: {
  name: string;
  /** null は「どのチームにも所属していない」（観覧・運営・メンター） */
  teamId: number | null;
}): Promise<ActionResult<Voter>> {
  const name = input.name.trim();

  if (name.length === 0 || name.length > 40) {
    return { ok: false, error: "名前は1〜40文字で入力してください。" };
  }
  if (input.teamId !== null && !Number.isInteger(input.teamId)) {
    return { ok: false, error: "所属チームを選択してください。" };
  }

  const sb = getServiceClient();

  // 所属なしのときはチームの存在確認をしない
  if (input.teamId !== null) {
    const { data: team } = await sb
      .from("teams")
      .select("id")
      .eq("id", input.teamId)
      .maybeSingle();

    if (!team) {
      return { ok: false, error: "存在しないチームです。" };
    }
  }

  const existingId = await getVoterId();

  if (existingId) {
    const { data: existing } = await sb
      .from("voters")
      .select("id, team_id")
      .eq("id", existingId)
      .maybeSingle();

    if (existing) {
      const { data, error } = await sb
        .from("voters")
        .update({ name, team_id: input.teamId })
        .eq("id", existingId)
        .select("id, name, team_id, is_admin")
        .single();

      if (error || !data) {
        return { ok: false, error: `登録情報を更新できませんでした: ${error?.message}` };
      }

      // 所属チームを変えた場合、新しい自チームへ投じていた票は
      // 「自チームには投票できない」ルールに反するので消す。
      // 所属なしへ変えた場合は消すべき票が無いので何もしない。
      if (input.teamId !== null && existing.team_id !== input.teamId) {
        await sb.from("votes").delete().eq("voter_id", existingId).eq("team_id", input.teamId);
      }

      return { ok: true, data: data as Voter };
    }
  }

  const { data, error } = await sb
    .from("voters")
    .insert({ name, team_id: input.teamId })
    .select("id, name, team_id, is_admin")
    .single();

  if (error || !data) {
    return { ok: false, error: `登録できませんでした: ${error?.message}` };
  }

  await setVoterCookie(data.id as string);
  return { ok: true, data: data as Voter };
}

/** 登録をやり直す（Cookie を捨てるだけ。投票データは残す）。 */
export async function forgetVoter(): Promise<ActionResult> {
  await clearVoterCookie();
  return { ok: true, data: undefined };
}
