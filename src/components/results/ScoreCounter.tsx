"use client";

import { animate, useMotionValue, useTransform, motion } from "framer-motion";
import { useEffect } from "react";

type Props = {
  value: number;
  decimals?: number;
  duration?: number;
  delay?: number;
  className?: string;
};

/**
 * 0 から実点数へ回るカウンター。
 * useMotionValue で回すので、桁が変わっても React の再レンダリングは起きない。
 */
export function ScoreCounter({
  value,
  decimals = 2,
  duration = 2.2,
  delay = 0,
  className,
}: Props) {
  const count = useMotionValue(0);
  const text = useTransform(count, (v) => v.toFixed(decimals));

  useEffect(() => {
    const controls = animate(count, value, {
      duration,
      delay,
      // 最後にゆっくり吸い込まれるように減速させる
      ease: [0.16, 1, 0.3, 1],
    });
    return () => controls.stop();
  }, [count, value, duration, delay]);

  return <motion.span className={className}>{text}</motion.span>;
}
