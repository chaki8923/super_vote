"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";

import {
  backToIntermission,
  clearAllVotes,
  clearTeamVotes,
  closeVoting,
  finalizeVoting,
  getAdminOverview,
  logoutAdmin,
  openVoting,
  resetProgress,
  type AdminOverview,
  type VoterProgress,
} from "@/app/admin/actions";
import { useSessionState } from "@/hooks/useSessionState";
import type { SessionState, Team } from "@/lib/types";
import { FinishPhotoUploader } from "./FinishPhotoUploader";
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

  /** そのチームにまだ投票していない人（自チーム所属者は対象外） */
  function pendingVotersFor(teamId: number): VoterProgress[] {
    return (overview?.voters ?? []).filter(
      (v) => v.teamId !== teamId && !v.votedTeamIds.includes(teamId),
    );
  }

  const activePending = activeTeam ? pendingVotersFor(activeTeam.id) : [];

  function run(action: () => Promise<unknown>) {
    startTransition(async () => {
      await action();
      await refreshOverview();
    });
  }

  /**
   * 締切は取り返しがつきにくい（再開はできるが進行が乱れる）ので、
   * 未投票者が残っているときだけ確認する。全員済んでいれば黙って実行する。
   */
  function handleCloseVoting() {
    if (activePending.length > 0) {
      const names = activePending.map((v) => v.name).join("、");
      const okToClose = window.confirm(
        `まだ ${activePending.length} 名が投票していません。\n\n${names}\n\n締め切りますか？`,
      );
      if (!okToClose) return;
    }
    run(closeVoting);
  }

  /**
   * 受付中のチームから別のチームへ切り替えると、前のチームは自動で締切になる。
   * 取りこぼしに気づけるよう、未投票者が残っていれば締切と同じ確認を出す。
   */
  function handleOpenVoting(target: Team) {
    if (activeTeam && activeTeam.id !== target.id && activePending.length > 0) {
      const names = activePending.map((v) => v.name).join("、");
      const okToSwitch = window.confirm(
        `${activeTeam.name} はまだ ${activePending.length} 名が投票していません。\n\n${names}\n\n` +
          `締め切って「${target.name}」の受付を開始しますか？`,
      );
      if (!okToSwitch) return;
    }
    run(() => openVoting(target.id));
  }

  /** 順位を確定させる。押し間違いが痛いので必ず確認する。 */
  function handleFinalize() {
    const noVotes = teams.filter(
      (t) => (overview?.perTeam.find((p) => p.teamId === t.id)?.votedCount ?? 0) === 0,
    );

    const warning =
      noVotes.length > 0
        ? `\n\n⚠ 次のチームには投票が1件もありません:\n${noVotes.map((t) => t.name).join("、")}\n` +
          `このまま確定すると順位がおかしくなります。`
        : "";

    const okToFinalize = window.confirm(
      `全チームの投票を締め切って順位を確定します。${warning}\n\nよろしいですか？`,
    );
    if (!okToFinalize) return;

    run(finalizeVoting);
  }

  const pendingCloseTeams = teams.filter((t) => !closed.includes(t.id));

  /** 1チーム分の投票だけ消してやり直す。件数を見せてから確認する。 */
  function handleClearTeamVotes(team: Team) {
    const count = overview?.perTeam.find((p) => p.teamId === team.id)?.votedCount ?? 0;
    if (count === 0) return;

    const okToClear = window.confirm(
      `「${team.name}」への投票 ${count} 件を削除します。取り消せません。\n\n` +
        `このチームは未締切に戻るので、受付を開き直して投票をやり直せます。\n\n` +
        `よろしいですか？`,
    );
    if (!okToClear) return;

    run(() => clearTeamVotes(team.id));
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
              <ActionButton onClick={handleCloseVoting} disabled={pending} tone="danger">
                投票を締め切る
                {activePending.length > 0 && `（未投票 ${activePending.length}名）`}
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
            <Link
              href="/finish"
              target="_blank"
              className="rounded-lg border border-neon-cyan/25 bg-neon-cyan/8 px-4 py-2 text-xs font-bold text-neon-cyan/90 transition hover:border-neon-cyan/55 hover:bg-neon-cyan/14 hover:text-neon-cyan"
            >
              フィナーレ画面を開く ↗
            </Link>
          </div>

          {/* 順位は全チーム締切後にしか確定しない（未投票チームが下位に入るため） */}
          {!allClosed && (
            <div className="mt-4 flex flex-col gap-2.5 rounded-lg border border-neon-amber/30 bg-neon-amber/8 px-3.5 py-3">
              <p className="text-[11px] leading-relaxed text-neon-amber">
                順位が確定していません。この状態で発表すると順位を伏せた演出になります
                （点数とコメントは表示されます）。
              </p>
              <p className="text-[11px] leading-relaxed text-neon-amber/70">
                未締切: {pendingCloseTeams.map((t) => t.name).join(" / ")}
              </p>
              <button
                type="button"
                onClick={handleFinalize}
                disabled={pending}
                className="self-start rounded-lg border border-neon-amber/50 bg-neon-amber/15 px-3.5 py-2 text-xs font-bold text-neon-amber transition hover:bg-neon-amber/25 disabled:opacity-40"
              >
                順位を確定する
              </button>
            </div>
          )}
        </section>

        <FinishPhotoUploader />

        {/* --- 投票受付コントロール --- */}
        <section className="glass flex flex-col gap-3 rounded-2xl p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-bold">投票受付</h2>
            <span className="text-[10px] tracking-widest text-white/35">
              参加者 {overview?.totalVoters ?? "-"} 名
              {overview && overview.noTeamCount > 0 && (
                <span className="ml-1.5 text-white/25">
                  （うち所属なし {overview.noTeamCount} 名）
                </span>
              )}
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
                      onClick={() => handleOpenVoting(team)}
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

                  {/* 受付中のチームだけ、誰がまだ投票していないかを名前で出す */}
                  {isActive && overview && (
                    <PendingVoters voters={pendingVotersFor(team.id)} />
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* --- 参加者ごとの投票状況（最終確認用） --- */}
        {overview && overview.voters.length > 0 && (
          <VoterMatrix teams={teams} overview={overview} />
        )}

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
              削除系は取り消せません。本番前のリハーサル後や、やり直しのときに使ってください。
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

            {/* --- チーム単位のやり直し --- */}
            <div className="mt-2 border-t border-white/8 pt-3">
              <p className="text-xs font-bold text-white/60">チーム単位で投票をやり直す</p>
              <p className="mt-1 text-xs leading-relaxed text-white/45">
                そのチームへの投票だけを削除し、未締切に戻します。受付を開き直せば
                最初から投票してもらえます。他のチームの投票は残ります。
              </p>
              <ul className="mt-2.5 flex flex-col gap-1.5">
                {teams.map((team) => {
                  const count =
                    overview?.perTeam.find((p) => p.teamId === team.id)?.votedCount ?? 0;
                  return (
                    <li key={team.id} className="flex items-center gap-2.5">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ background: team.color }}
                      />
                      <span className="min-w-0 flex-1 truncate text-xs">{team.name}</span>
                      <span className="tabular shrink-0 text-xs text-white/40">
                        {count} 票
                      </span>
                      <ActionButton
                        tone="danger"
                        disabled={pending || count === 0}
                        onClick={() => handleClearTeamVotes(team)}
                      >
                        削除
                      </ActionButton>
                    </li>
                  );
                })}
              </ul>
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

