"use client";

import { motion } from "framer-motion";

type Props = {
  title: string;
  message: string;
  accent?: string;
  /** 待機中であることを示すパルスを出すか */
  pulse?: boolean;
};

export function WaitingScreen({ title, message, accent = "#22d3ee", pulse = true }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="glass relative flex min-h-[55dvh] flex-col items-center justify-center gap-5 overflow-hidden rounded-3xl px-7 py-16 text-center"
    >
      {pulse && (
        <div className="relative flex size-16 items-center justify-center">
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="absolute inset-0 rounded-full border"
              style={{ borderColor: accent }}
              initial={{ scale: 0.4, opacity: 0.55 }}
              animate={{ scale: 1.7, opacity: 0 }}
              transition={{
                duration: 2.4,
                repeat: Infinity,
                delay: i * 0.8,
                ease: "easeOut",
              }}
            />
          ))}
          <motion.span
            className="size-3.5 rounded-full"
            style={{ background: accent, boxShadow: `0 0 24px ${accent}` }}
            animate={{ scale: [1, 1.25, 1] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
      )}

      <h2 className="text-xl font-bold sm:text-2xl">{title}</h2>
      <p className="max-w-sm text-sm leading-relaxed text-white/55">{message}</p>
    </motion.div>
  );
}
