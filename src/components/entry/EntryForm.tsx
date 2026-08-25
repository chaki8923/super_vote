"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { registerVoter } from "@/app/actions/voter";
import type { Team, Voter } from "@/lib/types";

type Props = {
  teams: Team[];
  currentVoter: Voter | null;
  /** この人が既に1票でも投じているか。true なら所属チームを変えさせない。 */
  hasVoted: boolean;
};

/**
 * 選択状態。
 * null は「まだ選んでいない」、"none" は「どのチームにも所属していない」。
 * 送信時に "none" を null（＝ DB の team_id NULL）へ変換する。
 */
type Selection = number | "none" | null;

const NO_TEAM_COLOR = "#94a3b8";

export function EntryForm({ teams, currentVoter, hasVoted }: Props) {
  const router = useRouter();
  const [name, setName] = useState(currentVoter?.name ?? "");
  const [selection, setSelection] = useState<Selection>(() => {
    if (!currentVoter) return null;
    return currentVoter.team_id ?? "none";
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const accent =
    selection === "none"
      ? NO_TEAM_COLOR
      : (teams.find((t) => t.id === selection)?.color ?? "#22d3ee");
  const canSubmit = name.trim().length > 0 && selection !== null && !pending;

  // 投票済みの人はチームを変えると自分の票が消え、進捗の母数もずれるので固定する。
  // 名前だけはいつでも変更できる。サーバー側（registerVoter）でも同じ検証をしている。
  const teamLocked = currentVoter !== null && hasVoted;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (selection === null) return;
    setError(null);

    startTransition(async () => {
      const result = await registerVoter({
        name,
        teamId: selection === "none" ? null : selection,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // /vote は force-dynamic なので push だけで最新の内容が取れる。
      // ここで refresh() を併用するとルーターのアクションキューが詰まり、
      // 遷移しないまま「登録中...」で固まるので足さないこと。
      router.push("/vote");
    });
  }

  return (
    <div
      className="aurora-bg min-h-dvh px-5 py-10 sm:px-8"
      style={{ ["--stage-accent" as string]: accent }}
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-8">
        <motion.header
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="text-center"
        >
          <p className="font-[family-name:var(--font-display)] text-xs tracking-[0.4em] text-white/45">
            HACKATHON
          </p>
          <h1 className="text-glow mt-2 font-[family-name:var(--font-display)] text-4xl font-black tracking-tight sm:text-5xl">
            VOTE
          </h1>
          <p className="mt-3 text-sm text-white/60">
            お名前と所属チームを入力してください
          </p>
        </motion.header>

        <motion.form
          onSubmit={handleSubmit}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: "easeOut" }}
          className="glass flex flex-col gap-7 rounded-3xl p-6 sm:p-8"
        >
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium text-white/80">
              お名前 <span className="text-rose-400">*</span>
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              required
              autoComplete="name"
              placeholder="山田 太郎"
              className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-base outline-none transition focus:border-[var(--stage-accent)] focus:ring-2 focus:ring-[var(--stage-accent)]/30"
            />
          </label>

          <fieldset className="flex flex-col gap-3" disabled={teamLocked}>
            <legend className="mb-1 text-sm font-medium text-white/80">
              所属チーム <span className="text-rose-400">*</span>
            </legend>
            {teamLocked ? (
              <p className="mb-1 rounded-lg bg-amber-400/10 px-3 py-2 text-xs leading-relaxed text-amber-200/90">
                既に投票しているため、所属チームは変更できません。お名前だけ変更できます。
              </p>
            ) : (
              <p className="mb-1 text-xs text-white/45">
                自分の所属チームには投票できません
              </p>
            )}
            <div className="grid gap-2.5">
              {teams.map((team) => {
                const selected = team.id === selection;
                return (
                  <motion.button
                    key={team.id}
                    type="button"
                    onClick={() => setSelection(team.id)}
                    whileTap={teamLocked ? undefined : { scale: 0.985 }}
                    aria-pressed={selected}
                    className="relative flex items-center gap-3.5 overflow-hidden rounded-xl border px-4 py-3.5 text-left transition disabled:cursor-not-allowed"
                    style={{
                      borderColor: selected ? team.color : "rgba(255,255,255,0.09)",
                      background: selected
                        ? `color-mix(in oklab, ${team.color} 16%, transparent)`
                        : "rgba(0,0,0,0.25)",
                      opacity: teamLocked && !selected ? 0.3 : 1,
                    }}
                  >
                    <span
                      className="size-3 shrink-0 rounded-full transition"
                      style={{
                        background: team.color,
                        boxShadow: selected ? `0 0 14px ${team.color}` : "none",
                      }}
                    />
                    <span className="flex-1 text-[15px] font-medium">{team.name}</span>
                    <AnimatePresence>
                      {selected && (
                        <motion.span
                          initial={{ scale: 0, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0, opacity: 0 }}
                          transition={{ type: "spring", stiffness: 420, damping: 22 }}
                          className="font-[family-name:var(--font-display)] text-xs tracking-widest"
                          style={{ color: team.color }}
                        >
                          SELECTED
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                );
              })}

              {/*
                観覧・運営・メンターなど、どのチームにも属さない投票者用。
                この人たちは自チーム投票の制限を受けないので全5チームに投票できる。
              */}
              <motion.button
                type="button"
                onClick={() => setSelection("none")}
                whileTap={teamLocked ? undefined : { scale: 0.985 }}
                aria-pressed={selection === "none"}
                className="relative mt-1 flex items-center gap-3.5 overflow-hidden rounded-xl border border-dashed px-4 py-3.5 text-left transition disabled:cursor-not-allowed"
                style={{
                  borderColor:
                    selection === "none" ? NO_TEAM_COLOR : "rgba(255,255,255,0.14)",
                  background:
                    selection === "none"
                      ? `color-mix(in oklab, ${NO_TEAM_COLOR} 16%, transparent)`
                      : "rgba(0,0,0,0.25)",
                  opacity: teamLocked && selection !== "none" ? 0.3 : 1,
                }}
              >
                <span
                  className="size-3 shrink-0 rounded-full transition"
                  style={{
                    background: NO_TEAM_COLOR,
                    boxShadow: selection === "none" ? `0 0 14px ${NO_TEAM_COLOR}` : "none",
                  }}
                />
                <span className="flex-1">
                  <span className="block text-[15px] font-medium">
                    どのチームにも所属していない
                  </span>
                  <span className="mt-0.5 block text-xs text-white/45">
                    観覧・運営・メンターの方。全チームに投票できます
                  </span>
                </span>
                <AnimatePresence>
                  {selection === "none" && (
                    <motion.span
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 420, damping: 22 }}
                      className="font-[family-name:var(--font-display)] text-xs tracking-widest"
                      style={{ color: NO_TEAM_COLOR }}
                    >
                      SELECTED
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            </div>
          </fieldset>

          <AnimatePresence>
            {error && (
              <motion.p
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="rounded-lg bg-rose-500/12 px-4 py-3 text-sm text-rose-300"
                role="alert"
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>

          <motion.button
            type="submit"
            disabled={!canSubmit}
            whileTap={canSubmit ? { scale: 0.98 } : undefined}
            className="rounded-xl px-6 py-4 text-base font-bold text-ink-950 transition disabled:cursor-not-allowed disabled:opacity-35"
            style={{
              background: accent,
              boxShadow: canSubmit ? `0 8px 40px -8px ${accent}` : "none",
            }}
          >
            {pending ? "登録中..." : currentVoter ? "登録内容を更新して進む" : "参加する"}
          </motion.button>

          {currentVoter && (
            <button
              type="button"
              onClick={() => router.push("/vote")}
              className="text-center text-sm text-white/50 underline-offset-4 transition hover:text-white/80 hover:underline"
            >
              変更せずに投票画面へ戻る
            </button>
          )}
        </motion.form>
      </div>
    </div>
  );
}
