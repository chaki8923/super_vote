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
  /** 1位のチーム名が着弾した瞬間に呼ばれる */
  onChampion?: () => void;
};

const RANK_AT_MS = 500;
const DIM_AT_MS = 3400;
const NAME_AT_MS = 3600;
const DANMAKU_AT_MS = 4000;
/** チーム名が着弾してから紙吹雪を降らせるまでの間 */
const CHAMPION_AFTER_NAME_MS = 300;

/**
 * 1チーム分の発表演出。
 *
 * 0.0s  暗転から光が走る
 * 0.5s  順位が叩きつけられる
 * 1.5s  平均点のカウントアップ開始
 * 3.4s  画面が一段暗くなる（タメ）
 * 3.6s  チーム名がせり上がる ← クライマックス
 * 4.0s  レーダーチャートが描かれ、コメントが下からポコポコ湧き始める
 *
 * 「誰の点数か」を伏せたまま順位と点数を先に出し、最後にチーム名で回収する。
 *
 * 全チームの投票が締め切られるまでは順位が確定しないため、
 * payload.rankReady が false のときは順位のビートだけを省く。
 * タメとチーム名は順位の有無に関わらず走るので、その場合は
 * 「点数 → タメ → チーム名」として成立する。
 */
export function TeamReveal({ payload, stage = false, onChampion }: Props) {
  const { result, comments, rankReady } = payload;
  // チームが変わると ResultStage 側の key でこのコンポーネントごと作り直されるため、
  // 初期値 false から時間差で true にするだけでよい。
  const [rankOn, setRankOn] = useState(false);
  const [dimOn, setDimOn] = useState(false);
  const [nameOn, setNameOn] = useState(false);
  const [danmakuOn, setDanmakuOn] = useState(false);

  const isChampion = rankReady && result.rank === 1;

  useEffect(() => {
    const timers = [
      ...(rankReady ? [window.setTimeout(() => setRankOn(true), RANK_AT_MS)] : []),
      window.setTimeout(() => setDimOn(true), DIM_AT_MS),
      window.setTimeout(() => setNameOn(true), NAME_AT_MS),
      window.setTimeout(() => setDanmakuOn(true), DANMAKU_AT_MS),
      // 紙吹雪はクライマックス（チーム名の着弾）に合わせる
      ...(isChampion && onChampion
        ? [window.setTimeout(onChampion, NAME_AT_MS + CHAMPION_AFTER_NAME_MS)]
        : []),
    ];
    return () => timers.forEach(window.clearTimeout);
  }, [rankReady, isChampion, onChampion]);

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
        チーム名を浮かせるための暗転ヴェール。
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
        {/* --- 順位 --- */}
        <AnimatePresence>
          {rankOn && (
            <motion.div
              key={`rank-${result.team_id}`}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.3 }}
            >
              <RankReveal rank={result.rank} teamColor={color} stage={stage} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* --- スコア --- */}
        <motion.div
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 140, damping: 18, delay: 1.4 }}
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
              delay={1.5}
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

        {/* --- チーム名（クライマックス） --- */}
        <AnimatePresence>
          {nameOn && (
            <motion.div
              key={`name-${result.team_id}`}
              className="flex flex-col items-center gap-3"
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.3 }}
            >
              <motion.p
                initial={{ opacity: 0, letterSpacing: "1.2em" }}
                animate={{ opacity: 1, letterSpacing: "0.45em" }}
                transition={{ duration: 0.9, ease: "easeOut" }}
                className="font-[family-name:var(--font-display)] text-[10px] text-white/75 sm:text-xs"
              >
                RESULT
              </motion.p>

              <motion.h1
                initial={{ opacity: 0, y: 40, scale: 1.5, filter: "blur(22px)" }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
                className={`text-glow font-black tracking-tight ${
                  stage ? "text-6xl sm:text-8xl" : "text-4xl sm:text-6xl"
                }`}
                style={{ ["--stage-accent" as string]: color, color }}
              >
                {result.team_name}
              </motion.h1>
            </motion.div>
          )}
        </AnimatePresence>

        {/* --- レーダー --- */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 4.0 }}
        >
          <CriteriaRadar
            result={result}
            color={color}
            size={stage ? 340 : 270}
            delay={4.1}
          />
        </motion.div>

        {/* --- コメント件数 --- */}
        <AnimatePresence>
          {comments.length > 0 && (
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 4.6 }}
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
