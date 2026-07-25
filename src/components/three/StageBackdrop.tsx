"use client";

import dynamic from "next/dynamic";

// three は SSR できないのでクライアント側でのみ読み込む。
// WebGL の可否判定も含めて SceneLayer 側に閉じ込めている。
const SceneLayer = dynamic(() => import("./SceneLayer").then((m) => m.SceneLayer), {
  ssr: false,
});

type Props = {
  color: string;
  energy?: number;
  showCrystal?: boolean;
  showConfetti?: boolean;
};

/**
 * 結果発表画面の背景。
 *
 * WebGL が使えない端末や「視差効果を減らす」設定の端末では 3D を出さず、
 * CSS グラデーションだけで成立させる。内容の可読性は常に保たれる。
 */
export function StageBackdrop({ color, energy = 1, showCrystal, showConfetti }: Props) {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ ["--stage-accent" as string]: color }}
      aria-hidden
    >
      {/* WebGL の有無にかかわらず敷く土台 */}
      <div className="aurora-bg aurora-bg--stage absolute inset-0" />

      <SceneLayer
        color={color}
        energy={energy}
        showCrystal={showCrystal}
        showConfetti={showConfetti}
      />

      {/*
        文字の可読性を確保するための減光。
        上下の端だけ軽く落とし、中央は素通しにして画面全体が沈まないようにする。
      */}
      <div className="absolute inset-0 bg-gradient-to-b from-ink-950/25 via-transparent to-ink-950/40" />

      {/* アクセント色の光を上から乗せて、暗い印象を打ち消す */}
      <div
        className="absolute inset-0 mix-blend-screen"
        style={{
          background: `radial-gradient(70rem 50rem at 50% 30%, color-mix(in oklab, ${color} 18%, transparent), transparent 70%)`,
        }}
      />
    </div>
  );
}
