"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { loginAdmin } from "@/app/admin/actions";

export function PasscodeGate() {
  const router = useRouter();
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await loginAdmin(passcode);
      if (!result.ok) {
        setError(result.error);
        setPasscode("");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="aurora-bg flex min-h-dvh items-center justify-center px-5">
      <motion.form
        onSubmit={handleSubmit}
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="glass flex w-full max-w-sm flex-col gap-5 rounded-3xl p-7"
      >
        <div className="text-center">
          <p className="font-[family-name:var(--font-display)] text-[10px] tracking-[0.4em] text-white/40">
            RESTRICTED
          </p>
          <h1 className="mt-2 text-xl font-black">管理者コンソール</h1>
          <p className="mt-2 text-xs text-white/50">
            パスコードを入力してください
          </p>
        </div>

        <input
          type="password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          autoFocus
          autoComplete="off"
          required
          placeholder="••••••••"
          className="w-full rounded-xl border border-white/10 bg-black/35 px-4 py-3.5 text-center font-[family-name:var(--font-display)] text-lg tracking-[0.3em] outline-none transition focus:border-neon-cyan focus:ring-2 focus:ring-neon-cyan/30"
        />

        <AnimatePresence>
          {error && (
            <motion.p
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: [0, -6, 6, -4, 4, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
              role="alert"
              className="rounded-lg bg-rose-500/12 px-4 py-2.5 text-center text-sm text-rose-300"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        <button
          type="submit"
          disabled={pending || passcode.length === 0}
          className="rounded-xl bg-neon-cyan px-6 py-3.5 font-bold text-ink-950 transition disabled:opacity-35"
        >
          {pending ? "確認中..." : "認証する"}
        </button>
      </motion.form>
    </div>
  );
}
