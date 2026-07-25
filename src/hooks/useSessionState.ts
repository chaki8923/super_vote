"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { getBrowserClient } from "@/lib/supabase/client";
import type { SessionState } from "@/lib/types";

export type ConnectionStatus = "connecting" | "live" | "reconnecting";

/**
 * 進行状態を Supabase Realtime で購読する。システムの心臓部。
 *
 * 管理者が session_state の1行を更新すると、購読している全端末に即座に
 * 反映される。参加者画面・結果発表画面はこの1つの state だけを見て
 * 表示を切り替える。
 *
 * 当日の事故対策として次の3つの復旧経路を持たせている:
 *   1. チャンネル購読エラー時の自動再購読
 *   2. タブ復帰・ネットワーク復帰時の再取得（バックグラウンドで取りこぼした分）
 *   3. 15秒ごとのフォールバックポーリング（WebSocket が張れない環境向け）
 */
export function useSessionState(initial: SessionState | null = null) {
  const [session, setSession] = useState<SessionState | null>(initial);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  // 遅れて届いた古いイベントで巻き戻らないよう updated_at で単調性を担保する
  const latestAtRef = useRef<number>(
    initial ? new Date(initial.updated_at).getTime() : 0,
  );

  const apply = useCallback((next: SessionState | null) => {
    if (!next) return;
    const at = new Date(next.updated_at).getTime();
    if (at < latestAtRef.current) return;
    latestAtRef.current = at;
    setSession(next);
  }, []);

  const refetch = useCallback(async () => {
    const { data } = await getBrowserClient()
      .from("session_state")
      .select("*")
      .eq("id", 1)
      .single();
    apply(data as SessionState | null);
  }, [apply]);

  useEffect(() => {
    const sb = getBrowserClient();
    let disposed = false;

    if (!initial) void refetch();

    const channel = sb
      .channel("session-state")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "session_state",
          filter: "id=eq.1",
        },
        (payload) => apply(payload.new as SessionState),
      )
      .subscribe((state) => {
        if (disposed) return;
        if (state === "SUBSCRIBED") {
          setStatus("live");
          // 購読が確立するまでの間に起きた変更を拾い直す
          void refetch();
        } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
          setStatus("reconnecting");
        }
      });

    const onVisible = () => {
      if (document.visibilityState === "visible") void refetch();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);

    // WebSocket が塞がれている会場でも進行が止まらないようにする保険
    const poll = window.setInterval(() => void refetch(), 15_000);

    return () => {
      disposed = true;
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      void sb.removeChannel(channel);
    };
    // initial は初回マウント時の値だけ使う
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apply, refetch]);

  return { session, status, refetch };
}
