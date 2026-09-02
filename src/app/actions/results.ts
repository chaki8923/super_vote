"use server";

import { fetchTeamComments } from "@/lib/comments";
import { isRankReady } from "@/lib/rank";
import { fetchAllResults } from "@/lib/results";
import { fetchSessionState, fetchTeams } from "@/lib/session";
import { isAdmin } from "@/lib/admin-auth";
import type { RevealPayload } from "@/lib/types";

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
    comments: await fetchTeamComments(teamId),
    rankReady: isRankReady(session, teams),
  };
}
