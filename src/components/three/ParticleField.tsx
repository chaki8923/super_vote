"use client";

/*
 * パーティクルの初期配置は Math.random() による一度きりの生成で、
 * React のレンダー結果には影響しない（GPU に渡すバッファを作るだけ）。
 * React Compiler の純粋性チェックはこの用途を区別できないため、
 * このファイルに限って無効化する。
 */
/* eslint-disable react-hooks/purity */

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  uniform float uIntensity;

  attribute float aScale;
  attribute float aSpeed;
  attribute vec3 aSeed;

  varying float vAlpha;

  void main() {
    vec3 pos = position;

    // 中心に向かってゆっくり渦を巻かせる
    float radius = length(pos.xz);
    float angle = uTime * aSpeed * 0.12 + aSeed.x * 6.28318;
    pos.x = cos(angle) * radius;
    pos.z = sin(angle) * radius;

    // 上下の揺らぎ
    pos.y += sin(uTime * aSpeed * 0.5 + aSeed.y * 6.28318) * 0.35;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);

    // 奥ほど暗く、手前ほど明るく
    vAlpha = smoothstep(24.0, 4.0, -mvPosition.z) * uIntensity;
    // ゆっくり瞬かせる
    vAlpha *= 0.55 + 0.45 * sin(uTime * aSpeed * 1.6 + aSeed.z * 6.28318);

    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = uSize * aScale * (10.0 / -mvPosition.z);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    // 点を円形にし、縁をぼかして光の粒に見せる
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float glow = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(uColor, glow * glow * vAlpha);
  }
`;

type Props = {
  color: string;
  count?: number;
  intensity?: number;
};

/**
 * 背景の GPU パーティクル。
 * 位置計算を頂点シェーダーに寄せているので、数千粒でも CPU 負荷はほぼゼロ。
 */
export function ParticleField({ color, count = 3200, intensity = 1 }: Props) {
  const materialRef = useRef<THREE.ShaderMaterial>(null);

  const { positions, scales, speeds, seeds } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const speeds = new Float32Array(count);
    const seeds = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      // 円盤状に散らす。中心付近を薄くするため sqrt を噛ませる
      const radius = 2.5 + Math.sqrt(Math.random()) * 13;
      const angle = Math.random() * Math.PI * 2;

      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 11;
      positions[i * 3 + 2] = Math.sin(angle) * radius;

      scales[i] = 0.35 + Math.random() * 1.5;
      speeds[i] = 0.35 + Math.random() * 1.1;

      seeds[i * 3] = Math.random();
      seeds[i * 3 + 1] = Math.random();
      seeds[i * 3 + 2] = Math.random();
    }

    return { positions, scales, speeds, seeds };
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSize: { value: 13 },
      uIntensity: { value: intensity },
      uColor: { value: new THREE.Color(color) },
    }),
    // 初期値のみ。以降は useFrame / 下の同期で更新する
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useFrame((state, delta) => {
    const mat = materialRef.current;
    if (!mat) return;

    mat.uniforms.uTime.value += delta;
    // チームカラーが変わったら滑らかに遷移させる
    mat.uniforms.uColor.value.lerp(new THREE.Color(color), delta * 2.2);
    mat.uniforms.uIntensity.value = THREE.MathUtils.lerp(
      mat.uniforms.uIntensity.value,
      intensity,
      delta * 2.5,
    );
  });

  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-aScale" args={[scales, 1]} />
        <bufferAttribute attach="attributes-aSpeed" args={[speeds, 1]} />
        <bufferAttribute attach="attributes-aSeed" args={[seeds, 3]} />
      </bufferGeometry>
      <shaderMaterial
        ref={materialRef}
        uniforms={uniforms}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
