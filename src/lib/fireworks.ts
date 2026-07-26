/**
 * 結果発表画面の「みんなで打ち上げる花火」の共有定義。
 *
 * 送受信フック（useFireworks）と描画層（FireworksLayer）の両方から参照する。
 * 通信フォーマットをここ1か所に置くことで、送り手と受け手のズレを防ぐ。
 */

/** お祭り配色。色そのものではなく番号を飛ばすのでペイロードが小さい。 */
export const FIREWORK_PALETTE = [
  "#fbbf24", // 金
  "#fb7185", // 紅
  "#38bdf8", // 空
  "#34d399", // 翠
  "#a78bfa", // 藤
  "#f472b6", // 桃
] as const;

/**
 * 花火1発分。
 * x, y は 0〜1 の画面比率。端末ごとに解像度もアスペクト比も違うため、
 * ピクセルではなく比率で送って受け手側の画面サイズに掛け直す。
 */
export type BurstPoint = {
  x: number;
  y: number;
  /** FIREWORK_PALETTE のインデックス */
  c: number;
};

export type FireworksMessage = { points: BurstPoint[] };

/** Realtime のチャンネル名とイベント名 */
export const FIREWORKS_CHANNEL = "fireworks";
export const FIREWORKS_EVENT = "burst";

/**
 * 送信をまとめる間隔（ミリ秒）。
 *
 * Supabase Free プランの Realtime は月200万メッセージで、1件の broadcast は
 * 受信者ごとに1メッセージとして数えられる。31人が連打すると一気に消費するため、
 * この間隔にクリックを溜めて1通にまとめる（= 各クライアント最大 毎秒2通）。
 * 消費が多すぎる／少なすぎる場合はここだけ変えればよい。
 */
export const FLUSH_INTERVAL_MS = 500;

/** 1通に詰め込む上限。これを超えた分は捨てる（ペイロード肥大の防止）。 */
export const MAX_POINTS_PER_MESSAGE = 12;

export function randomColorIndex(): number {
  return Math.floor(Math.random() * FIREWORK_PALETTE.length);
}

export function colorAt(index: number): string {
  return FIREWORK_PALETTE[index % FIREWORK_PALETTE.length] ?? FIREWORK_PALETTE[0];
}
