"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

type Props = {
  color: string;
  /** 0〜1。1 に近いほど大きく速く回る */
  energy?: number;
  position?: [number, number, number];
  scale?: number;
};

/**
 * 発表の主役として画面奥で回り続けるクリスタル。
 * 内側の実体と外側のワイヤーフレームを逆回転させて多面的な煌めきを作る。
 */
export function CrystalShard({
  color,
  energy = 1,
  position = [0, 0, -2],
  scale = 1,
}: Props) {
  const inner = useRef<THREE.Mesh>(null);
  const outer = useRef<THREE.Mesh>(null);
  const group = useRef<THREE.Group>(null);

  const target = useMemo(() => new THREE.Color(color), [color]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;

    if (inner.current) {
      inner.current.rotation.x += delta * 0.18 * energy;
      inner.current.rotation.y += delta * 0.26 * energy;
      const mat = inner.current.material as THREE.MeshStandardMaterial;
      mat.color.lerp(target, delta * 2);
      mat.emissive.lerp(target, delta * 2);
    }

    if (outer.current) {
      outer.current.rotation.x -= delta * 0.1 * energy;
      outer.current.rotation.z += delta * 0.14 * energy;
      const mat = outer.current.material as THREE.MeshBasicMaterial;
      mat.color.lerp(target, delta * 2);
    }

    if (group.current) {
      // ゆっくり上下に漂わせる
      group.current.position.y = position[1] + Math.sin(t * 0.6) * 0.22;
      const s = scale * (0.94 + Math.sin(t * 1.4) * 0.05 * energy);
      group.current.scale.setScalar(s);
    }
  });

  return (
    <group ref={group} position={position}>
      <mesh ref={inner}>
        <icosahedronGeometry args={[1.35, 1]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={1.5}
          roughness={0.15}
          metalness={0.85}
          flatShading
          transparent
          opacity={0.55}
        />
      </mesh>

      <mesh ref={outer} scale={1.55}>
        <icosahedronGeometry args={[1.35, 0]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.28} />
      </mesh>

      <pointLight color={color} intensity={9 * energy} distance={14} decay={2} />
    </group>
  );
}
