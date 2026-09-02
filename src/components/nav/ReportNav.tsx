import Link from "next/link";

/** 集計ページの一覧。ページを足すときはここに1行足せば両方に出る。 */
const LINKS = [
  { key: "result_graph", href: "/result_graph", label: "評価グラフ" },
  { key: "all_comments", href: "/all_comments", label: "コメント一覧" },
] as const;

export type ReportPageKey = (typeof LINKS)[number]["key"];

const BASE = "rounded-lg border px-4 py-2 text-xs font-bold transition";

/**
 * 発表後に結果を振り返る集計ページ同士を行き来するナビ。
 *
 * 現在地はリンクにせず span で出す。押しても何も起きないリンクを置かないため。
 */
export function ReportNav({ current }: { current: ReportPageKey }) {
  return (
    <nav className="mt-5 flex flex-wrap gap-2" aria-label="集計ページ">
      {LINKS.map((link) =>
        link.key === current ? (
          <span
            key={link.key}
            aria-current="page"
            className={`${BASE} border-white/25 bg-white/8 text-white`}
          >
            {link.label}
          </span>
        ) : (
          <Link
            key={link.key}
            href={link.href}
            className={`${BASE} border-white/12 text-white/70 hover:border-white/30 hover:text-white`}
          >
            {link.label} →
          </Link>
        ),
      )}
    </nav>
  );
}
