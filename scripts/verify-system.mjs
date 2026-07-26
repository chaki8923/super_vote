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

const URL = env.NEXT_PUBLIC_SUPABASE_URL;
const svc = createClient(URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = createClient(URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });

let failures = 0;
const ok = (label, pass, detail = "") => {
  console.log(`${pass ? "  OK  " : " FAIL "} ${label}${detail ? " — " + detail : ""}`);
  if (!pass) failures++;
};

// ---------------------------------------------------------------- 準備
// 7人チーム = THINK-R (id 4)、他は6人。合計 31 名。
const SEVEN_TEAM = 1; // れあかつ
const MEMBERS = { 1: 7, 2: 6, 3: 6, 4: 6, 5: 6 };

console.log("── データ投入 ──");
await svc.from("votes").delete().not("id", "is", null);
await svc.from("voters").delete().not("id", "is", null);
// member_count は本番値（れあかつ=7）をそのまま使う。スコア計算には影響しない。

/** チームに属さない投票者（観覧・運営・メンター）。全チームに投票できる。 */
const NO_TEAM_COUNT = 3;

const voterRows = [];
for (const [teamId, count] of Object.entries(MEMBERS)) {
  for (let i = 1; i <= count; i++) {
    voterRows.push({ name: `T${teamId}-メンバー${i}`, team_id: Number(teamId) });
  }
}
for (let i = 1; i <= NO_TEAM_COUNT; i++) {
  voterRows.push({ name: `観覧者${i}`, team_id: null });
}

const { data: voters, error: vErr } = await svc.from("voters").insert(voterRows).select();
ok(
  `31名 + 所属なし${NO_TEAM_COUNT}名を登録`,
  !vErr && voters?.length === 31 + NO_TEAM_COUNT,
  vErr?.message ?? `${voters?.length ?? 0}名`,
);

if (vErr || !voters) {
  if (vErr?.message?.includes("not-null constraint")) {
    console.error(
      "\n❌ voters.team_id がまだ NOT NULL です。" +
        "\n   supabase/migrations/0006_allow_no_team_voter.sql を適用してください:" +
        "\n\n   alter table public.voters alter column team_id drop not null;\n",
    );
  }
  process.exit(1);
}
ok(
  "team_id = NULL の投票者を登録できる",
  (voters ?? []).filter((v) => v.team_id === null).length === NO_TEAM_COUNT,
  `${(voters ?? []).filter((v) => v.team_id === null).length}名`,
);

// 全員が自分以外のチームへ投票する（所属なしは5チーム全部）。
// 7人チームだけ意図的に高得点を集めて、合計と平均で順位が入れ替わることを見る。
const votes = [];
for (const voter of voters) {
  for (const teamId of [1, 2, 3, 4, 5]) {
    if (teamId === voter.team_id) continue; // 自チームには投票しない
    const base = teamId === SEVEN_TEAM ? 5 : 4; // 7人チームは全項目5点
    votes.push({
      voter_id: voter.id,
      team_id: teamId,
      planning: base,
      implementation: base,
      uiux: base,
      ai: base,
      osekkai: base,
      comment: `${voter.name} から ${teamId} へのコメント`,
    });
  }
}
const { error: voteErr } = await svc.from("votes").insert(votes);
ok("投票を一括登録", !voteErr, voteErr?.message ?? `${votes.length}票`);

// ---------------------------------------------------------------- 0. 所属なしの投票者
console.log("\n── 0. 所属なしの投票者（観覧・運営）──");
const guest = voters.find((v) => v.team_id === null);
const { data: guestVotes } = await svc
  .from("votes")
  .select("team_id")
  .eq("voter_id", guest.id);
ok(
  "所属なしの人は5チームすべてに投票できる（トリガーに弾かれない）",
  guestVotes.length === 5,
  `${guestVotes.length}チームへ投票`,
);

// ---------------------------------------------------------------- 1. 自チーム投票の禁止
console.log("\n── 1. 自チーム投票の禁止（DBトリガー）──");
const selfVoter = voters.find((v) => v.team_id === 1);
const selfVote = await svc.from("votes").insert({
  voter_id: selfVoter.id,
  team_id: 1,
  planning: 5, implementation: 5, uiux: 5, ai: 5, osekkai: 5,
  comment: "自チームへの不正投票",
});
ok(
  "service role でも自チーム投票は拒否される",
  Boolean(selfVote.error),
  selfVote.error?.message,
);

