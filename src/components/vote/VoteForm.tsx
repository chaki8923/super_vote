"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState, useTransition } from "react";

import { getMyVote, submitVote } from "@/app/actions/vote";
import { CRITERIA, COMMENT_MAX_LENGTH, MAX_TOTAL_SCORE, sumScores } from "@/lib/criteria";
import type { Scores, Team } from "@/lib/types";
import { RatingStars } from "./RatingStars";

type Props = {
  team: Team;
  /** false になると入力がロックされる（＝管理者が締め切った） */
  open: boolean;
};

type PartialScores = { [K in keyof Scores]: number | null };

const EMPTY: PartialScores = {
  planning: null,
  implementation: null,
  uiux: null,
  ai: null,
  osekkai: null,
};

export function VoteForm({ team, open }: Props) {
  const [scores, setScores] = useState<PartialScores>(EMPTY);
  const [comment, setComment] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showToast, setShowToast] = useState(false);
  const [pending, startTransition] = useTransition();
  const toastTimer = useRef<number | null>(null);

  // 自分の既存の票を読み込んで初期値にする（＝締切までの編集を実現する）。
  // 対象チームが変わったときは呼び出し側が key でこの form ごと作り直すので、
  // ここで state を明示的に巻き戻す必要はない。
  useEffect(() => {
    let cancelled = false;

    getMyVote(team.id).then((vote) => {
      if (cancelled) return;
      if (vote) {
        setScores({
          planning: vote.planning,
          implementation: vote.implementation,
          uiux: vote.uiux,
          ai: vote.ai,
          osekkai: vote.osekkai,
        });
        setComment(vote.comment);
        setSavedAt(vote.updated_at);
      } else {
        setScores(EMPTY);
        setComment("");
        setSavedAt(null);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [team.id]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const filled = CRITERIA.filter((c) => scores[c.key] !== null).length;
  const allScored = filled === CRITERIA.length;
  const commentOk = comment.trim().length > 0;
  const canSubmit = allScored && commentOk && open && !pending && !loading;

  const currentTotal = allScored ? sumScores(scores as Scores) : null;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!allScored) return;
    setError(null);

    startTransition(async () => {
      const result = await submitVote({
        teamId: team.id,
        scores: scores as Scores,
        comment,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setSavedAt(result.data.updated_at);
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      setShowToast(true);
      toastTimer.current = window.setTimeout(() => setShowToast(false), 2600);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {/* --- 見出し --- */}
      <motion.div
        key={team.id}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="glass relative overflow-hidden rounded-2xl p-5"
      >
        <div
          className="absolute inset-x-0 top-0 h-1"
          style={{ background: team.color }}
        />
        <p className="font-[family-name:var(--font-display)] text-[10px] tracking-[0.35em] text-white/40">
          NOW VOTING
        </p>
        <h2
          className="mt-1.5 text-2xl leading-tight font-black sm:text-3xl"
          style={{ color: team.color }}
        >
          {team.name}
        </h2>
        <div className="mt-3 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8">
            <motion.div
              className="h-full rounded-full"
              style={{ background: team.color }}
              animate={{ width: `${(filled / CRITERIA.length) * 100}%` }}
              transition={{ type: "spring", stiffness: 200, damping: 26 }}
            />
          </div>
          <span className="tabular shrink-0 text-xs text-white/45">
            {filled}/{CRITERIA.length}
          </span>
        </div>
      </motion.div>

      {/* --- 5項目 --- */}
      <div className="glass flex flex-col gap-7 rounded-2xl p-5 sm:p-6">
        {CRITERIA.map((criterion, index) => (
          <motion.div
            key={criterion.key}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.05 + index * 0.05 }}
          >
            <RatingStars
              criterion={criterion}
              value={scores[criterion.key]}
              disabled={!open || loading}
              onChange={(value) =>
                setScores((prev) => ({ ...prev, [criterion.key]: value }))
              }
            />
          </motion.div>
        ))}

        <AnimatePresence>
          {currentTotal !== null && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center justify-between rounded-xl bg-white/4 px-4 py-3"
            >
              <span className="text-xs text-white/50">あなたの合計</span>
              <span className="tabular font-[family-name:var(--font-display)] text-xl font-bold">
                {currentTotal}
                <span className="ml-1 text-sm text-white/35">/ {MAX_TOTAL_SCORE}</span>
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* --- コメント --- */}
      <div className="glass flex flex-col gap-2.5 rounded-2xl p-5 sm:p-6">
        <div className="flex items-baseline justify-between">
          <label htmlFor="comment" className="text-[15px] font-bold">
            一言コメント <span className="text-rose-400">*</span>
          </label>
          <span
            className="tabular text-xs"
            style={{
              color:
                comment.length > COMMENT_MAX_LENGTH * 0.9
                  ? "#fb7185"
                  : "rgba(255,255,255,0.35)",
            }}
          >
            {comment.length} / {COMMENT_MAX_LENGTH}
          </span>
        </div>
        <p className="text-xs text-white/40">
          結果発表で、あなたの名前とともに画面に流れます
        </p>
        <textarea
          id="comment"
          value={comment}
          onChange={(e) => setComment(e.target.value.slice(0, COMMENT_MAX_LENGTH))}
          disabled={!open || loading}
          required
          rows={3}
          placeholder="発表で刺さったところ、すごかったところを一言で！"
          className="w-full resize-none rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-[15px] leading-relaxed outline-none transition focus:border-[var(--stage-accent)] focus:ring-2 focus:ring-[var(--stage-accent)]/30 disabled:opacity-45"
        />
      </div>

      <AnimatePresence>
        {error && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            role="alert"
            className="rounded-lg bg-rose-500/12 px-4 py-3 text-sm text-rose-300"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      {/* --- 送信 --- */}
      <div className="sticky bottom-4 z-10 flex flex-col gap-2">
        <motion.button
          type="submit"
          disabled={!canSubmit}
          whileTap={canSubmit ? { scale: 0.98 } : undefined}
          className="rounded-xl px-6 py-4 text-base font-bold text-ink-950 shadow-2xl transition disabled:cursor-not-allowed disabled:opacity-35"
          style={{
            background: team.color,
            boxShadow: canSubmit ? `0 10px 44px -10px ${team.color}` : "none",
          }}
        >
          {pending
            ? "送信中..."
            : !open
              ? "受付は終了しました"
              : savedAt
                ? "投票内容を更新する"
                : "投票する"}
        </motion.button>

        {savedAt && open && (
          <p className="text-center text-xs text-white/45">
            投票済み・締め切りまで何度でも変更できます
          </p>
        )}
        {!allScored && !loading && (
          <p className="text-center text-xs text-white/45">
            5項目すべてに点数をつけてください
          </p>
        )}
        {allScored && !commentOk && (
          <p className="text-center text-xs text-white/45">
            一言コメントを入力してください
          </p>
        )}
      </div>

      {/* --- 保存トースト --- */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 380, damping: 24 }}
            className="pointer-events-none fixed inset-x-0 bottom-24 z-50 mx-auto w-fit rounded-full px-6 py-3 text-sm font-bold text-ink-950 shadow-2xl"
            style={{ background: team.color }}
            role="status"
          >
            投票を保存しました
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}
