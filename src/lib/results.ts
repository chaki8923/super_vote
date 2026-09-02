import "server-only";

import { getServiceClient } from "./supabase/admin";
import type { TeamResult } from "./types";

/**
 * team_results() RPC で全チーム分の集計を取る。
 *
 * teams からの LEFT JOIN なので、票が1つも入っていないチームも
 * avg_* = 0 の行として必ず返る。認可は呼び出し側の責任。
 */
export async function fetchAllResults(): Promise<TeamResult[]> {
  const { data, error } = await getServiceClient().rpc("team_results");
  if (error) {
    throw new Error(`集計に失敗しました: ${error.message}`);
  }
  return (data ?? []) as TeamResult[];
}
