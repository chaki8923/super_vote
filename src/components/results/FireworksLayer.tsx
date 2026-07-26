"use client";

import { useEffect, useImperativeHandle, useRef, type RefObject } from "react";

import { colorAt } from "@/lib/fireworks";

export type FireworksHandle = {
  /** x, y は 0〜1 の画面比率 */
  spawn: (x: number, y: number, colorIndex: number) => void;
  clear: () => void;
};

type Props = {
  ref?: RefObject<FireworksHandle | null>;
};

/**
 * クリック地点で花火が開く canvas オーバーレイ。
 *
 * R3F の背景シーンとは独立した 2D canvas なので、WebGL が使えない端末でも動く。
 *
 * 描画エンジン本体は React の外（createEngine）に置いてある。数千個の粒を
 * state で持つと再レンダリングでフレームが落ちるため、粒の更新は canvas に
 * 閉じた命令型ループで行い、React は canvas を1枚置くだけにしている。
 */
export function FireworksLayer({ ref }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<FireworksEngine | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = createEngine(canvas);
    engineRef.current = engine;

    return () => {
      engineRef.current = null;
      engine.destroy();
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      spawn: (x, y, colorIndex) => engineRef.current?.spawn(x, y, colorIndex),
      clear: () => engineRef.current?.clear(),
    }),
    [],
  );

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-30 size-full"
      aria-hidden
    />
  );
}

// ============================================================================
// 以下は React に依存しない描画エンジン
// ============================================================================

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  /** 中心に残る閃光。飛ばさずその場で光らせる */
  flash: boolean;
};

type FireworksEngine = {
  spawn: (x: number, y: number, colorIndex: number) => void;
  clear: () => void;
  destroy: () => void;
};

/** 同時に走らせる粒の上限。多端末でのフレーム落ちを防ぐ安全弁。 */
const MAX_PARTICLES = 2400;
const PARTICLES_MIN = 70;
const PARTICLES_MAX = 90;
const GRAVITY = 0.00042;
const DRAG = 0.985;

function createEngine(canvas: HTMLCanvasElement): FireworksEngine {
  const ctx = canvas.getContext("2d");
  const particles: Particle[] = [];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let raf: number | null = null;
  let lastTime = 0;

  const resize = () => {
    // 高解像度端末で負荷が跳ねないよう dpr は最大2に丸める
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
  };
  resize();
  window.addEventListener("resize", resize);

  function start() {
    if (raf !== null || !ctx) return;
    lastTime = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function frame(now: number) {
    if (!ctx) {
      raf = null;
      return;
    }

    // タブ復帰時に巨大な delta で粒が飛び散らないよう上限を設ける
    const dt = Math.min(now - lastTime, 48);
    lastTime = now;

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = w > 0 ? canvas.width / w : 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 前フレームを薄く消して尾を引かせる（透明キャンバス上での残像表現）
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = `rgba(0,0,0,${Math.min(dt * 0.011, 0.35)})`;
    ctx.fillRect(0, 0, w, h);

    // 光は加算合成。重なるほど明るくなり、みんなが押すほど画面が華やぐ
    ctx.globalCompositeOperation = "lighter";

    let alive = 0;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) continue;

      if (!p.flash) {
        p.vy += GRAVITY * dt; // 重力で垂れる
        const d = Math.pow(DRAG, dt / 16);
        p.vx *= d;
        p.vy *= d;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      const t = p.life / p.maxLife;
      // 終盤で一気に消えるよう二乗でフェードさせる
      const alpha = (1 - t) * (1 - t);

      if (p.flash) {
        // 中心の閃光: 白から色へ抜けるグラデーションで「開いた」瞬間を強調
        const r = p.size * (0.4 + t * 2.4);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, `rgba(255,255,255,${alpha * 0.9})`);
        g.addColorStop(0.4, hexToRgba(p.color, alpha * 0.55));
        g.addColorStop(1, hexToRgba(p.color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = hexToRgba(p.color, alpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - t * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }

      particles[alive++] = p; // 生き残りを前詰めする
    }
    particles.length = alive;

    if (alive === 0) {
      // 粒が尽きたら残像を消してループを止める（電池の無駄打ちを避ける）
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, w, h);
      raf = null;
      return;
    }

    raf = requestAnimationFrame(frame);
  }

  return {
    spawn(x, y, colorIndex) {
      if (!ctx) return;

      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const px = x * w;
      const py = y * h;
      const color = colorAt(colorIndex);

      if (reduced) {
        // 動きを抑える設定では、その場に短い光だけ置く
        particles.push({
          x: px, y: py, vx: 0, vy: 0,
          life: 0, maxLife: 420, size: 26, color, flash: true,
        });
        start();
        return;
      }

      // 中心の閃光
      particles.push({
        x: px, y: py, vx: 0, vy: 0,
        life: 0, maxLife: 260, size: 30, color, flash: true,
      });

      const count =
        PARTICLES_MIN + Math.floor(Math.random() * (PARTICLES_MAX - PARTICLES_MIN));
      // 基準速度を画面の短辺に比例させ、どの画面でも同じ大きさに開かせる
      const base = Math.min(w, h) * 0.0011;

      for (let i = 0; i < count; i++) {
        // 等間隔＋ゆらぎで、粒が固まらず円形に開くようにする
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.25;
        // sqrt を噛ませて外周寄りに散らす（中心が詰まって見えるのを防ぐ）
        const speed = base * (0.35 + Math.sqrt(Math.random()) * 1.0);

        particles.push({
          x: px,
          y: py,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 900 + Math.random() * 700,
          size: 1.2 + Math.random() * 2.2,
          color,
          flash: false,
        });
      }

      // 上限を超えたら古い粒から捨てる
      if (particles.length > MAX_PARTICLES) {
        particles.splice(0, particles.length - MAX_PARTICLES);
      }

      start();
    },

    clear() {
      particles.length = 0;
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    },

    destroy() {
      window.removeEventListener("resize", resize);
      if (raf !== null) cancelAnimationFrame(raf);
      raf = null;
      particles.length = 0;
    },
  };
}

/** #rrggbb を rgba() に変換する。パレットは6桁固定なので簡易実装で足りる。 */
function hexToRgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}
