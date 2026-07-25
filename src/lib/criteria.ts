import type { Scores } from "./types";

export type CriterionKey = keyof Scores;

export type Criterion = {
  key: CriterionKey;
  label: string;
  hint: string;
  /** レーダーチャート・スライダーの着色に使う */
  accent: string;
};

/** 評価5項目。順序は投票フォーム・レーダーチャート双方でこの配列を正とする。 */
export const CRITERIA: readonly Criterion[] = [
  {
    key: "planning",
    label: "企画力",
    hint: "アイデアの発想と課題設定の鋭さ",
    accent: "#38bdf8",
  },
  {
    key: "implementation",
    label: "実装力",
    hint: "動くものとしての完成度・技術的な挑戦",
    accent: "#f472b6",
  },
  {
    key: "uiux",
    label: "UI/UX",
    hint: "触っていて気持ちよいか・伝わるか",
    accent: "#fbbf24",
  },
  {
    key: "ai",
    label: "AI",
    hint: "AI の活かし方の巧みさ",
    accent: "#a78bfa",
  },
  {
    key: "osekkai",
    label: "おせっかい",
    hint: "思わず world を良くしてしまう余計なお世話度",
    accent: "#34d399",
  },
] as const;

export const CRITERION_KEYS = CRITERIA.map((c) => c.key);

/** 5項目すべて満点なら 25 点。avg_score の上限。 */
export const MAX_TOTAL_SCORE = CRITERIA.length * 5;

export const SCORE_MIN = 1;
export const SCORE_MAX = 5;

export const COMMENT_MAX_LENGTH = 200;

export function sumScores(scores: Scores): number {
  return CRITERION_KEYS.reduce((acc, key) => acc + scores[key], 0);
}