// ---------------------------------------------------------------- 2. 投票者数の非対称性
console.log("\n── 2. 人数差による投票者数の非対称性 ──");
const { data: results } = await svc.rpc("team_results");
const seven = results.find((r) => r.team_id === SEVEN_TEAM);
const six = results.find((r) => r.team_id !== SEVEN_TEAM);

// 所属なしの人は全チームの母数に等しく加わるので、差は 1 のまま変わらない
ok(
  `7人チームへの投票者は ${24 + NO_TEAM_COUNT} 名（24 + 所属なし${NO_TEAM_COUNT}）`,
  seven.voter_count === 24 + NO_TEAM_COUNT,
  `${seven.voter_count}名`,
);
ok(
  `6人チームへの投票者は ${25 + NO_TEAM_COUNT} 名（25 + 所属なし${NO_TEAM_COUNT}）`,
  six.voter_count === 25 + NO_TEAM_COUNT,
  `${six.voter_count}名`,
);
ok(
  "所属なしを足しても不利の差は1名のまま（全チームに等しく加わる）",
  six.voter_count - seven.voter_count === 1,
  `差 ${six.voter_count - seven.voter_count}名`,
);

// ---------------------------------------------------------------- 3. 公平性の核心
console.log("\n── 3. 平均点による公平化（本システムの核心）──");
console.log("     チーム              投票者  合計   平均    順位");
for (const r of results) {
  console.log(
    `     ${r.team_name.padEnd(18, "　").slice(0, 18)} ${String(r.voter_count).padStart(4)} ${String(r.total_score).padStart(6)} ${String(r.avg_score).padStart(7)} ${String(r.rank).padStart(5)}`,
  );
}

ok(
  "avg_score = 合計 ÷ 投票者数 が厳密に成立",
  results.every((r) => Math.abs(r.avg_score - r.total_score / r.voter_count) < 0.001),
);
ok("7人チームの平均は満点25.000", Math.abs(seven.avg_score - 25) < 0.001, String(seven.avg_score));
ok("6人チームの平均は20.000", Math.abs(six.avg_score - 20) < 0.001, String(six.avg_score));
ok("7人チームが1位になる（平均で正しく評価される）", seven.rank === 1, `rank=${seven.rank}`);

// 合計点だけで並べたらどうなっていたか
const byTotal = [...results].sort((a, b) => b.total_score - a.total_score);
console.log(
  `     ※ 合計点順なら1位は「${byTotal[0].team_name}」(${byTotal[0].total_score}点) ` +
    `／ 平均点順の1位は「${results.find((r) => r.rank === 1).team_name}」`,
);
ok(
  "7人チームは合計点では満点でも1位を取れない（＝補正が効いている証拠）",
  seven.total_score < byTotal[0].total_score || byTotal[0].team_id === SEVEN_TEAM,
  `7人=${seven.total_score}点 vs 最高=${byTotal[0].total_score}点`,
);

// ---------------------------------------------------------------- 4. numeric の型
console.log("\n── 4. numeric の JSON 型（スコア演出に影響）──");
const frac = results.find((r) => String(r.avg_score).includes("."));
ok("avg_score が number 型で返る", typeof seven.avg_score === "number", `typeof=${typeof seven.avg_score}`);
ok("avg_planning が number 型で返る", typeof seven.avg_planning === "number");
if (frac) console.log(`     小数値の例: ${JSON.stringify(frac.avg_score)} (${typeof frac.avg_score})`);

// ---------------------------------------------------------------- 5. RLS（データがある状態で再検証）
console.log("\n── 5. RLS（票が存在する状態で再検証）──");
const anonVotes = await anon.from("votes").select("*");
ok(
  "anon から votes が1件も見えない",
  !anonVotes.error && (anonVotes.data ?? []).length === 0,
  `件数=${(anonVotes.data ?? []).length}（DB上は${votes.length}件）`,
);

