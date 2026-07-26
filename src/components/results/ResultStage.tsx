"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { getRevealPayload } from "@/app/actions/results";
import { useFireworks } from "@/hooks/useFireworks";
import { useSessionState } from "@/hooks/useSessionState";
import { StageBackdrop } from "@/components/three/StageBackdrop";
import { randomColorIndex, type BurstPoint } from "@/lib/fireworks";
import type { RevealPayload, SessionState, Team } from "@/lib/types";
import { FireworksLayer, type FireworksHandle } from "./FireworksLayer";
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

  // --- みんなで打ち上げる花火 ---
  const fireworksRef = useRef<FireworksHandle>(null);

  const handleRemoteBurst = useCallback((point: BurstPoint) => {
    fireworksRef.current?.spawn(point.x, point.y, point.c);
  }, []);

  const { send } = useFireworks({
    enabled: phase === "reveal",
    onBurst: handleRemoteBurst,
  });

  function handlePointerDown(event: React.PointerEvent<HTMLElement>) {
    if (phase !== "reveal") return;

    const rect = event.currentTarget.getBoundingClientRect();
    const point: BurstPoint = {
      // 端末ごとの解像度差を吸収するため 0〜1 の比率で持つ
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
      c: randomColorIndex(),
    };

    // 自分の画面には即座に出し、他の参加者へはまとめて送る
    fireworksRef.current?.spawn(point.x, point.y, point.c);
    send(point);
  }

  // 発表チームが変わったら前のチームの花火を消す
  useEffect(() => {
    fireworksRef.current?.clear();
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
      className="stage-scope scanlines relative min-h-dvh touch-manipulation overflow-hidden select-none"
      style={{ ["--stage-accent" as string]: activeColor }}
      onPointerDown={handlePointerDown}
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

      {/* 花火は最前面。pointer-events-none なのでクリックは main が拾う */}
      <FireworksLayer ref={fireworksRef} />

      {/* 操作に気づいてもらうためのヒント（投影画面では出さない） */}
      {phase === "reveal" && !stage && <TapHint />}
    </main>
  );
}

/** 発表が始まってしばらくしてから出て、少ししたら消える操作ヒント。 */
function TapHint() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const show = window.setTimeout(() => setVisible(true), 1200);
    const hide = window.setTimeout(() => setVisible(false), 7000);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.5 }}
          className="glass pointer-events-none absolute inset-x-0 bottom-6 z-40 mx-auto w-fit rounded-full px-5 py-2.5 text-xs font-bold text-white/80"
        >
          画面をタップすると花火が上がります 🎆
        </motion.p>
      )}
    </AnimatePresence>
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
