import "server-only";

import { getServiceClient } from "./supabase/admin";
import type { SessionState, Team } from "./types";

/** サーバー側で進行状態を取得する。全ての検証はこの値を正とする。 */
export async function fetchSessionState(): Promise<SessionState> {
  const { data, error } = await getServiceClient()
    .from("session_state")
    .select("*")
    .eq("id", 1)
    .single();

  if (error || !data) {
    throw new Error(`進行状態を取得できませんでした: ${error?.message ?? "not found"}`);
  }
  return data as SessionState;
}

export async function fetchTeams(): Promise<Team[]> {
  const { data, error } = await getServiceClient()
    .from("teams")
    .select("*")
    .order("display_order");

  if (error) {
    throw new Error(`チーム一覧を取得できませんでした: ${error.message}`);
  }
  return (data ?? []) as Team[];
}
