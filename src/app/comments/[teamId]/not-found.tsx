import Link from "next/link";

/** 存在しないチームIDやslugで開かれたときの表示。 */
export default function TeamCommentsNotFound() {
  return (
    <main className="stage-scope relative flex min-h-dvh flex-col items-center justify-center gap-4 px-5 text-center">
      <div className="aurora-bg absolute inset-0" aria-hidden />

      <div className="relative z-10 flex flex-col items-center gap-4">
        <p className="font-[family-name:var(--font-display)] text-[10px] tracking-[0.45em] text-white/60">
          NOT FOUND
        </p>
        <h1 className="text-2xl font-black text-white/90 sm:text-3xl">
          チームが見つかりません
        </h1>
        <p className="text-xs text-white/55">
          URL のチームID（または slug）を確認してください。
        </p>
        <Link
          href="/"
          className="glass mt-2 rounded-full px-5 py-2.5 text-xs font-bold text-white/80"
        >
          トップへ戻る
        </Link>
      </div>
    </main>
  );
}
