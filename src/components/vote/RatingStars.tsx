"use client";

import { motion } from "framer-motion";

import { SCORE_MAX, SCORE_MIN, type Criterion } from "@/lib/criteria";

type Props = {
  criterion: Criterion;
  value: number | null;
  onChange: (value: number) => void;
  disabled?: boolean;
};

const LEVELS = Array.from(
  { length: SCORE_MAX - SCORE_MIN + 1 },
  (_, i) => SCORE_MIN + i,
);

/**
 * 1〜5 の評価入力。
 * ラジオグループとして実装しキーボード・スクリーンリーダーでも操作できるようにする。
 */
export function RatingStars({ criterion, value, onChange, disabled }: Props) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span
            className="size-2 shrink-0 translate-y-[-1px] rounded-full"
            style={{ background: criterion.accent }}
            aria-hidden
          />
          <span className="text-[15px] font-bold">{criterion.label}</span>
        </div>
        <span
          className="tabular font-[family-name:var(--font-display)] text-lg font-bold"
          style={{ color: value ? criterion.accent : "rgba(255,255,255,0.2)" }}
        >
          {value ?? "-"}
        </span>
      </div>

      <p className="text-xs leading-relaxed text-white/40">{criterion.hint}</p>

      <div
        role="radiogroup"
        aria-label={criterion.label}
        className="mt-0.5 grid grid-cols-5 gap-2"
      >
        {LEVELS.map((level) => {
          const active = value !== null && level <= value;
          const exact = value === level;
          return (
            <motion.button
              key={level}
              type="button"
              role="radio"
              aria-checked={exact}
              aria-label={`${criterion.label} ${level}点`}
              disabled={disabled}
              onClick={() => onChange(level)}
              whileTap={disabled ? undefined : { scale: 0.92 }}
              animate={
                exact
                  ? { scale: [1, 1.12, 1] }
                  : { scale: 1 }
              }
              transition={{ type: "spring", stiffness: 500, damping: 18 }}
              className="relative flex h-12 items-center justify-center rounded-xl border text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-45"
              style={{
                borderColor: exact
                  ? criterion.accent
                  : active
                    ? `color-mix(in oklab, ${criterion.accent} 45%, transparent)`
                    : "rgba(255,255,255,0.09)",
                background: active
                  ? `color-mix(in oklab, ${criterion.accent} ${exact ? 30 : 14}%, transparent)`
                  : "rgba(0,0,0,0.25)",
                color: active ? "#fff" : "rgba(255,255,255,0.4)",
                boxShadow: exact ? `0 0 22px -4px ${criterion.accent}` : "none",
              }}
            >
              {level}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