/**
 * 受付中チームの未投票者。誰を待てばいいかを名前で示し、
 * 全員済んだら締め切ってよい合図に切り替える。
 */
function PendingVoters({ voters }: { voters: VoterProgress[] }) {
  if (voters.length === 0) {
    return (
      <p className="flex items-center gap-1.5 rounded-lg bg-emerald-400/10 px-2.5 py-2 text-xs font-bold text-emerald-300">
        <span aria-hidden>✓</span> 全員投票完了
      </p>
    );
  }

  return (
    <div className="rounded-lg bg-amber-400/10 px-2.5 py-2">
      <p className="text-xs font-bold text-amber-300">
        <span aria-hidden>⚠</span> 未投票 {voters.length} 名
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-amber-200/75">
        {voters.map((v) => v.name).join("　")}
      </p>
    </div>
  );
}

/**
 * 参加者ごとの投票状況の一覧。結果発表へ進む前の最終確認用なので
 * 普段は畳んでおき、未完了の人を上に寄せて探しやすくする。
 */
function VoterMatrix({
  teams,
  overview,
}: {
  teams: Team[];
  overview: AdminOverview;
}) {
  // その人が投票すべきチーム数（所属なしは全チームが対象）
  const requiredFor = (voter: VoterProgress) =>
    voter.teamId === null ? teams.length : teams.length - 1;

  const rows = [...overview.voters]
    .map((voter) => {
      const required = requiredFor(voter);
      const done = voter.votedTeamIds.length;
      return { voter, required, done, complete: done >= required };
    })
    // 未完了の人を先頭に、その中でも進みの遅い人を上に
    .sort((a, b) => {
      if (a.complete !== b.complete) return a.complete ? 1 : -1;
      return a.done - b.done;
    });

  const completeCount = rows.filter((r) => r.complete).length;

  return (
    <details className="glass rounded-2xl p-5">
      <summary className="cursor-pointer text-sm font-bold text-white/70">
        参加者ごとの投票状況（{completeCount} / {rows.length} 名完了）
      </summary>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[26rem] border-collapse text-left">
          <thead>
            <tr className="text-[10px] tracking-widest text-white/35">
              <th className="pb-2 pr-3 font-normal">参加者</th>
              {teams.map((team) => (
                <th key={team.id} className="pb-2 text-center font-normal">
                  <span
                    className="mx-auto block size-2.5 rounded-full"
                    style={{ background: team.color }}
                    title={team.name}
                  />
                </th>
              ))}
              <th className="pb-2 pl-3 text-right font-normal">進捗</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ voter, required, done, complete }) => (
              <tr key={voter.id} className="border-t border-white/6">
                <td className="max-w-[10rem] truncate py-1.5 pr-3 text-xs">
                  {voter.name}
                  {voter.teamId === null && (
                    <span className="ml-1.5 text-[10px] text-white/30">所属なし</span>
                  )}
                </td>

                {teams.map((team) => {
                  const own = voter.teamId === team.id;
                  const voted = voter.votedTeamIds.includes(team.id);
                  return (
                    <td key={team.id} className="py-1.5 text-center">
                      {own ? (
                        // 自チームは投票対象外
                        <span className="text-white/20" title="自チーム（投票不可）">
                          —
                        </span>
                      ) : voted ? (
                        <span style={{ color: team.color }} title="投票済み">
                          ✓
                        </span>
                      ) : (
                        <span className="text-white/25" title="未投票">
                          ・
                        </span>
                      )}
                    </td>
                  );
                })}

                <td className="tabular py-1.5 pl-3 text-right text-[11px]">
                  {complete ? (
                    <span className="text-emerald-300">完了</span>
                  ) : (
                    <span className="text-amber-300">
                      {done}/{required}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-[10px] text-white/30">
        — 自チーム（投票不可） ／ ✓ 投票済み ／ ・ 未投票
        {overview.noTeamCount > 0 && "　所属なしの方は5チームすべてが対象です"}
      </p>
    </details>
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
