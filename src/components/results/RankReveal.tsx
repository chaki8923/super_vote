"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useEffect } from "react";

type Props = {
  rank: number;
  /** チームカラー。4位以下の意匠に使う */
  teamColor: string;
  stage?: boolean;
  /** 着弾の瞬間に呼ばれる。1位のときだけ親が紙吹雪を出す */
  onImpact?: () => void;
};

type Medal = {
  /** 数字とリングの主色 */
  main: string;
  /** グラデーションの明るい側 */
  light: string;
  /** グラデーションの暗い側 */
  dark: string;
  crown: boolean;
  wordmark: string | null;
};

const ORDINAL = ["", "1st", "2nd", "3rd", "4th", "5th"];

/** 1〜3位は金銀銅、4位以下はチームカラーで統一する。 */
function medalFor(rank: number, teamColor: string): Medal {
  if (rank === 1) {
    return {
      main: "#fbbf24",
      light: "#fde047",
      dark: "#f59e0b",
      crown: true,
      wordmark: "CHAMPION",
    };
  }
  if (rank === 2) {
    return { main: "#e2e8f0", light: "#f8fafc", dark: "#94a3b8", crown: false, wordmark: null };
  }
  if (rank === 3) {
    return { main: "#d9a066", light: "#f0c08a", dark: "#a9713c", crown: false, wordmark: null };
  }
  return { main: teamColor, light: teamColor, dark: teamColor, crown: false, wordmark: null };
}

/**
 * 順位を叩きつけるクライマックス演出。
 *
 * スコアのカウントアップが終わって一拍おいた後に、このコンポーネントが
 * マウントされる（呼び出し側が条件レンダリングでタイミングを作る）。
 * マウント直後から 0 秒で動き出す設計にしてあるので、delay の管理は親に閉じる。
 */
