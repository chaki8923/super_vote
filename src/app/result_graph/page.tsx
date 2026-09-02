import type { Metadata } from "next";

import { ReportNav } from "@/components/nav/ReportNav";
import { CriteriaRadar } from "@/components/results/CriteriaRadar";
import { ScoreCounter } from "@/components/results/ScoreCounter";
import { CRITERIA, MAX_TOTAL_SCORE } from "@/lib/criteria";
import { isRankReady } from "@/lib/rank";
import { fetchAllResults } from "@/lib/results";
import { fetchSessionState, fetchTeams } from "@/lib/session";
import type { TeamResult } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "チーム別 評価グラフ" };

/** レーダーの直径。ラベルが 11px 固定なので、これ以上小さくすると文字が勝つ。 */
const RADAR_SIZE = 240;

/** 各項目の平均を CRITERIA の順で取り出す。CriteriaRadar の軸順と揃える。 */
const AXIS_VALUES = (r: TeamResult) => [
  r.avg_planning,
  r.avg_implementation,
  r.avg_uiux,
  r.avg_ai,
  r.avg_osekkai,
];

/**
 * 全チームの5項目レーダーを1ページに並べる画面。
 *
 * 発表フロー（/results）からは独立していて、session_state の phase を見ない。
 * よって進行状態に関わらずいつでも開けるが、点数と順位をそのまま出すため
 * 全発表が終わるまで URL を配らないこと。
 *
 * 順位は全チームの投票が締め切られるまで信用できない（未締切チームが平均0で
 * 沈み、他チームの順位が繰り上がる）。isRankReady が false のあいだは
 * 順位バッジを出さず、暫定値であることを明示する。
 */
export default async function ResultGraphPage() {
  const [results, teams, session] = await Promise.all([
    fetchAllResults(),
    fetchTeams(),
    fetchSessionState(),
  ]);

  const rankReady = isRankReady(session, teams);

  // team_results() は avg_score desc, display_order で返る。順位が確定して
  // いるあいだはその並びをそのまま使い、未確定なら発表順（display_order）に戻す。
  const ordered = rankReady
    ? results
    : teams
        .map((t) => results.find((r) => r.team_id === t.id))
        .filter((r): r is TeamResult => r !== undefined);

  const hasAnyVote = ordered.some((r) => r.voter_count > 0);

  return (
    <main className="relative min-h-dvh">
      <div className="aurora-bg absolute inset-0" aria-hidden />

      <div className="relative z-10 mx-auto w-full max-w-6xl px-5 py-12 sm:px-8">
        <header className="flex flex-col gap-2">
          <p className="font-[family-name:var(--font-display)] text-[10px] tracking-[0.45em] text-white/50">
            TEAM SCORES
          </p>
          <h1 className="text-2xl font-black tracking-tight text-white/95 sm:text-3xl">
            チーム別 評価グラフ
          </h1>
          <p className="text-xs text-white/50">
            5項目の平均（各 1〜5 点）。投票者数の差をなくすため平均点で比較しています。
          </p>
        </header>

        <ReportNav current="result_graph" />

        {!rankReady && (
          <p className="glass mt-6 rounded-2xl border-l-2 px-5 py-4 text-xs leading-relaxed text-white/70"
             style={{ borderLeftColor: "#fbbf24" }}>
            全チームの投票を締め切ると順位が確定します。未締切のチームは0点として集計されるため、
            いまの順位・点数は暫定値です。
          </p>
        )}

        {!hasAnyVote ? (
          <p className="glass mt-8 rounded-2xl px-5 py-10 text-center text-sm text-white/55">
            まだ集計できる投票がありません。
          </p>
        ) : (
          <>
            {/* overflow-hidden を付けないこと。レーダーのラベルは SVG の枠外に描かれる */}
            <div className="mt-8 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {ordered.map((r, i) => (
                <TeamCard
                  key={r.team_id}
                  result={r}
                  rankReady={rankReady}
                  delay={i * 0.15}
                />
              ))}
            </div>

            <ScoreTable results={ordered} rankReady={rankReady} />
          </>
        )}
      </div>
    </main>
  );
}

function TeamCard({
  result,
  rankReady,
  delay,
}: {
  result: TeamResult;
  rankReady: boolean;
  delay: number;
}) {
  const color = result.team_color;

  return (
    <section
      className="glass flex flex-col items-center gap-4 rounded-3xl px-5 py-6"
      style={{ borderColor: `${color}33` }}
    >
      <div className="flex w-full items-center gap-2">
        {/* 色だけに頼らないよう、ドットの隣に必ずチーム名を置く */}
        <span
          className="size-2.5 shrink-0 rounded-full"
          style={{ background: color, boxShadow: `0 0 10px ${color}` }}
          aria-hidden
        />
        <h2 className="min-w-0 flex-1 truncate text-sm font-bold text-white/90">
          {result.team_name}
        </h2>
        {rankReady && (
          <span
            className="tabular shrink-0 rounded-full px-2.5 py-1 text-[10px] font-black"
            style={{
              background: `color-mix(in oklab, ${color} 22%, transparent)`,
              border: `1px solid ${color}55`,
              color,
            }}
          >
            {result.rank}位
          </span>
        )}
      </div>

      <CriteriaRadar result={result} color={color} size={RADAR_SIZE} delay={delay} />

      <div className="flex w-full items-baseline justify-center gap-1.5">
        <ScoreCounter
          value={result.avg_score}
          decimals={2}
          duration={1.2}
          delay={delay + 0.45}
          className="tabular font-[family-name:var(--font-display)] text-3xl font-black text-white/95"
        />
        <span className="font-[family-name:var(--font-display)] text-sm text-white/45">
          / {MAX_TOTAL_SCORE}
        </span>
      </div>

      <p className="text-[11px] text-white/50">
        {result.voter_count} 名が評価 ・ 合計 {result.total_score} 点
      </p>
    </section>
  );
}

/**
 * レーダーと同じ数値を表で持つ。色を読めない場合の代替表現であり、
 * 桁を揃えて読みたいときの実用にもなる。
 */
function ScoreTable({
  results,
  rankReady,
}: {
  results: TeamResult[];
  rankReady: boolean;
}) {
  return (
    <details className="glass mt-8 rounded-2xl p-5" open>
      <summary className="cursor-pointer text-xs font-bold text-white/70">
        数値で見る
      </summary>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-left">
          <thead>
            <tr className="text-[10px] tracking-widest text-white/35">
              {rankReady && <th className="pb-2 pr-3 font-medium">順位</th>}
              <th className="pb-2 pr-3 font-medium">チーム</th>
              {CRITERIA.map((c) => (
                <th key={c.key} className="pb-2 pr-3 text-right font-medium">
                  {c.label}
                </th>
              ))}
              <th className="pb-2 text-right font-medium">平均</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.team_id} className="border-t border-white/6">
                {rankReady && (
                  <td className="tabular py-2.5 pr-3 text-xs text-white/55">
                    {r.rank}
                  </td>
                )}
                <td className="py-2.5 pr-3">
                  <span className="flex items-center gap-2">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: r.team_color }}
                      aria-hidden
                    />
                    <span className="text-xs text-white/85">{r.team_name}</span>
                  </span>
                </td>
                {AXIS_VALUES(r).map((v, i) => (
                  <td
                    key={CRITERIA[i].key}
                    className="tabular py-2.5 pr-3 text-right text-xs text-white/70"
                  >
                    {v.toFixed(2)}
                  </td>
                ))}
                <td className="tabular py-2.5 text-right text-xs font-bold text-white/95">
                  {r.avg_score.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
