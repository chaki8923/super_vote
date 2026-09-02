"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";

import { CommentDanmaku } from "@/components/results/CommentDanmaku";
import { StageBackdrop } from "@/components/three/StageBackdrop";
import type { CommentItem, Team } from "@/lib/types";

type Props = {
  team: Team;
  comments: CommentItem[];
};

/** チーム名が着弾してから弾幕を湧かせ始めるまでの間 */
const DANMAKU_AT_MS = 600;

/**
 * 1チーム分のコメントだけを流し続ける画面。
 *
 * 発表フロー（/results）とは独立していて、session_state を一切見ない。
 * よって phase による /vote への強制遷移に巻き込まれず、URL を開いている
 * あいだずっとコメントが流れ続ける。
 *
 * 点数・順位は扱わない。渡ってくるのはチーム情報とコメント本文だけなので、
 * 発表前にこの URL を開いても結果を先取りすることはできない。
 */
export function CommentStage({ team, comments }: Props) {
  const [danmakuOn, setDanmakuOn] = useState(false);

  // チーム名を先に着地させてから賑やかにする
  useEffect(() => {
    const timer = window.setTimeout(() => setDanmakuOn(true), DANMAKU_AT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const color = team.color;

  return (
    <main
      className="stage-scope scanlines relative min-h-dvh overflow-hidden select-none"
      style={{ ["--stage-accent" as string]: color }}
    >
      <StageBackdrop color={color} energy={0.75} />

      {/* コメント弾幕は背景より手前、中央の見出しより奥 */}
      <CommentDanmaku comments={comments} color={color} active={danmakuOn} />

      <div className="pointer-events-none relative z-10 flex min-h-dvh flex-col items-center justify-center gap-4 px-5 py-10 text-center">
        <motion.p
          initial={{ opacity: 0, letterSpacing: "1.2em" }}
          animate={{ opacity: 1, letterSpacing: "0.45em" }}
          transition={{ duration: 0.9, ease: "easeOut" }}
          className="font-[family-name:var(--font-display)] text-[10px] text-white/75 sm:text-xs"
        >
          COMMENTS
        </motion.p>

        <motion.h1
          initial={{ opacity: 0, y: 40, scale: 1.5, filter: "blur(22px)" }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
          className="text-glow text-4xl font-black tracking-tight sm:text-6xl"
          style={{ color }}
        >
          {team.name}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 1 }}
          className="text-xs text-white/65"
        >
          {comments.length > 0
            ? `${comments.length} 件のコメントが届いています`
            : "まだコメントが届いていません"}
        </motion.p>
      </div>
    </main>
  );
}
