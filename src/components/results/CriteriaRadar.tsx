"use client";

import { motion } from "framer-motion";

import { CRITERIA, SCORE_MAX } from "@/lib/criteria";
import type { TeamResult } from "@/lib/types";

type Props = {
  result: TeamResult;
  color: string;
  size?: number;
  delay?: number;
};

const AXIS_VALUES = (result: TeamResult) => [
  result.avg_planning,
  result.avg_implementation,
  result.avg_uiux,
  result.avg_ai,
  result.avg_osekkai,
];

/**
 * 5項目の平均を五角形のレーダーで描く。
 * 外周から順に線が引かれ、最後にデータ多角形が満ちるように見せる。
 */
export function CriteriaRadar({ result, color, size = 260, delay = 0 }: Props) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 34;
  const axes = CRITERIA.length;
  const values = AXIS_VALUES(result);

  const pointAt = (index: number, ratio: number) => {
    // 頂点が真上に来るよう -90°回転
    const angle = (index / axes) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(angle) * radius * ratio, cy + Math.sin(angle) * radius * ratio];
  };

  const gridPolygon = (ratio: number) =>
    Array.from({ length: axes }, (_, i) => pointAt(i, ratio).join(",")).join(" ");

  const dataPolygon = values
    .map((v, i) => pointAt(i, Math.max(v, 0) / SCORE_MAX).join(","))
    .join(" ");

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`${result.team_name} の項目別平均`}
      className="overflow-visible"
    >
      {/* 目盛り */}
      {[0.25, 0.5, 0.75, 1].map((ratio, i) => (
        <motion.polygon
          key={ratio}
          points={gridPolygon(ratio)}
          fill="none"
          stroke="rgba(255,255,255,0.24)"
          strokeWidth={1}
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: delay + i * 0.06 }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
        />
      ))}

      {/* 軸 */}
      {CRITERIA.map((_, i) => {
        const [x, y] = pointAt(i, 1);
        return (
          <motion.line
            key={i}
            x1={cx}
            y1={cy}
            x2={x}
            y2={y}
            stroke="rgba(255,255,255,0.2)"
            strokeWidth={1}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.5, delay: delay + 0.1 + i * 0.04 }}
          />
        );
      })}

      {/* データ多角形 */}
      <motion.polygon
        points={dataPolygon}
        fill={`color-mix(in oklab, ${color} 28%, transparent)`}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        initial={{ opacity: 0, scale: 0 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 90, damping: 15, delay: delay + 0.45 }}
        style={{ transformOrigin: `${cx}px ${cy}px`, filter: `drop-shadow(0 0 12px ${color})` }}
      />

      {/* 頂点のドット */}
      {values.map((v, i) => {
        const [x, y] = pointAt(i, Math.max(v, 0) / SCORE_MAX);
        return (
          <motion.circle
            key={i}
            cx={x}
            cy={y}
            r={3.5}
            fill={color}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 400, damping: 18, delay: delay + 0.7 + i * 0.06 }}
          />
        );
      })}

      {/* ラベル */}
      {CRITERIA.map((criterion, i) => {
        const [x, y] = pointAt(i, 1.19);
        return (
          <motion.text
            key={criterion.key}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={11}
            fontWeight={700}
            fill="rgba(255,255,255,0.9)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: delay + 0.8 + i * 0.06 }}
          >
            {criterion.label}
            <tspan x={x} dy={13} fontSize={10} fill={color} className="tabular">
              {values[i].toFixed(2)}
            </tspan>
          </motion.text>
        );
      })}
    </svg>
  );
}
