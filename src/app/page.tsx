import { redirect } from "next/navigation";

import { getCurrentVoter, hasCastAnyVote } from "@/app/actions/voter";
import { EntryForm } from "@/components/entry/EntryForm";
import { fetchSessionState, fetchTeams } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * 参加登録フォーム。
 *
 * 一度登録した人が画面を閉じてからリンクを踏み直したときは、登録フォームを
 * 見せずに今いるべき画面へそのまま戻す（Cookie が残っている限り本人のまま）。
 * 名前や所属チームを直したいときだけ ?edit=1 で明示的にここへ来る。
 */
export default async function EntryPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  const [{ edit }, teams, currentVoter, hasVoted] = await Promise.all([
    searchParams,
    fetchTeams(),
    getCurrentVoter(),
    hasCastAnyVote(),
  ]);

  if (currentVoter && edit !== "1") {
    // 進行状態はリダイレクトする人にしか要らないのでここで初めて取りに行く。
    // 発表中は /vote を経由させず直接送る（切り替え画面が一瞬映るのを避ける）。
    const session = await fetchSessionState();
    redirect(session.phase === "reveal" ? "/results" : "/vote");
  }

  return <EntryForm teams={teams} currentVoter={currentVoter} hasVoted={hasVoted} />;
}
