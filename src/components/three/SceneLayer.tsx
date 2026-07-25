"use client";

import { useReducedMotion } from "framer-motion";
import { useState } from "react";

import { SceneCanvas } from "./SceneCanvas";

type Props = {
  color: string;
  energy?: number;
  showCrystal?: boolean;
  showConfetti?: boolean;
};

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") ??
        canvas.getContext("webgl") ??
        canvas.getContext("experimental-webgl"),
    );
  } catch {
    return false;
  }
}

/**
 * WebGL が使える端末でのみ 3D シーンを描く。
 *
 * このモジュールは StageBackdrop から ssr:false で読み込まれるため、
 * ブラウザでしか評価されない。よって初期化時に直接 WebGL を判定でき、
 * useEffect による後追いの state 更新（＝一瞬の描画のちらつき）が要らない。
 */
export function SceneLayer({ color, energy, showCrystal, showConfetti }: Props) {
  const [supported] = useState(detectWebGL);
  const reduced = useReducedMotion() ?? false;

  if (!supported || reduced) return null;

  return (
    <SceneCanvas
      color={color}
      energy={energy}
      showCrystal={showCrystal}
      showConfetti={showConfetti}
    />
  );
}
