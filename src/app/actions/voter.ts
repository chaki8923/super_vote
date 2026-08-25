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
 * Cookie の本人が1票でも投じているか。所属チームを変更してよいかの判定に使う。
 * 引数を取らず自分の Cookie だけを見るので、他人の投票状況は覗けない。
 */
export async function hasCastAnyVote(): Promise<boolean> {
  const voterId = await getVoterId();
  if (!voterId) return false;

  const { data, error } = await getServiceClient()
    .from("votes")
    .select("id")
    .eq("voter_id", voterId)
    .limit(1);

  // 確認できなかったときは「投票済み」に倒して変更させない（安全側に倒す）
  if (error) return true;
  return (data?.length ?? 0) > 0;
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
      const teamChanged = existing.team_id !== input.teamId;

      // 一度でも投票した人は所属チームを変えられない。変更を許すと
      //   (1) 変更後の自チームへ投じていた票が黙って消える
      //   (2) vote_progress の母数（自チーム以外の人数）が後からずれ、
      //       締め切ったはずのチームの進捗率まで動く
      // という形で集計が壊れるため。名前だけの変更はいつでも許可する。
      if (teamChanged) {
        const { data: castVotes, error: castError } = await sb
          .from("votes")
          .select("id")
          .eq("voter_id", existingId)
          .limit(1);

        if (castError) {
          return { ok: false, error: `投票状況を確認できませんでした: ${castError.message}` };
        }
        if (castVotes && castVotes.length > 0) {
          return {
            ok: false,
            error: "既に投票しているため、所属チームは変更できません。お名前だけ変更できます。",
          };
        }
      }

      const { data, error } = await sb
        .from("voters")
        .update({ name, team_id: input.teamId })
        .eq("id", existingId)
        .select("id, name, team_id, is_admin")
        .single();

      if (error || !data) {
        return { ok: false, error: `登録情報を更新できませんでした: ${error?.message}` };
      }

      // 上のガードを通っている時点でこの人の票は0件のはず。ただし別タブでの
      // 投票と同時に走ると1票だけすり抜けられるので、「自チームには投票できない」
      // ルールを守るための後始末として残しておく。
      if (input.teamId !== null && teamChanged) {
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