export function RankReveal({ rank, teamColor, stage = false, onImpact }: Props) {
  const medal = medalFor(rank, teamColor);
  const reduced = useReducedMotion() ?? false;
  const isChampion = rank === 1;

  useEffect(() => {
    if (!isChampion || !onImpact) return;
    // 数字が着弾したフレームに合わせて紙吹雪を出す
    const timer = window.setTimeout(onImpact, reduced ? 0 : 320);
    return () => window.clearTimeout(timer);
  }, [isChampion, onImpact, reduced]);

  const numeralSize = stage
    ? isChampion
      ? "text-[13rem] leading-[0.85]"
      : "text-[10rem] leading-[0.85]"
    : isChampion
      ? "text-[7rem] leading-[0.85]"
      : "text-[5.5rem] leading-[0.85]";

  return (
    <div className="relative flex flex-col items-center">
      {/* 着弾のフラッシュ */}
      {!reduced && (
        <motion.div
          className="pointer-events-none fixed inset-0 z-30"
          style={{ background: medal.light }}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.38, 0] }}
          transition={{ duration: 0.45, times: [0, 0.15, 1], ease: "easeOut" }}
        />
      )}

      {/* 衝撃波リング */}
      {!reduced &&
        [0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="pointer-events-none absolute top-1/2 left-1/2 size-40 rounded-full border-2"
            style={{ borderColor: medal.main, x: "-50%", y: "-50%" }}
            initial={{ scale: 0.2, opacity: 0.9 }}
            animate={{ scale: 3.6, opacity: 0 }}
            transition={{ duration: 1.1, delay: i * 0.09, ease: "easeOut" }}
          />
        ))}

      {/* 1位のみ: 回転する光輪 */}
      {isChampion && !reduced && (
        <motion.span
          className="pointer-events-none absolute top-1/2 left-1/2 size-[22rem] rounded-full opacity-45 blur-2xl"
          style={{
            x: "-50%",
            y: "-50%",
            background: `conic-gradient(from 0deg, transparent, ${medal.light}, transparent 55%, ${medal.dark}, transparent)`,
          }}
          initial={{ rotate: 0, scale: 0.6, opacity: 0 }}
          animate={{ rotate: 360, scale: 1, opacity: 0.45 }}
          transition={{
            rotate: { duration: 9, repeat: Infinity, ease: "linear" },
            scale: { duration: 0.9, ease: "easeOut" },
            opacity: { duration: 0.9 },
          }}
        />
      )}

      {/* 本体 */}
      <motion.div
        className="relative z-10 flex flex-col items-center"
        initial={reduced ? { opacity: 0 } : { scale: 3.4, opacity: 0, filter: "blur(30px)" }}
        animate={
          reduced
            ? { opacity: 1 }
            : {
                scale: 1,
                opacity: 1,
                filter: "blur(0px)",
                // 着弾時のわずかな横揺れ（画面全体は揺らさない）
                x: [0, -7, 5, -3, 0],
              }
        }
        transition={
          reduced
            ? { duration: 0.3 }
            : {
                scale: { type: "spring", stiffness: 200, damping: 14 },
                opacity: { duration: 0.28 },
                filter: { duration: 0.42 },
                x: { duration: 0.5, delay: 0.3 },
              }
        }
      >
        {/* 王冠（1位のみ） */}
        {medal.crown && (
          <motion.svg
            width={stage ? 96 : 64}
            height={stage ? 72 : 48}
            viewBox="0 0 48 36"
            className="mb-1"
            initial={{ y: -24, opacity: 0, rotate: -12 }}
            animate={{ y: 0, opacity: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 15, delay: 0.42 }}
            aria-hidden
          >
            <defs>
              <linearGradient id="crown-gold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={medal.light} />
                <stop offset="100%" stopColor={medal.dark} />
              </linearGradient>
            </defs>
            <path
              d="M4 30 L2 10 L14 19 L24 4 L34 19 L46 10 L44 30 Z"
              fill="url(#crown-gold)"
              stroke={medal.light}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <rect x="4" y="30" width="40" height="4" rx="1.6" fill="url(#crown-gold)" />
            {[8, 24, 40].map((cx) => (
              <circle key={cx} cx={cx} cy={25} r={2} fill={medal.light} />
            ))}
          </motion.svg>
        )}

        {/* 順位バッジ */}
        <div
          className="relative flex flex-col items-center rounded-[2rem] px-10 py-6"
          style={{
            background: `linear-gradient(160deg, color-mix(in oklab, ${medal.main} 30%, rgba(26,32,70,0.9)), rgba(16,20,48,0.92))`,
            border: `1.5px solid ${medal.main}`,
            boxShadow: `0 0 110px -14px ${medal.main}, inset 0 1px 0 color-mix(in oklab, ${medal.light} 60%, transparent)`,
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
          }}
        >
          <span
            className="font-[family-name:var(--font-display)] text-[10px] tracking-[0.42em]"
            style={{ color: `color-mix(in oklab, ${medal.main} 75%, white)` }}
          >
            {ORDINAL[rank] ?? `${rank}th`} PLACE
          </span>

          <div className="flex items-baseline gap-2">
            <span className="mb-1 self-end text-lg font-bold text-white/55 sm:text-xl">第</span>
            <span
              className={`tabular font-[family-name:var(--font-display)] font-black ${numeralSize}`}
              style={{
                background: `linear-gradient(175deg, ${medal.light}, ${medal.main} 55%, ${medal.dark})`,
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
                filter: `drop-shadow(0 0 26px color-mix(in oklab, ${medal.main} 60%, transparent))`,
              }}
            >
              {rank}
            </span>
            <span className="mb-1 self-end text-lg font-bold text-white/55 sm:text-xl">位</span>
          </div>

          {medal.wordmark && (
            <motion.span
              className="font-[family-name:var(--font-display)] text-sm font-black tracking-[0.3em] sm:text-base"
              style={{ color: medal.light }}
              initial={{ opacity: 0, letterSpacing: "0.9em" }}
              animate={{ opacity: 1, letterSpacing: "0.3em" }}
              transition={{ duration: 0.8, delay: 0.55, ease: "easeOut" }}
            >
              {medal.wordmark}
            </motion.span>
          )}
        </div>
      </motion.div>
    </div>
  );
}