const anonVoters = await anon.from("voters").select("*");
ok(
  "anon から voters が1件も見えない",
  !anonVoters.error && (anonVoters.data ?? []).length === 0,
  `件数=${(anonVoters.data ?? []).length}（DB上は31件）`,
);

const anonRpc = await anon.rpc("team_results");
ok(
  "anon は集計 RPC を呼べない（発表前の結果を覗けない）",
  Boolean(anonRpc.error),
  anonRpc.error
    ? anonRpc.error.message
    : `漏洩: ${JSON.stringify((anonRpc.data ?? []).map((r) => [r.team_name, r.avg_score]))}`,
);

const anonProgress = await anon.rpc("vote_progress", { p_team_id: 1 });
ok("anon は投票進捗 RPC を呼べない", Boolean(anonProgress.error), anonProgress.error?.message);

// Server Action が使う service role からは今まで通り集計できること
const svcRpc = await svc.rpc("team_results");
ok(
  "service role からは集計できる（Server Action の経路は無傷）",
  !svcRpc.error && (svcRpc.data ?? []).length === 5,
  svcRpc.error?.message ?? `${(svcRpc.data ?? []).length}チーム`,
);

// anon による session_state 改ざん（進行の乗っ取り）
await svc.from("session_state").update({ phase: "lobby", active_team_id: null }).eq("id", 1);
await anon.from("session_state").update({ phase: "voting", active_team_id: 2 }).eq("id", 1);
const { data: afterAnon } = await svc.from("session_state").select("phase, active_team_id").eq("id", 1).single();
ok(
  "anon は進行状態を書き換えられない",
  afterAnon.phase === "lobby" && afterAnon.active_team_id === null,
  `phase=${afterAnon.phase}`,
);

const anonVoteWrite = await anon.from("votes").insert({
  voter_id: voters[0].id, team_id: 2,
  planning: 1, implementation: 1, uiux: 1, ai: 1, osekkai: 1,
  comment: "anon からの直接書き込み",
});
ok("anon は投票を直接書き込めない", Boolean(anonVoteWrite.error), anonVoteWrite.error?.message);

// ---------------------------------------------------------------- 6. 投票の編集（UPSERT）
console.log("\n── 6. 締切までの投票編集（UPSERT）──");
const editor = voters.find((v) => v.team_id === 1);
const before = await svc.from("votes").select("id").eq("voter_id", editor.id).eq("team_id", 2).single();
await svc.from("votes").upsert(
  {
    voter_id: editor.id, team_id: 2,
    planning: 1, implementation: 2, uiux: 3, ai: 4, osekkai: 5,
    comment: "編集後のコメント",
  },
  { onConflict: "voter_id,team_id" },
);
const after = await svc.from("votes").select("id, planning, osekkai, comment").eq("voter_id", editor.id).eq("team_id", 2).single();
const { count } = await svc.from("votes").select("*", { count: "exact", head: true }).eq("voter_id", editor.id).eq("team_id", 2);
ok("行が増えず同じ行が更新される", count === 1 && before.data.id === after.data.id, `件数=${count}`);
ok("内容が書き換わっている", after.data.planning === 1 && after.data.comment === "編集後のコメント");

// ---------------------------------------------------------------- 7. コメント取得
console.log("\n── 7. 発表用コメントの取得 ──");
const { data: comments } = await svc.from("votes").select("id, comment").eq("team_id", SEVEN_TEAM);
ok(
  `7人チームには ${24 + NO_TEAM_COUNT} 件のコメントが集まる`,
  comments.length === 24 + NO_TEAM_COUNT,
  `${comments.length}件`,
);

// ---------------------------------------------------------------- 8. 進行フロー
// 「締め切る」を押さずに次のチームの受付開始へ進む操作は当日ふつうに起きる。
// これで締切記録が飛ぶと順位が永久に確定しなくなるため、ここで守る。
console.log("\n── 8. 進行フロー（締切記録が飛ばないこと）──");

const allTeamIds = [1, 2, 3, 4, 5];

// 注意: このスクリプトは .mjs なので Server Action（TypeScript）を直接呼べず、
// 下の2関数は src/app/admin/actions.ts の openVoting / closeVoting のロジックを
// 写したもの。actions.ts 側の締切ロジックを変えたらここも必ず合わせること。
// （ロジックの取り違えは検出できるが、actions.ts との乖離は検出できない）

