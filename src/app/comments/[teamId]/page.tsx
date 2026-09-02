import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CommentStage } from "@/components/comments/CommentStage";
import { fetchTeamComments } from "@/lib/comments";
import { fetchTeams } from "@/lib/session";
import type { Team } from "@/lib/types";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ teamId: string }> };

/**
 * URL の [teamId] を解決する。数値なら id、それ以外は slug として引く。
 * teams は5件しかないので、取得済みの一覧から探すだけでよい。
 */
function resolveTeam(teams: Team[], param: string): Team | undefined {
  const id = Number(param);
  return Number.isInteger(id) && id > 0
    ? teams.find((t) => t.id === id)
    : teams.find((t) => t.slug === param);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ teamId }, teams] = await Promise.all([params, fetchTeams()]);
  const team = resolveTeam(teams, teamId);

  return { title: team ? `${team.name} へのコメント` : "チームが見つかりません" };
}

/**
 * チーム単位のコメント表示ページ。/comments/3 でも /comments/think-r でも開ける。
 *
 * 発表フローから独立していて、誰でもいつでも開ける。
 * ただし渡すのはコメント本文・投稿者名・チーム情報だけで、
 * 点数や順位はこのページの経路では一切取得しない。
 */
export default async function TeamCommentsPage({ params }: Props) {
  const [{ teamId }, teams] = await Promise.all([params, fetchTeams()]);

  const team = resolveTeam(teams, teamId);
  if (!team) notFound();

  const comments = await fetchTeamComments(team.id);

  return <CommentStage team={team} comments={comments} />;
}
