/**
 * 花火の Realtime 配信を、ブラウザを2台用意せずに確認するためのスクリプト。
 *
 *   node --experimental-websocket scripts/fireworks-ping.mjs [発数]
 *
 * fireworks チャンネルへ外部から花火を撃ち込む。/results を開いた画面に
 * 花火が出れば、購読・座標変換・描画が正しく繋がっていることになる。
 * DB には一切書き込まないので、本番前でも安全に実行できる。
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

// 参加者のブラウザと同じ anon キーで繋ぐ（特権は不要）
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
});

const total = Number(process.argv[2] ?? 12);
const PALETTE_SIZE = 6;

const channel = sb.channel("fireworks");

await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error("購読がタイムアウトしました")), 15_000);
  channel.subscribe((status) => {
    if (status === "SUBSCRIBED") {
      clearTimeout(timeout);
      resolve();
    } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
      clearTimeout(timeout);
      reject(new Error(`購読に失敗しました: ${status}`));
    }
  });
});

console.log(`fireworks チャンネルに接続しました。${total} 発を撃ち込みます...`);

let sent = 0;
while (sent < total) {
  // 実際のクライアントと同じく、複数点を1通にまとめて送る
  const batch = Math.min(3, total - sent);
  const points = Array.from({ length: batch }, () => ({
    x: 0.1 + Math.random() * 0.8,
    y: 0.15 + Math.random() * 0.6,
    c: Math.floor(Math.random() * PALETTE_SIZE),
  }));

  await channel.send({ type: "broadcast", event: "burst", payload: { points } });
  sent += batch;
  process.stdout.write(`\r  送信: ${sent}/${total}`);
  await new Promise((r) => setTimeout(r, 500));
}

console.log("\n完了。ブラウザ側に花火が出ていれば配信は正常です。");
await sb.removeChannel(channel);
process.exit(0);
