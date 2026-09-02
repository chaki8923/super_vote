export type Phase =
  | "lobby" // 開始前
  | "voting" // active_team_id への投票受付中
  | "intermission" // 締切済み・次の進行待ち
  | "reveal"; // revealed_team_id を発表中（順位もここで出す）

export type Team = {
  id: number;
  name: string;
  slug: string;
  member_count: number;
  color: string;
  display_order: number;
};

export type SessionState = {
  id: number;
  phase: Phase;
  active_team_id: number | null;
  revealed_team_id: number | null;
  presentation_order: number[];
  revealed_team_ids: number[];
  closed_team_ids: number[];
  updated_at: string;
};

export type Voter = {
  id: string;
  name: string;
  /**
   * NULL はどのチームにも所属しない投票者（観覧・運営・メンター）。
   * 自チーム投票の制限を受けないため、全5チームに投票できる。
   */
  team_id: number | null;
  is_admin: boolean;
};

/** 5項目の評価値。すべて 1〜5。 */
export type Scores = {
  planning: number;
  implementation: number;
  uiux: number;
  ai: number;
  osekkai: number;
};

export type MyVote = Scores & {
  team_id: number;
  comment: string;
  updated_at: string;
};

export type TeamResult = {
  team_id: number;
  team_name: string;
  team_slug: string;
  team_color: string;
  member_count: number;
  voter_count: number;
  total_score: number;
  /** 順位決定スコア = total_score / voter_count（0〜25）。人数差を吸収する。 */
  avg_score: number;
  avg_planning: number;
  avg_implementation: number;
  avg_uiux: number;
  avg_ai: number;
  avg_osekkai: number;
  rank: number;
};

export type CommentItem = {
  id: string;
  comment: string;
  /** 投稿者の名前。参加者が消えていた場合に備えてフォールバックを入れる */
  name: string;
};

/** どのチーム宛てのコメントかを持たせた CommentItem。全チーム一覧用。 */
export type TeamCommentItem = CommentItem & { team_id: number };

/** チーム1件分の発表データ */
export type RevealPayload = {
  result: TeamResult;
  comments: CommentItem[];
  /**
   * 全チームの投票が締め切られ、順位が確定しているか。
   *
   * team_results() は5チーム全体で順位を計算するため、未投票のチームが
   * 残っている状態では順位が信用できない（未投票チームは平均0で下位に入り、
   * 他チームの順位が繰り上がる）。false のあいだ発表画面は順位を出さない。
   */
  rankReady: boolean;
};

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };
