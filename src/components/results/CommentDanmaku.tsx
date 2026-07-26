"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

import type { CommentItem } from "@/lib/types";

type Props = {
  comments: CommentItem[];
  color: string;
  /** 発表が始まってから湧かせ始める */
  active: boolean;
};

type Bubble = {
  /** 同じコメントを何周でも流せるように周回番号込みで一意化する */
  key: string;
  text: string;
  /** 投稿者の名前 */
  name: string;
  /** 画面幅に対する水平位置（%） */
  left: number;
  /**
   * 上へ動かす距離（px）。
   * dvh などの単位を混ぜると Framer Motion が補間できないため、
   * 投入時の画面高から px を確定させて数値だけでアニメーションさせる。
   */
  travel: number;
  /** 上昇にかける秒数 */
  duration: number;
  /** 揺らぎの振幅（px） */
  sway: number;
  tilt: number;
  scale: number;
};

/** 水平方向の列。順に埋めることで左右の偏りと重なりを防ぐ。 */
const COLUMNS = 6;
/** 同時表示の上限。多端末でもフレームを落とさないための安全弁。 */
const MAX_ON_SCREEN = 14;
const SPAWN_INTERVAL_MS = 220;

/**
 * 一言コメントを画面下端からポコポコと浮かび上がらせる演出。
 *
 * ・下から湧いて上へ抜ける（ライブ配信のリアクション型）
 * ・水平方向を6列に分け、順に埋めて重なりを防ぐ。列内でジッターを足して
 *   機械的な整列を崩す
 * ・登場の scale だけ spring で弾ませる。この跳ねが「ポコッ」の正体
 * ・上昇は一定速度、横方向はサインの揺らぎでゆらゆらさせる
 * ・上端に達する前にフェードアウトさせ、中央のスコア表示と競合させない
 * ・全件湧かせ終えたら周回して、発表中ずっと画面が賑わい続ける
 */
export function CommentDanmaku({ comments, color, active }: Props) {
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const cursorRef = useRef(0);
  const columnRef = useRef(0);
  // 発表チームが変わったときのリセットは、呼び出し側が key を変えて
  // このコンポーネントを作り直すことで行う（state を明示的に消して回らない）。
  const reduced = useReducedMotion() ?? false;

  useEffect(() => {
    if (!active || reduced || comments.length === 0) return;

    const timer = window.setInterval(() => {
      setBubbles((prev) => {
        if (prev.length >= MAX_ON_SCREEN) return prev;

        const cycle = Math.floor(cursorRef.current / comments.length);
        const comment = comments[cursorRef.current % comments.length];
        cursorRef.current += 1;

        // 列を順に埋め、列内で ±6% ずらす
        const column = columnRef.current % COLUMNS;
        columnRef.current += 1;
        const columnCenter = (100 / (COLUMNS + 1)) * (column + 1);
        const left = columnCenter + (Math.random() - 0.5) * 12;

        return [
          ...prev,
          {
            key: `${comment.id}-${cycle}`,
            text: comment.comment,
            name: comment.name,
            left: Math.min(Math.max(left, 8), 92),
            travel: window.innerHeight + 140,
            duration: 8.5 + Math.random() * 2,
            sway: (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 14),
            tilt: (Math.random() - 0.5) * 5,
            scale: 0.92 + Math.random() * 0.2,
          },
        ];
      });
    }, SPAWN_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [active, comments, reduced]);

  function remove(key: string) {
    setBubbles((prev) => prev.filter((b) => b.key !== key));
  }

  // 動きを抑える設定では静的なグリッドで全件見せる
  if (reduced) {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden p-6">
        <div className="grid max-h-full grid-cols-1 gap-2 overflow-hidden sm:grid-cols-2 lg:grid-cols-3">
          {comments.slice(0, 12).map((c) => (
            <Bubble key={c.id} text={c.comment} name={c.name} color={color} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <AnimatePresence>
        {bubbles.map((bubble) => (
          // 外側で水平位置と中央寄せを固定する。translateX(-50%) を CSS 側に
          // 置くことで、内側の motion は px の数値だけを動かせばよくなる。
          <div
            key={bubble.key}
            className="absolute bottom-0"
            style={{
              left: `${bubble.left}%`,
              transform: "translateX(-50%)",
              // 絶対配置で潰れないよう、幅を内容から決める。
              // これが無いと利用可能幅 0 と見なされ、日本語が1文字ずつ縦に折れる。
              width: "max-content",
              maxWidth: "min(86vw, 34rem)",
            }}
          >
            <motion.div
              className="will-change-transform"
              initial={{ y: 40, x: 0, scale: 0.2, opacity: 0 }}
              animate={{
                // 画面下端の下から湧いて、上端へ抜ける（px の数値で指定）
                y: -bubble.travel,
                // 左右にゆらゆら揺らす
                x: [0, bubble.sway, -bubble.sway, 0],
                scale: bubble.scale,
                rotate: [0, bubble.tilt, -bubble.tilt, 0],
                // 上端に達する前に消える
                opacity: [0, 1, 1, 0],
              }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{
                y: { duration: bubble.duration, ease: "linear" },
                x: { duration: bubble.duration, ease: "easeInOut" },
                rotate: { duration: bubble.duration, ease: "easeInOut" },
                opacity: {
                  duration: bubble.duration,
                  times: [0, 0.08, 0.72, 1],
                  ease: "linear",
                },
                // 登場だけ弾ませて「ポコッ」と湧かせる
                scale: { type: "spring", stiffness: 320, damping: 15 },
              }}
              onAnimationComplete={() => remove(bubble.key)}
            >
              <Bubble text={bubble.text} name={bubble.name} color={color} />
            </motion.div>
          </div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function Bubble({
  text,
  name,
  color,
}: {
  text: string;
  name: string;
  color: string;
}) {
  return (
    <div
      className="relative rounded-2xl px-4 py-2.5 text-[15px] leading-snug font-medium whitespace-pre-wrap sm:text-base"
      style={{
        background: `color-mix(in oklab, ${color} 30%, rgba(26,32,68,0.82))`,
        border: `1px solid color-mix(in oklab, ${color} 70%, transparent)`,
        boxShadow: `0 6px 30px -8px ${color}, inset 0 1px 0 rgba(255,255,255,0.16)`,
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        color: "#f2f5ff",
        textShadow: "0 1px 6px rgba(0,0,0,0.6)",
      }}
    >
      {/*
        投稿者名。名前は最長40文字入りうるので1行に切り詰め、
        吹き出しの幅が名前に引きずられて横に伸びないようにする。
      */}
      <span className="mb-0.5 block max-w-[18rem] truncate text-xs font-bold text-white/70">
        {name}
      </span>
      {text}
      {/* 吹き出しのしっぽ */}
      <span
        className="absolute -bottom-[7px] left-6 size-3 rotate-45"
        style={{
          background: `color-mix(in oklab, ${color} 30%, rgba(26,32,68,0.82))`,
          borderRight: `1px solid color-mix(in oklab, ${color} 70%, transparent)`,
          borderBottom: `1px solid color-mix(in oklab, ${color} 70%, transparent)`,
        }}
      />
    </div>
  );
}
