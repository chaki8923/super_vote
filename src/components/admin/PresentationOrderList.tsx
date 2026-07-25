"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useState, useTransition } from "react";

import { revealTeam, setPresentationOrder } from "@/app/admin/actions";
import type { SessionState, Team } from "@/lib/types";

export type RankHint = { teamId: number; rank: number; avgScore: number };

type Props = {
  teams: Team[];
  session: SessionState | null;
  /** 全チーム締切後だけ渡される。発表順を組むために管理者にのみ見せる */
  ranks: RankHint[] | null;
};

/**
 * 発表順をドラッグ＆ドロップで並び替え、1チームずつ発表する。
 * 並び順は session_state.presentation_order に保存され、全端末で共有される。
 *
 * 総合ランキング画面を持たないため、盛り上がりは発表順で作る。全チームの
 * 投票が締め切られると各行に順位が出て、「5位→1位の順に並べる」で
 * 下位から発表する構成にワンクリックで組み替えられる。
 */
export function PresentationOrderList({ teams, session, ranks }: Props) {
  const [order, setOrder] = useState<number[]>(() => initialOrder(teams, session));
  const [pending, startTransition] = useTransition();

  // 他の端末から順序が変更されたら追随する。
  // React の「props 変化に応じて state を調整する」パターン（レンダー中の setState）。
  // 自分が保存中（pending）の間は、往復で順序が巻き戻らないよう追随を止める。
  const remoteOrder = (session?.presentation_order ?? []).join(",");
  const [syncedOrder, setSyncedOrder] = useState(remoteOrder);

  if (!pending && remoteOrder.length > 0 && remoteOrder !== syncedOrder) {
    setSyncedOrder(remoteOrder);
    setOrder(initialOrder(teams, session));
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = order.indexOf(Number(active.id));
    const newIndex = order.indexOf(Number(over.id));
    const next = arrayMove(order, oldIndex, newIndex);

    setOrder(next);
    startTransition(async () => {
      await setPresentationOrder(next);
    });
  }

  /** 下位から発表する構成（5位 → 1位）に並べ替える */
  function sortWorstFirst() {
    if (!ranks) return;
    const rankOf = new Map(ranks.map((r) => [r.teamId, r.rank]));
    const next = [...order].sort((a, b) => {
      const ra = rankOf.get(a) ?? 99;
      const rb = rankOf.get(b) ?? 99;
      // 順位の数字が大きい（＝下位）ほど先に発表する
      return rb - ra;
    });

    setOrder(next);
    startTransition(async () => {
      await setPresentationOrder(next);
    });
  }

  const revealed = session?.revealed_team_ids ?? [];
  const currentlyRevealing = session?.revealed_team_id ?? null;
  const rankOf = new Map((ranks ?? []).map((r) => [r.teamId, r]));

  return (
    <section className="glass flex flex-col gap-3 rounded-2xl p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-bold">発表順</h2>
        <span className="text-[10px] tracking-widest text-white/35">
          {pending ? "SAVING..." : "DRAG TO REORDER"}
        </span>
      </div>
      <p className="text-xs text-white/45">
        ドラッグで並び替え、「発表」を押すと全参加者の画面がそのチームの結果に切り替わります。
        順位は各チームの発表演出の中で出ます。
      </p>

      {ranks ? (
        <button
          type="button"
          onClick={sortWorstFirst}
          disabled={pending}
          className="self-start rounded-lg border border-neon-amber/40 bg-neon-amber/10 px-3.5 py-2 text-xs font-bold text-neon-amber transition hover:bg-neon-amber/20 disabled:opacity-40"
        >
          ↓ 5位 → 1位 の順に並べる
        </button>
      ) : (
        <p className="rounded-lg bg-white/4 px-3.5 py-2 text-[11px] text-white/40">
          全チームの投票を締め切ると、ここに順位が表示され「5位→1位の順に並べる」が使えます。
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToParentElement]}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <ul className="relative flex flex-col gap-2">
            {order.map((teamId, index) => {
              const team = teams.find((t) => t.id === teamId);
              if (!team) return null;
              return (
                <SortableTeamRow
                  key={team.id}
                  team={team}
                  index={index}
                  done={revealed.includes(team.id)}
                  current={currentlyRevealing === team.id}
                  rank={rankOf.get(team.id) ?? null}
                />
              );
            })}
          </ul>
        </SortableContext>
      </DndContext>
    </section>
  );
}

