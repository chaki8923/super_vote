"use client";

/*
 * 紙吹雪は毎フレーム位置と回転を直接書き換えて InstancedMesh の行列を更新する、
 * 意図的に命令型のアニメーションループ。React の state を経由しないため
 * 再レンダリングは発生しない。初期配置の乱数も一度きりの生成で、
 * レンダー結果には影響しない。
 * React Compiler の純粋性・不変性チェックはこの用途を区別できないため、
 * このファイルに限って無効化する。
 */
/* eslint-disable react-hooks/purity, react-hooks/immutability */

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

const COUNT = 320;
const PALETTE = ["#22d3ee", "#f472b6", "#fbbf24", "#a78bfa", "#34d399", "#ffffff"];

type Particle = {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  rotation: THREE.Euler;
  spin: THREE.Vector3;
};

/**
 * 1位発表用の紙吹雪。InstancedMesh 1 ドローコールで 320 枚を描く。
 * 落ち切ったものは上へ戻して循環させ、発表中ずっと降らせ続ける。
 */
export function ConfettiBurst({ active }: { active: boolean }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const particles = useMemo<Particle[]>(
    () =>
      Array.from({ length: COUNT }, () => ({
        position: new THREE.Vector3(
          (Math.random() - 0.5) * 18,
          Math.random() * 14 + 6,
          (Math.random() - 0.5) * 8 - 1,
        ),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.9,
          -(1.1 + Math.random() * 1.9),
          (Math.random() - 0.5) * 0.5,
        ),
        rotation: new THREE.Euler(
          Math.random() * Math.PI,
          Math.random() * Math.PI,
          Math.random() * Math.PI,
        ),
        spin: new THREE.Vector3(
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4,
        ),
      })),
    [],
  );

  // 色は three の公式 API で1インスタンスずつ塗る（instanceColor が確保される）
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const color = new THREE.Color();
    for (let i = 0; i < COUNT; i++) {
      mesh.setColorAt(i, color.set(PALETTE[i % PALETTE.length]));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [active]);

  useFrame((state, delta) => {
    const mesh = meshRef.current;
    if (!mesh || !active) return;

    const dt = Math.min(delta, 0.05); // タブ復帰時の巨大 delta で飛び散らせない

    for (let i = 0; i < COUNT; i++) {
      const p = particles[i];

      p.position.addScaledVector(p.velocity, dt);
      // 空気抵抗で舞うような横揺れ
      p.position.x += Math.sin(state.clock.elapsedTime * 1.6 + i) * dt * 0.5;

      p.rotation.x += p.spin.x * dt;
      p.rotation.y += p.spin.y * dt;
      p.rotation.z += p.spin.z * dt;

      if (p.position.y < -9) {
        p.position.y = 9 + Math.random() * 5;
        p.position.x = (Math.random() - 0.5) * 18;
      }

      dummy.position.copy(p.position);
      dummy.rotation.copy(p.rotation);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, COUNT]} frustumCulled={false}>
      <planeGeometry args={[0.16, 0.26]} />
      <meshBasicMaterial
        side={THREE.DoubleSide}
        transparent
        opacity={0.95}
        toneMapped={false}
      />
    </instancedMesh>
  );
}
