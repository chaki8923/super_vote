"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useSessionState } from "@/hooks/useSessionState";
import type { SessionState, Team, Voter } from "@/lib/types";
import { VoteForm } from "./VoteForm";
import { WaitingScreen } from "./WaitingScreen";

type Props = {
  teams: Team[];
  voter: Voter;
  initialSession: SessionState;
};

/**
 * 進行状態に応じて表示を切り替える参加者画面のシェル。
 * 表示の分岐はすべて session の1オブジェクトから導出する。
 */
export function VoteClient({ teams, voter, initialSession }: Props) {
  const router = useRouter();
  const { session, status } = useSessionState(initialSession);

  const phase = session?.phase ?? "lobby";
  const activeTeam = teams.find((t) => t.id === session?.active_team_id) ?? null;
  const myTeam = teams.find((t) => t.id === voter.team_id) ?? null;
  const isMyTeamPresenting = activeTeam?.id === voter.team_id;

  // 結果発表が始まったら全参加者を発表画面へ送る
  useEffect(() => {
    if (phase === "reveal") {
      router.replace("/results");
    }
  }, [phase, router]);

  const accent = activeTeam?.color ?? myTeam?.color ?? "#22d3ee";

  return (
    <div
      className="aurora-bg min-h-dvh px-4 py-6 sm:px-6 sm:py-10"
      style={{ ["--stage-accent" as string]: accent }}
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        {/* ヘッダー: 自分の登録情報と接続状態 */}
        <header className="flex items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{voter.name}</p>
            <p
              className="truncate text-xs"
              style={{ color: myTeam?.color ?? "rgba(255,255,255,0.45)" }}
            >
              {/* 所属なしの投票者（観覧・運営）はチーム名の代わりにこう出す */}
              {myTeam?.name ?? "所属なし（全チームに投票できます）"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span
              className="flex items-center gap-1.5 text-[10px] tracking-widest text-white/40"
              title={status === "live" ? "リアルタイム接続中" : "再接続しています"}
            >
              <motion.span
                className="size-1.5 rounded-full"
                style={{ background: status === "live" ? "#34d399" : "#fbbf24" }}
                animate={{ opacity: status === "live" ? [1, 0.35, 1] : 1 }}
                transition={{ duration: 2, repeat: Infinity }}
              />
              {status === "live" ? "LIVE" : "RECONNECTING"}
            </span>
            <Link
              href="/?edit=1"
              className="text-xs text-white/40 underline-offset-4 transition hover:text-white/75 hover:underline"
            >
              変更
            </Link>
          </div>
        </header>

        <AnimatePresence mode="wait">
          {phase === "lobby" && (
            <motion.div key="lobby" exit={{ opacity: 0 }}>
              <WaitingScreen
                accent={accent}
                title="まもなく開始します"
                message="管理者が投票を開始すると、この画面が自動で投票フォームに切り替わります。このページを開いたままお待ちください。"
              />
            </motion.div>
          )}

          {phase === "voting" && isMyTeamPresenting && (
            <motion.div key="own-team" exit={{ opacity: 0 }}>
              <WaitingScreen
                accent={accent}
                title="あなたのチームの発表中です"
                message={`${myTeam?.name} は自分の所属チームのため投票できません。次のチームの受付が始まるまでお待ちください。`}
              />
            </motion.div>
          )}

          {phase === "voting" && activeTeam && !isMyTeamPresenting && (
            <motion.div
              key={`vote-${activeTeam.id}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              {/* key を変えることで、対象チームが変わるたびに入力状態を作り直す */}
              <VoteForm key={activeTeam.id} team={activeTeam} open />
            </motion.div>
          )}

          {phase === "intermission" && (
            <motion.div key="closed" exit={{ opacity: 0 }}>
              <WaitingScreen
                accent={accent}
                title="投票を締め切りました"
                message="ご協力ありがとうございました。次のチームの発表・投票開始までお待ちください。"
              />
            </motion.div>
          )}

          {phase === "reveal" && (
            <motion.div key="to-results" exit={{ opacity: 0 }}>
              <WaitingScreen
                accent={accent}
                title="結果発表へ"
                message="発表画面に切り替えています..."
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* 投票済みチームの一覧 */}
        <VotedSummary teams={teams} session={session} voterTeamId={voter.team_id} />
      </div>
    </div>
  );
}

function VotedSummary({
  teams,
  session,
  voterTeamId,
}: {
  teams: Team[];
  session: SessionState | null;
  /** null は所属なし（どのチームも「自チーム」にならない） */
  voterTeamId: number | null;
}) {
  const closed = session?.closed_team_ids ?? [];
  const active = session?.active_team_id ?? null;

  return (
    <div className="glass rounded-2xl px-4 py-3.5">
      <p className="mb-2.5 text-[10px] tracking-[0.3em] text-white/35">PROGRESS</p>
      <ul className="flex flex-col gap-1.5">
        {teams.map((team) => {
          const isMine = team.id === voterTeamId;
          const isClosed = closed.includes(team.id);
          const isActive = active === team.id;

          return (
            <li key={team.id} className="flex items-center gap-2.5 text-xs">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{
                  background: isMine
                    ? "rgba(255,255,255,0.15)"
                    : isClosed || isActive
                      ? team.color
                      : "rgba(255,255,255,0.15)",
                  boxShadow: isActive ? `0 0 10px ${team.color}` : "none",
                }}
              />
              <span className={isMine ? "flex-1 text-white/30" : "flex-1 text-white/70"}>
                {team.name}
              </span>
              <span className="shrink-0 text-[10px] tracking-wider text-white/35">
                {isMine ? "自チーム" : isActive ? "受付中" : isClosed ? "締切" : "—"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
