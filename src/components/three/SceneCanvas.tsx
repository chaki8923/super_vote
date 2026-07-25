"use client";

import { Canvas } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { Suspense } from "react";

import { ConfettiBurst } from "./ConfettiBurst";
import { CrystalShard } from "./CrystalShard";
import { ParticleField } from "./ParticleField";

type Props = {
  color: string;
  /** 0〜1。演出の盛り上がりに応じて上げる */
  energy?: number;
  showCrystal?: boolean;
  showConfetti?: boolean;
};

/**
 * 結果発表画面の 3D 背景。
 *
 * three は SSR できないため、呼び出し側で next/dynamic の ssr:false 経由で
 * 読み込むこと（StageBackdrop がその役割を担う）。
 */
export function SceneCanvas({
  color,
  energy = 1,
  showCrystal = true,
  showConfetti = false,
}: Props) {
  return (
    <Canvas
      className="absolute inset-0"
      // 高解像度端末で無駄に負荷を上げない
      dpr={[1, 1.75]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      camera={{ position: [0, 0, 9], fov: 55 }}
    >
      <Suspense fallback={null}>
        <ambientLight intensity={0.9} />
        {/* 正面からの補助光。クリスタルの陰になる面を潰さない */}
        <directionalLight position={[3, 4, 6]} intensity={0.7} color="#dfe6ff" />
        <ParticleField color={color} intensity={0.95 + energy * 0.8} />
        {showCrystal && <CrystalShard color={color} energy={energy} position={[0, 0, -3]} />}
        <ConfettiBurst active={showConfetti} />

        <EffectComposer>
          <Bloom
            intensity={1.5 + energy * 0.9}
            // しきい値を下げて、粒やクリスタルの光をより広く拾う
            luminanceThreshold={0.1}
            luminanceSmoothing={0.55}
            mipmapBlur
          />
          {/* 四隅の落ち込みは輪郭づけ程度に留める（強いと画面全体が暗く見える） */}
          <Vignette eskil={false} offset={0.34} darkness={0.38} />
        </EffectComposer>
      </Suspense>
    </Canvas>
  );
}
