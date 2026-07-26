"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef } from "react";

import {
  FIREWORKS_CHANNEL,
  FIREWORKS_EVENT,
  FLUSH_INTERVAL_MS,
  MAX_POINTS_PER_MESSAGE,
  type BurstPoint,
  type FireworksMessage,
} from "@/lib/fireworks";
import { getBrowserClient } from "@/lib/supabase/client";

type Options = {
  /** 発表中だけ有効にする */
  enabled: boolean;
  /** 他の参加者が上げた花火を受け取ったときに呼ばれる */
  onBurst: (point: BurstPoint) => void;
};

/**
 * 花火を全参加者の画面で共有するための Realtime Broadcast フック。
 *
 * DB には一切書かない純粋な一時イベントなので、投票データにも RLS にも触れない。
 *
 * 送信は FLUSH_INTERVAL_MS ごとにまとめて1通にする。31人が連打しても
 * 各クライアントの送信は毎秒2通に抑えられ、Realtime のメッセージ量が跳ね上がらない。
 *
 * なお broadcast は既定で送信者自身に返らない（self: false）。自分の花火は
 * 呼び出し側がローカルで即座に描画するので、押した瞬間の体感遅延は無い。
 */
export function useFireworks({ enabled, onBurst }: Options) {
  const channelRef = useRef<RealtimeChannel | null>(null);
  const bufferRef = useRef<BurstPoint[]>([]);

  // onBurst の参照が変わるたびに購読を張り直さないよう ref 経由で呼ぶ。
  // ref の更新はレンダー中ではなく effect で行う。
  const onBurstRef = useRef(onBurst);
  useEffect(() => {
    onBurstRef.current = onBurst;
  }, [onBurst]);

  useEffect(() => {
    if (!enabled) return;

    const sb = getBrowserClient();
    const channel = sb
      .channel(FIREWORKS_CHANNEL)
      .on("broadcast", { event: FIREWORKS_EVENT }, (message) => {
        const payload = message.payload as FireworksMessage | undefined;
        if (!payload?.points) return;
        for (const point of payload.points) onBurstRef.current(point);
      })
      .subscribe();

    channelRef.current = channel;

    // 溜まったクリックを定期的に1通へまとめて送る
    const timer = window.setInterval(() => {
      const points = bufferRef.current;
      if (points.length === 0) return;
      bufferRef.current = [];

      void channel.send({
        type: "broadcast",
        event: FIREWORKS_EVENT,
        payload: { points } satisfies FireworksMessage,
      });
    }, FLUSH_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
      bufferRef.current = [];
      channelRef.current = null;
      void sb.removeChannel(channel);
    };
  }, [enabled]);

  /** 他の参加者へ花火を送る。実際の送信は次の flush でまとめて行われる。 */
  const send = useCallback((point: BurstPoint) => {
    if (bufferRef.current.length >= MAX_POINTS_PER_MESSAGE) return;
    bufferRef.current.push(point);
  }, []);

  return { send };
}
