"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";

import {
  backToIntermission,
  clearAllVotes,
  closeVoting,
  getAdminOverview,
  logoutAdmin,
  openVoting,
  resetProgress,
  type AdminOverview,
} from "@/app/admin/actions";
import { useSessionState } from "@/hooks/useSessionState";
import type { SessionState, Team } from "@/lib/types";
import { PresentationOrderList } from "./PresentationOrderList";

type Props = {
  teams: Team[];
  initialSession: SessionState;
};

const PHASE_LABEL: Record<SessionState["phase"], string> = {
  lobby: "待機中",
  voting: "投票受付中",
  intermission: "締切・進行待ち",
  reveal: "結果発表中",
};

export function AdminConsole({ teams, initialSession }: Props) {
  const { session, status } = useSessionState(initialSession);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [pending, startTransition] = useTransition();

  // votes は anon から読めないので、進捗はサーバー経由でポーリングする
  const refreshOverview = useCallback(() => {
    // 認証切れなどのエラーは次のレンダリングでゲートに戻るため握りつぶす
    return getAdminOverview()
      .then(setOverview)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = window.setInterval(refreshOverview, 3000);
    // 初回はマウント直後に1回だけ取りに行く
    const first = window.setTimeout(refreshOverview, 0);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(first);
    };
  }, [refreshOverview]);

  const phase = session?.phase ?? "lobby";
  const activeTeam = teams.find((t) => t.id === session?.active_team_id) ?? null;
  const closed = session?.closed_team_ids ?? [];
  const allClosed = teams.every((t) => closed.includes(t.id));

  function run(action: () => Promise<unknown>) {
    startTransition(async () => {
      await action();
      await refreshOverview();
    });
  }

  return (
    <div className="aurora-bg min-h-dvh px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        {/* --- ヘッダー --- */}
        <header className="flex items-center justify-between gap-3">
          <div>
            <p className="font-[family-name:var(--font-display)] text-[10px] tracking-[0.4em] text-white/40">
              ADMIN CONSOLE
            </p>
            <h1 className="mt-1 text-lg font-black">進行コントロール</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-[10px] tracking-widest text-white/40">
              <motion.span
                className="size-1.5 rounded-full"
                style={{ background: status === "live" ? "#34d399" : "#fbbf24" }}
                animate={{ opacity: status === "live" ? [1, 0.35, 1] : 1 }}
                transition={{ duration: 2, repeat: Infinity }}
              />
              {status === "live" ? "LIVE" : "RECONNECTING"}
            </span>
            <button
              type="button"
              onClick={() => run(logoutAdmin)}
              className="text-xs text-white/40 underline-offset-4 transition hover:text-white/75 hover:underline"
            >
              ログアウト
            </button>
          </div>
        </header>

        {/* --- 現在の状態 --- */}
        <section
          className="glass relative overflow-hidden rounded-2xl p-5"
          style={{
            borderColor: activeTeam ? `${activeTeam.color}66` : undefined,
          }}
        >
          <div
            className="absolute inset-x-0 top-0 h-1 transition-colors"
            style={{ background: activeTeam?.color ?? "rgba(255,255,255,0.12)" }}
          />
          <p className="text-[10px] tracking-[0.3em] text-white/40">CURRENT PHASE</p>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-2xl font-black">{PHASE_LABEL[phase]}</span>
            {activeTeam && (
              <span className="text-base font-bold" style={{ color: activeTeam.color }}>
                {activeTeam.name}
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {phase === "voting" && (
              <ActionButton
                onClick={() => run(closeVoting)}
                disabled={pending}
                tone="danger"
              >
                投票を締め切る
              </ActionButton>
            )}
            {phase === "reveal" && (
              <ActionButton onClick={() => run(backToIntermission)} disabled={pending}>
                発表を止めて待機に戻す
              </ActionButton>
            )}
            <Link
              href="/results?stage=1"
              target="_blank"
              className="rounded-lg border border-white/12 px-4 py-2 text-xs font-bold text-white/70 transition hover:border-white/30 hover:text-white"
            >
              投影用画面を開く ↗
            </Link>
          </div>

          {/* 順位は全チーム締切後にしか確定しない（未投票チームが下位に入るため） */}
          {!allClosed && (
            <p className="mt-4 rounded-lg border border-neon-amber/30 bg-neon-amber/8 px-3.5 py-2.5 text-[11px] leading-relaxed text-neon-amber">
              全チームの投票を締め切るまで順位は確定しません。この状態で発表すると
              順位を伏せた演出になります（点数とコメントは表示されます）。
            </p>
          )}
        </section>

        {/* --- 投票受付コントロール --- */}
        <section className="glass flex flex-col gap-3 rounded-2xl p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-bold">投票受付</h2>
            <span className="text-[10px] tracking-widest text-white/35">
              参加者 {overview?.totalVoters ?? "-"} 名
            </span>
          </div>
          <p className="text-xs text-white/45">
            押すと全参加者の画面が即座にそのチームの投票フォームに切り替わります。
          </p>

          <ul className="flex flex-col gap-2">
            {teams.map((team) => {
              const stat = overview?.perTeam.find((p) => p.teamId === team.id);
              const isActive = session?.active_team_id === team.id;
              const isClosed = closed.includes(team.id);
              const ratio =
                stat && stat.eligibleCount > 0
                  ? stat.votedCount / stat.eligibleCount
                  : 0;

              return (
                <li
                  key={team.id}
                  className="flex flex-col gap-2 rounded-xl border px-3.5 py-3 transition"
                  style={{
                    borderColor: isActive ? team.color : "rgba(255,255,255,0.08)",
                    background: isActive
                      ? `color-mix(in oklab, ${team.color} 12%, rgba(0,0,0,0.3))`
                      : "rgba(0,0,0,0.3)",
                  }}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{
                        background: team.color,
                        boxShadow: isActive ? `0 0 12px ${team.color}` : "none",
                      }}
                    />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {team.name}
                    </span>
                    <span className="tabular shrink-0 text-xs text-white/50">
                      {stat ? `${stat.votedCount} / ${stat.eligibleCount}` : "-"}
                    </span>
                    <ActionButton
                      onClick={() => run(() => openVoting(team.id))}
                      disabled={pending || isActive}
                      tone={isActive ? "ghost" : isClosed ? "ghost" : "primary"}
                      accent={team.color}
                    >
                      {isActive ? "受付中" : isClosed ? "再開" : "受付開始"}
                    </ActionButton>
                  </div>

                  <div className="h-1 overflow-hidden rounded-full bg-white/8">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: team.color }}
                      animate={{ width: `${Math.min(ratio, 1) * 100}%` }}
                      transition={{ type: "spring", stiffness: 160, damping: 24 }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* --- 発表順 --- */}
        <PresentationOrderList
          teams={teams}
          session={session}
          ranks={overview?.ranks ?? null}
        />

        {/* --- リハーサル用 --- */}
        <details className="glass rounded-2xl p-5">
          <summary className="cursor-pointer text-sm font-bold text-white/60">
            リハーサル・リセット
          </summary>
          <div className="mt-4 flex flex-col gap-3">
            <p className="text-xs leading-relaxed text-white/45">
              「進行をリセット」は投票データを残したまま発表済みフラグだけ戻します。
              「全投票を削除」は取り消せません。本番前のリハーサル後にのみ使ってください。
            </p>
            <div className="flex flex-wrap gap-2">
              <ActionButton onClick={() => run(resetProgress)} disabled={pending}>
                進行をリセット
              </ActionButton>
              <ActionButton
                tone="danger"
                disabled={pending}
                onClick={() => {
                  if (window.confirm("全ての投票データを削除します。取り消せません。よろしいですか？")) {
                    run(clearAllVotes);
                  }
                }}
              >
                全投票を削除
              </ActionButton>
            </div>
          </div>
        </details>

        <p className="pb-4 text-center text-xs text-white/35">
          管理者も投票に参加できます —{" "}
          <Link href="/vote" className="underline underline-offset-4 hover:text-white/70">
            投票画面へ
          </Link>
        </p>
      </div>
    </div>
  );
}

function ActionButton({
  children,
  onClick,
  disabled,
  tone = "ghost",
  accent,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "primary" | "danger" | "ghost";
  accent?: string;
}) {
  const styles =
    tone === "primary"
      ? {
          background: accent ?? "#22d3ee",
          color: "#04040c",
          borderColor: "transparent",
        }
      : tone === "danger"
        ? {
            background: "rgba(244,63,94,0.14)",
            color: "#fda4af",
            borderColor: "rgba(244,63,94,0.35)",
          }
        : {
            background: "rgba(255,255,255,0.05)",
            color: "rgba(255,255,255,0.75)",
            borderColor: "rgba(255,255,255,0.12)",
          };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={styles}
      className="shrink-0 rounded-lg border px-4 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}
