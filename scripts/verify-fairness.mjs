import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  fs.readFileSync("./.env.local", "utf8").split("\n")
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1)]; }),
);
const svc = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

let failures = 0;
const ok = (label, pass, detail = "") => {
  console.log(`${pass ? "  OK  " : " FAIL "} ${label}${detail ? " — " + detail : ""}`);
  if (!pass) failures++;
};

const SEVEN_TEAM = 1; // れあかつ
const MEMBERS = { 1: 7, 2: 6, 3: 6, 4: 6, 5: 6 };

console.log("シナリオ: 全チームが全員から完全に同じ評価（全項目4点）を得た場合");
console.log("→ 実力は完全に互角。順位付けの公平性だけを切り出して検証する。\n");

await svc.from("votes").delete().not("id", "is", null);
await svc.from("voters").delete().not("id", "is", null);
// member_count は本番値（れあかつ=7）をそのまま使う

const voterRows = [];
for (const [teamId, count] of Object.entries(MEMBERS)) {
  for (let i = 1; i <= count; i++) voterRows.push({ name: `T${teamId}-${i}`, team_id: Number(teamId) });
}
const { data: voters } = await svc.from("voters").insert(voterRows).select();

const votes = [];
for (const voter of voters) {
  for (const teamId of [1, 2, 3, 4, 5]) {
    if (teamId === voter.team_id) continue;
    votes.push({
      voter_id: voter.id, team_id: teamId,
      planning: 4, implementation: 4, uiux: 4, ai: 4, osekkai: 4,
      comment: "互角の評価",
    });
  }
}
await svc.from("votes").insert(votes);

const { data: results } = await svc.rpc("team_results");
const seven = results.find((r) => r.team_id === SEVEN_TEAM);

console.log("     チーム              人数  投票者  合計   平均    実際の順位");
for (const r of [...results].sort((a, b) => a.team_id - b.team_id)) {
  const mark = r.team_id === SEVEN_TEAM ? " ←7人" : "";
  console.log(
    `     ${r.team_name.padEnd(18, "　").slice(0, 18)} ${String(r.member_count).padStart(3)} ${String(r.voter_count).padStart(6)} ${String(r.total_score).padStart(6)} ${String(r.avg_score).padStart(7)} ${String(r.rank).padStart(8)}${mark}`,
  );
}

// 合計点だけで順位をつけたらどうなっていたか
const byTotal = [...results].sort((a, b) => b.total_score - a.total_score);
const sevenRankByTotal = byTotal.findIndex((r) => r.team_id === SEVEN_TEAM) + 1;

console.log(`\n  ▼ もし単純合計で順位をつけていたら`);
console.log(`     7人チームの合計 = ${seven.total_score}点（24名 × 20点）`);
console.log(`     6人チームの合計 = ${byTotal[0].total_score}点（25名 × 20点）`);
console.log(`     → 実力は互角なのに 7人チームは ${sevenRankByTotal}位／5チーム に沈む\n`);

ok(
  "合計点では7人チームが最下位に沈む（=補正が必要な理由の実証）",
  sevenRankByTotal === 5 && seven.total_score < byTotal[0].total_score,
  `合計順では${sevenRankByTotal}位（${seven.total_score}点 < ${byTotal[0].total_score}点）`,
);

ok(
  "平均点では全5チームが同点1位になる（=公平化が効いている）",
  results.every((r) => r.rank === 1) && results.every((r) => Math.abs(r.avg_score - 20) < 0.001),
  `全チーム avg=${seven.avg_score} / rank=${[...new Set(results.map((r) => r.rank))].join(",")}`,
);

ok(
  "7人チームの平均が6人チームと完全に一致する",
  results.every((r) => Math.abs(r.avg_score - seven.avg_score) < 0.001),
);

// 後片付け
await svc.from("votes").delete().not("id", "is", null);
await svc.from("voters").delete().not("id", "is", null);
// member_count は変更していないので戻す必要はない

console.log(`\n${failures === 0 ? "✅ 公平性の検証パス" : `❌ ${failures} 件の失敗`}`);
process.exit(failures === 0 ? 0 : 1);
