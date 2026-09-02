"use client";

import { useMemo, useState } from "react";

import type { Team, TeamCommentItem } from "@/lib/types";

type Props = {
  comments: TeamCommentItem[];
  /** display_order 順のチーム一覧。チップと行の並びはこの順に従う。 */
  teams: Team[];
};

/**
 * 全チームのコメントを1枚の表で見せる。
 *
 * チームでの絞り込みはクライアント側で完結させる（全件を最初に受け取っているので
 * 再フェッチしない）。行数が3桁になるため見出しは sticky で残す。
 */
export function AllCommentsTable({ comments, teams }: Props) {
  const [teamId, setTeamId] = useState<number | null>(null);

  const teamById = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams],
  );

  // チームごとの件数。チップに出すので毎回数え直さない。
  const countByTeam = useMemo(() => {
    const counts = new Map<number, number>();
    for (const c of comments) {
      counts.set(c.team_id, (counts.get(c.team_id) ?? 0) + 1);
    }
    return counts;
  }, [comments]);

  // 表示順は teams の display_order 順。その中は取得順（＝投稿順）のまま。
  const ordered = useMemo(() => {
    const rank = new Map(teams.map((t, i) => [t.id, i]));
    return [...comments].sort(
      (a, b) => (rank.get(a.team_id) ?? 99) - (rank.get(b.team_id) ?? 99),
    );
  }, [comments, teams]);

  const rows = teamId === null ? ordered : ordered.filter((c) => c.team_id === teamId);

  return (
    <>
      {/* --- フィルタ --- */}
      <div className="mt-6 flex flex-wrap gap-2">
        <Chip
          label="全て"
          count={comments.length}
          selected={teamId === null}
          onClick={() => setTeamId(null)}
        />
        {teams.map((team) => (
          <Chip
            key={team.id}
            label={team.name}
            color={team.color}
            count={countByTeam.get(team.id) ?? 0}
            selected={teamId === team.id}
            onClick={() => setTeamId(team.id)}
          />
        ))}
      </div>

      <p className="mt-4 text-xs text-white/45">
        <span className="tabular font-bold text-white/75">{rows.length}</span> 件を表示中
      </p>

      {/* --- 表 --- */}
      {rows.length === 0 ? (
        <p className="glass mt-4 rounded-2xl px-5 py-10 text-center text-sm text-white/55">
          {comments.length === 0
            ? "まだコメントが届いていません。"
            : "このチームにはまだコメントがありません。"}
        </p>
      ) : (
        <div className="glass mt-4 overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[36rem] border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-ink-800/95 backdrop-blur">
              <tr className="text-[10px] tracking-widest text-white/35">
                <th className="px-4 py-3 font-medium">チーム</th>
                <th className="w-full px-4 py-3 font-medium">コメント</th>
                <th className="px-4 py-3 font-medium">ユーザー名</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const team = teamById.get(c.team_id);
                return (
                  <tr key={c.id} className="border-t border-white/6 align-top">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="flex items-center gap-2">
                        {/* 色だけに頼らないよう、ドットの隣に必ずチーム名を出す */}
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ background: team?.color ?? "#64748b" }}
                          aria-hidden
                        />
                        <span className="text-xs text-white/75">
                          {team?.name ?? `チーム${c.team_id}`}
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm whitespace-pre-wrap text-white/90">
                      {c.comment}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap text-white/60">
                      {c.name}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Chip({
  label,
  count,
  color,
  selected,
  onClick,
}: {
  label: string;
  count: number;
  color?: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className="glass flex items-center gap-2 rounded-full px-3.5 py-2 text-xs transition-colors"
      style={
        selected
          ? {
              borderColor: `${color ?? "#e8ecff"}88`,
              background: `color-mix(in oklab, ${color ?? "#e8ecff"} 18%, transparent)`,
            }
          : undefined
      }
    >
      {color && (
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ background: color }}
          aria-hidden
        />
      )}
      <span className={selected ? "font-bold text-white" : "text-white/65"}>
        {label}
      </span>
      <span className="tabular text-[10px] text-white/40">{count}</span>
    </button>
  );
}
