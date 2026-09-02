import type { Metadata } from "next";

import { ReportNav } from "@/components/nav/ReportNav";
import { AllCommentsTable } from "@/components/comments/AllCommentsTable";
import { fetchAllComments } from "@/lib/comments";
import { fetchTeams } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "全チームのコメント一覧" };

/**
 * 全チームに届いたコメントを1枚の表で一覧する画面。
 *
 * 発表フローからは独立していて、session_state を一切見ない。
 * 出すのはチーム名・コメント・投稿者名だけで、点数や順位は取得しない。
 */
export default async function AllCommentsPage() {
  const [comments, teams] = await Promise.all([fetchAllComments(), fetchTeams()]);

  return (
    <main className="relative min-h-dvh">
      <div className="aurora-bg absolute inset-0" aria-hidden />

      <div className="relative z-10 mx-auto w-full max-w-5xl px-5 py-12 sm:px-8">
        <header className="flex flex-col gap-2">
          <p className="font-[family-name:var(--font-display)] text-[10px] tracking-[0.45em] text-white/50">
            ALL COMMENTS
          </p>
          <h1 className="text-2xl font-black tracking-tight text-white/95 sm:text-3xl">
            全チームのコメント一覧
          </h1>
          <p className="text-xs text-white/50">
            投票時に届いた一言コメントを、チーム・コメント・投稿者名の3項目で並べています。
          </p>
        </header>

        <ReportNav current="all_comments" />

        <AllCommentsTable comments={comments} teams={teams} />
      </div>
    </main>
  );
}