function initialOrder(teams: Team[], session: SessionState | null): number[] {
  const saved = session?.presentation_order ?? [];
  const known = teams.map((t) => t.id);
  // 保存済みの順序を優先しつつ、未登場のチームを末尾に足す（チーム追加時の保険）
  const merged = [...saved.filter((id) => known.includes(id))];
  for (const id of known) if (!merged.includes(id)) merged.push(id);
  return merged;
}

function SortableTeamRow({
  team,
  index,
  done,
  current,
  rank,
}: {
  team: Team;
  index: number;
  done: boolean;
  current: boolean;
  rank: RankHint | null;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: team.id });
  const [pending, startTransition] = useTransition();

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 20 : undefined,
        borderColor: current ? team.color : "rgba(255,255,255,0.08)",
        background: current
          ? `color-mix(in oklab, ${team.color} 14%, rgba(0,0,0,0.3))`
          : "rgba(0,0,0,0.3)",
        boxShadow: isDragging ? "0 12px 34px -8px rgba(0,0,0,0.7)" : undefined,
      }}
      className="flex items-center gap-3 rounded-xl border px-3 py-2.5"
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`${team.name} を並び替え`}
        className="shrink-0 cursor-grab touch-none px-1 text-white/25 transition hover:text-white/60 active:cursor-grabbing"
      >
        <svg width="14" height="18" viewBox="0 0 14 18" fill="currentColor" aria-hidden>
          <circle cx="4" cy="4" r="1.6" />
          <circle cx="10" cy="4" r="1.6" />
          <circle cx="4" cy="9" r="1.6" />
          <circle cx="10" cy="9" r="1.6" />
          <circle cx="4" cy="14" r="1.6" />
          <circle cx="10" cy="14" r="1.6" />
        </svg>
      </button>

      <span className="tabular w-5 shrink-0 font-[family-name:var(--font-display)] text-sm text-white/35">
        {index + 1}
      </span>

      <span
        className="size-2.5 shrink-0 rounded-full"
        style={{ background: team.color, boxShadow: current ? `0 0 12px ${team.color}` : "none" }}
      />

      <span className="min-w-0 flex-1 truncate text-sm font-medium">{team.name}</span>

      {/* 順位チップ（全チーム締切後のみ・管理者だけが見る） */}
      {rank && (
        <span
          className="tabular shrink-0 rounded-md px-2 py-1 text-[10px] font-bold"
          style={{
            background:
              rank.rank === 1 ? "rgba(251,191,36,0.16)" : "rgba(255,255,255,0.06)",
            color: rank.rank === 1 ? "#fbbf24" : "rgba(255,255,255,0.55)",
            border: `1px solid ${rank.rank === 1 ? "rgba(251,191,36,0.4)" : "rgba(255,255,255,0.1)"}`,
          }}
          title={`平均 ${rank.avgScore.toFixed(2)} 点`}
        >
          {rank.rank}位 · {rank.avgScore.toFixed(2)}
        </span>
      )}

      {done && !current && (
        <span className="shrink-0 text-[10px] tracking-widest text-white/30">DONE</span>
      )}

      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            await revealTeam(team.id);
          })
        }
        className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-40"
        style={{
          background: current ? team.color : `color-mix(in oklab, ${team.color} 22%, transparent)`,
          color: current ? "#04040c" : team.color,
        }}
      >
        {pending ? "..." : current ? "発表中" : "発表"}
      </button>
    </li>
  );
}