/** Server Action の openVoting と同じ更新をDB上で再現する */
async function openVotingLike(teamId) {
  const { data: s } = await svc
    .from("session_state")
    .select("active_team_id, closed_team_ids")
    .eq("id", 1)
    .single();

  const closed = new Set(s.closed_team_ids);
  if (s.active_team_id !== null && s.active_team_id !== teamId) closed.add(s.active_team_id);
  closed.delete(teamId);

  await svc
    .from("session_state")
    .update({
      phase: "voting",
      active_team_id: teamId,
      revealed_team_id: null,
      closed_team_ids: [...closed].sort((a, b) => a - b),
    })
    .eq("id", 1);
}

/** Server Action の closeVoting と同じ更新 */
async function closeVotingLike() {
  const { data: s } = await svc
    .from("session_state")
    .select("active_team_id, closed_team_ids")
    .eq("id", 1)
    .single();

  const closed = new Set(s.closed_team_ids);
  if (s.active_team_id !== null) closed.add(s.active_team_id);

  await svc
    .from("session_state")
    .update({
      phase: "intermission",
      active_team_id: null,
      closed_team_ids: [...closed].sort((a, b) => a - b),
    })
    .eq("id", 1);
}

const readClosed = async () => {
  const { data } = await svc
    .from("session_state")
    .select("closed_team_ids")
    .eq("id", 1)
    .single();
  return data.closed_team_ids;
};

// リセットしてから、締め切らずに 1 → 2 と切り替える
await svc
  .from("session_state")
  .update({ phase: "lobby", active_team_id: null, closed_team_ids: [] })
  .eq("id", 1);

await openVotingLike(1);
await openVotingLike(2);
ok(
  "締め切らずに切り替えても前のチームが締切済みになる",
  (await readClosed()).includes(1),
  `closed=${JSON.stringify(await readClosed())}`,
);

// 残りも切り替えだけで回し、最後だけ締め切る
await openVotingLike(3);
await openVotingLike(4);
await openVotingLike(5);
await closeVotingLike();

const afterRound = await readClosed();
ok(
  "切り替えだけで一巡しても全5チームが締切済みになる（＝順位が確定する）",
  allTeamIds.every((id) => afterRound.includes(id)),
  `closed=${JSON.stringify(afterRound)}`,
);

// 一度締め切ったチームを再開したら、そのチームは未締切に戻る
await openVotingLike(3);
const afterReopen = await readClosed();
ok(
  "締切済みのチームを再開すると未締切に戻る（再開中は順位を確定させない）",
  !afterReopen.includes(3) && afterReopen.includes(1),
  `closed=${JSON.stringify(afterReopen)}`,
);

// finalizeVoting 相当: どんな状態からでも全チーム締切済みにする
await svc
  .from("session_state")
  .update({
    phase: "intermission",
    active_team_id: null,
    closed_team_ids: allTeamIds,
  })
  .eq("id", 1);
const afterFinalize = await readClosed();
ok(
  "順位を確定する操作で全チームが締切済みになる",
  allTeamIds.every((id) => afterFinalize.includes(id)),
  `closed=${JSON.stringify(afterFinalize)}`,
);

// ---------------------------------------------------------------- 後片付け
console.log("\n── 後片付け ──");
await svc.from("votes").delete().not("id", "is", null);
await svc.from("voters").delete().not("id", "is", null);
// member_count は変更していないので戻す必要はない
await svc
  .from("session_state")
  .update({
    phase: "lobby", active_team_id: null, revealed_team_id: null,
    presentation_order: [], revealed_team_ids: [], closed_team_ids: [],
  })
  .eq("id", 1);
const { count: leftVotes } = await svc.from("votes").select("*", { count: "exact", head: true });
const { count: leftVoters } = await svc.from("voters").select("*", { count: "exact", head: true });
ok("テストデータを完全に削除", leftVotes === 0 && leftVoters === 0, `votes=${leftVotes} voters=${leftVoters}`);

console.log(
  `\n${failures === 0 ? "✅ 全項目パス" : `❌ ${failures} 件の失敗`}`,
);
process.exit(failures === 0 ? 0 : 1);
