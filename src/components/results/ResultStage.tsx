"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { getRevealPayload } from "@/app/actions/results";
import { useSessionState } from "@/hooks/useSessionState";
import { StageBackdrop } from "@/components/three/StageBackdrop";
import type { RevealPayload, SessionState, Team } from "@/lib/types";
import { TeamReveal } from "./TeamReveal";

type Props = {
  teams: Team[];
  initialSession: SessionState;
  /** ?stage=1 で開いた投影用モード */
  stage?: boolean;
};

/**
 * 結果発表画面のルート。
 *
 * 管理者の操作 → session_state 更新 → Realtime → ここで phase が切り替わり、
 * 参加者全員の画面が同時に動く。点数とコメントは phase が変わってから
 * Server Action で取りに行くので、未発表チームのデータは端末に届かない。
 *
 * 総合ランキング画面は持たない。順位は各チームの発表演出の中で出す。
 */
export function ResultStage({ teams, initialSession, stage = false }: Props) {
  const router = useRouter();
  const { session } = useSessionState(initialSession);
  const [reveal, setReveal] = useState<RevealPayload | null>(null);
  // 紙吹雪はチーム単位で管理する。boolean だと次のチームに持ち越されてしまう。
  const [confettiTeamId, setConfettiTeamId] = useState<number | null>(null);

  const phase = session?.phase ?? "lobby";
  const revealedTeamId = session?.revealed_team_id ?? null;

  // 発表が終わったら投票画面に戻す
  useEffect(() => {
    if (phase !== "reveal") {
      router.replace("/vote");
    }
  }, [phase, router]);

  // 発表対象が変わるたびに取得する。
  // 古い結果を state から消して回る代わりに、下の描画側で「今の発表対象と
  // 一致しているか」を確認することで、前のチームの点数が一瞬映るのを防ぐ。
  useEffect(() => {
    if (phase !== "reveal" || revealedTeamId === null) return;

    let cancelled = false;
    getRevealPayload(revealedTeamId).then((payload) => {
      if (!cancelled) setReveal(payload);
    });
    return () => {
      cancelled = true;
    };
  }, [phase, revealedTeamId]);

  const handleChampion = useCallback(() => {
    setConfettiTeamId(revealedTeamId);
  }, [revealedTeamId]);

  // 表示してよいのは「今まさに発表対象になっているチーム」の結果だけ
  const currentReveal =
    phase === "reveal" && reveal?.result.team_id === revealedTeamId ? reveal : null;

  const isChampionReveal =
    currentReveal !== null && currentReveal.rankReady && currentReveal.result.rank === 1;
  // 発表中のチームで着弾済みのときだけ降らせる
  const showConfetti = confettiTeamId !== null && confettiTeamId === revealedTeamId;

  const activeColor = teams.find((t) => t.id === revealedTeamId)?.color ?? "#22d3ee";

  return (
    <main
      className="stage-scope scanlines relative min-h-dvh overflow-hidden"
      style={{ ["--stage-accent" as string]: activeColor }}
    >
      <StageBackdrop
        color={activeColor}
        // 1位の発表だけ背景の情報量を上げる
        energy={isChampionReveal ? 1 : 0.75}
        showCrystal={phase === "reveal"}
        showConfetti={showConfetti}
      />

      <div className="relative z-10">
        <AnimatePresence mode="wait">
          {currentReveal && (
            <motion.div
              key={`reveal-${currentReveal.result.team_id}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
            >
              <TeamReveal
                payload={currentReveal}
                stage={stage}
                onChampion={handleChampion}
              />
            </motion.div>
          )}

          {phase === "reveal" && !currentReveal && (
            <motion.div key="reveal-loading" exit={{ opacity: 0 }}>
              <StagePlaceholder label="結果を読み込んでいます" />
            </motion.div>
          )}

          {phase !== "reveal" && (
            <motion.div key="idle" exit={{ opacity: 0 }}>
              <StagePlaceholder label="投票画面に戻ります" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </main>
  );
}

function StagePlaceholder({ label }: { label: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5">
      <motion.div
        className="size-10 rounded-full border-2 border-white/15 border-t-[var(--stage-accent)]"
        animate={{ rotate: 360 }}
        transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }}
      />
      <p className="text-sm text-white/50">{label}</p>
    </div>
  );
}
