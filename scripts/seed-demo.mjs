/**
 * 発表画面を目視確認するためのデモデータ投入スクリプト。
 *
 *   node --experimental-websocket scripts/seed-demo.mjs seed [teamSlug]
 *   node --experimental-websocket scripts/seed-demo.mjs partial   # 一部未締切の状態
 *   node --experimental-websocket scripts/seed-demo.mjs clean     # 片付け
 *
 * seed は31名分の投票（長短さまざまなコメント付き）を入れ、全チームを締切済みに
 * してから指定チームを発表中にする。本番前のリハーサルにも使える。
 */
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  fs
    .readFileSync("./.env.local", "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1)];
    }),
);
const svc = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const MEMBERS = { 1: 7, 2: 6, 3: 6, 4: 6, 5: 6 };

// 折り返しの確認用に、極端に短いものから長いものまで混ぜる
const COMMENTS = [
  "最高！",
  "やばい",
  "発想が天才すぎる",
  "UIがめちゃくちゃ綺麗でした",
  "デモの完成度が高くて驚きました",
  "おせっかい度が振り切れてて笑った",
  "AIの使い方が一番うまいと思いました",
  "短期間でここまで作れるのがすごい、実装力の高さを感じました",
  "課題設定が鋭くて、確かにそれ困ってたなと膝を打ちました。プレゼンも聞きやすかったです",
  "細かいところまで作り込まれていて、実際に使ってみたいと思わせる説得力がありました。特にあの機能が刺さりました",
];

const mode = process.argv[2] ?? "seed";
const targetSlug = process.argv[3];

async function reset() {
  await svc.from("votes").delete().not("id", "is", null);
  await svc.from("voters").delete().not("id", "is", null);
  await svc
    .from("session_state")
    .update({
      phase: "lobby",
      active_team_id: null,
      revealed_team_id: null,
      presentation_order: [],
      revealed_team_ids: [],
      closed_team_ids: [],
    })
    .eq("id", 1);
}

if (mode === "clean") {
  await reset();
  console.log("片付け完了: votes/voters を削除し、進行状態を lobby に戻しました");
  process.exit(0);
}

await reset();

const { data: teams } = await svc.from("teams").select("*").order("display_order");

// --- 参加者 ---
const voterRows = [];
for (const [teamId, count] of Object.entries(MEMBERS)) {
  for (let i = 1; i <= count; i++) {
    voterRows.push({ name: `T${teamId}-メンバー${i}`, team_id: Number(teamId) });
  }
}
// チームに属さない投票者（観覧・運営）。全チームに投票できる
for (const name of ["観覧 一郎", "運営 二郎", "メンター 三郎"]) {
  voterRows.push({ name, team_id: null });
}

const { data: voters } = await svc.from("voters").insert(voterRows).select();

// --- 投票（チームごとに平均が散らばるようにする） ---
const BIAS = { 1: 0.9, 2: 0.2, 3: 0.55, 4: -0.4, 5: -0.9 };
const votes = [];
for (const voter of voters) {
  for (const team of teams) {
    if (team.id === voter.team_id) continue;
    const pick = () => {
      const v = Math.round(3.5 + BIAS[team.id] + (Math.random() - 0.5) * 1.6);
      return Math.min(5, Math.max(1, v));
    };
    votes.push({
      voter_id: voter.id,
      team_id: team.id,
      planning: pick(),
      implementation: pick(),
      uiux: pick(),
      ai: pick(),
      osekkai: pick(),
      comment: COMMENTS[Math.floor(Math.random() * COMMENTS.length)],
    });
  }
}
await svc.from("votes").insert(votes);

const { data: results } = await svc.rpc("team_results");
console.log("     チーム              投票者  平均    順位");
for (const r of results) {
  console.log(
    `     ${r.team_name.padEnd(18, "　").slice(0, 18)} ${String(r.voter_count).padStart(4)} ${String(r.avg_score).padStart(8)} ${String(r.rank).padStart(5)}`,
  );
}

const allIds = teams.map((t) => t.id);
// 順位の悪い順（5位 → 1位）に発表する構成
const order = [...results].sort((a, b) => b.rank - a.rank).map((r) => r.team_id);

if (mode === "partial") {
  // 一部だけ締切 → rankReady = false になり、順位が伏せられるはず
  const partial = allIds.slice(0, 3);
  const target = teams.find((t) => t.id === partial[0]);
  await svc
    .from("session_state")
    .update({
      phase: "reveal",
      closed_team_ids: partial,
      revealed_team_ids: [target.id],
      revealed_team_id: target.id,
      presentation_order: order,
    })
    .eq("id", 1);
  console.log(`\npartial: ${partial.length}/${allIds.length} チームのみ締切 → 順位は伏せられる`);
  console.log(`発表中: ${target.name}`);
} else {
  const target = targetSlug
    ? teams.find((t) => t.slug === targetSlug)
    : teams.find((t) => t.id === results.find((r) => r.rank === 1).team_id);
  await svc
    .from("session_state")
    .update({
      phase: "reveal",
      closed_team_ids: allIds,
      revealed_team_ids: allIds,
      revealed_team_id: target.id,
      presentation_order: order,
    })
    .eq("id", 1);
  const rank = results.find((r) => r.team_id === target.id).rank;
  console.log(`\n全チーム締切済み → 順位が確定`);
  console.log(`発表中: ${target.name}（第${rank}位）`);
}

console.log("\n→ npm run dev して http://localhost:3000/results?stage=1 を開く");
console.log("→ 片付けは node --experimental-websocket scripts/seed-demo.mjs clean");
