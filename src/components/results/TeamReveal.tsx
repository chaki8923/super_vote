"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

import { MAX_TOTAL_SCORE } from "@/lib/criteria";
import type { RevealPayload } from "@/lib/types";
import { CommentDanmaku } from "./CommentDanmaku";
import { CriteriaRadar } from "./CriteriaRadar";
import { RankReveal } from "./RankReveal";
import { ScoreCounter } from "./ScoreCounter";

type Props = {
  payload: RevealPayload;
  /** 大画面投影モード（余白と文字を大きくする） */
  stage?: boolean;
  /** 1位の順位が着弾した瞬間に呼ばれる */
  onChampion?: () => void;
};

const DANMAKU_AT_MS = 2000;
const DIM_AT_MS = 3400;
const RANK_AT_MS = 3600;

/**
 * 1チーム分の発表演出。
 *
 * 0.0s  暗転から光が走る
 * 0.5s  チーム名がせり上がる
 * 1.2s  平均点のカウントアップ開始
 * 1.6s  レーダーチャートが描かれる
 * 2.0s  コメントが下からポコポコ湧き始める
 * 3.4s  画面が一段暗くなる（タメ）
 * 3.6s  順位が叩きつけられる ← クライマックス
 *
 * 全チームの投票が締め切られるまでは順位が確定しないため、
 * payload.rankReady が false のときは順位のビートを丸ごと省く。
 */
export function TeamReveal({ payload, stage = false, onChampion }: Props) {
  const { result, comments, rankReady } = payload;
  // チームが変わると ResultStage 側の key でこのコンポーネントごと作り直されるため、
  // 初期値 false から時間差で true にするだけでよい。
  const [danmakuOn, setDanmakuOn] = useState(false);
  const [dimOn, setDimOn] = useState(false);
  const [rankOn, setRankOn] = useState(false);

  useEffect(() => {
    const timers = [
      window.setTimeout(() => setDanmakuOn(true), DANMAKU_AT_MS),
      ...(rankReady
        ? [
            window.setTimeout(() => setDimOn(true), DIM_AT_MS),
            window.setTimeout(() => setRankOn(true), RANK_AT_MS),
          ]
        : []),
    ];
    return () => timers.forEach(window.clearTimeout);
  }, [rankReady]);

  const color = result.team_color;

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 py-10">
      {/* コメント弾幕は本体より奥、背景より手前 */}
      <CommentDanmaku
        key={result.team_id}
        comments={comments}
        color={color}
        active={danmakuOn}
      />

      {/* 光のワイプ */}
      <motion.div
        key={`sweep-${result.team_id}`}
        className="pointer-events-none absolute inset-0 z-20"
        style={{ background: `linear-gradient(100deg, transparent 35%, ${color} 50%, transparent 65%)` }}
        initial={{ x: "-120%", opacity: 0.85 }}
        animate={{ x: "120%", opacity: 0 }}
        transition={{ duration: 1.1, ease: "easeInOut" }}
      />

      {/*
        順位を浮かせるための暗転ヴェール。
        一瞬だけ落として着弾を引き立て、すぐ薄く戻す。
        落としたままにすると発表の残り時間ずっと画面が暗くなってしまう。
      */}
      <motion.div
        className="pointer-events-none absolute inset-0 z-[15] bg-ink-950"
        initial={{ opacity: 0 }}
        animate={{ opacity: dimOn ? [0, 0.3, 0.1] : 0 }}
        transition={{ duration: 1.5, times: [0, 0.28, 1], ease: "easeInOut" }}
      />

      <div className="relative z-10 flex w-full max-w-4xl flex-col items-center gap-8 text-center">
        {/* --- チーム名 --- */}
        <div className="flex flex-col items-center gap-3">
          <motion.p
            initial={{ opacity: 0, letterSpacing: "1.2em" }}
            animate={{ opacity: 1, letterSpacing: "0.45em" }}
            transition={{ duration: 0.9, delay: 0.35, ease: "easeOut" }}
            className="font-[family-name:var(--font-display)] text-[10px] text-white/75 sm:text-xs"
          >
            RESULT
          </motion.p>

          <motion.h1
            key={`name-${result.team_id}`}
            initial={{ opacity: 0, y: 40, scale: 1.5, filter: "blur(22px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            transition={{ duration: 1, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className={`text-glow font-black tracking-tight ${
              stage ? "text-6xl sm:text-8xl" : "text-4xl sm:text-6xl"
            }`}
            style={{ ["--stage-accent" as string]: color, color }}
          >
            {result.team_name}
          </motion.h1>
        </div>

        {/* --- 順位（クライマックス） --- */}
        <AnimatePresence>
          {rankOn && (
            <motion.div
              key={`rank-${result.team_id}`}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.3 }}
            >
              <RankReveal
                rank={result.rank}
                teamColor={color}
                stage={stage}
                onImpact={onChampion}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* --- スコア --- */}
        <motion.div
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 140, damping: 18, delay: 1.05 }}
          className="glass flex flex-col items-center gap-1 rounded-3xl px-9 py-6"
          style={{ borderColor: `${color}55`, boxShadow: `0 0 60px -20px ${color}` }}
        >
          <p className="font-[family-name:var(--font-display)] text-[10px] tracking-[0.35em] text-white/65">
            AVERAGE SCORE
          </p>
          <div className="flex items-baseline gap-1.5">
            <ScoreCounter
              value={result.avg_score}
              decimals={2}
              delay={1.2}
              className={`tabular font-[family-name:var(--font-display)] font-black ${
                stage ? "text-8xl sm:text-9xl" : "text-6xl sm:text-7xl"
              }`}
            />
            <span className="font-[family-name:var(--font-display)] text-xl text-white/55 sm:text-2xl">
              / {MAX_TOTAL_SCORE}
            </span>
          </div>

          <p className="mt-1.5 text-xs text-white/70">
            {result.voter_count} 名が評価 ・ 合計 {result.total_score} 点
          </p>
          <p className="text-[10px] text-white/50">
            投票者数の差をなくすため平均点で比較しています
          </p>
        </motion.div>

        {/* --- レーダー --- */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 1.5 }}
        >
          <CriteriaRadar
            result={result}
            color={color}
            size={stage ? 340 : 270}
            delay={1.6}
          />
        </motion.div>

        {/* --- コメント件数 --- */}
        <AnimatePresence>
          {comments.length > 0 && (
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 2.2 }}
              className="text-xs text-white/65"
            >
              {comments.length} 件のコメントが届いています
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
