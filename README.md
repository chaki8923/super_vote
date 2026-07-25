# ハッカソン リアルタイム投票システム

全5チームのハッカソン向け、認証不要・リアルタイム同期の投票／結果発表システム。

- **参加者**: 名前と所属チームを入力するだけで参加。管理者が受付を開始したチームに対して5項目を5段階評価＋一言コメントで投票する。締切までは何度でも編集可能。
- **管理者**: `/admin` にパスコードで入り、投票の受付開始・締切、発表順の並び替え、1チームずつの結果発表を操作する。操作は Supabase Realtime で全参加者の画面に即座に反映される。
- **結果発表**: React Three Fiber の 3D パーティクル背景、Framer Motion のタイポグラフィ演出、コメントがニコニコ動画風に流れる弾幕アニメーション。

## 公平性について（人数差の補正）

1チームだけ7人、残り4チームは6人という構成のため、「自分のチームには投票できない」ルールの下では

| | 他チームからの投票者数 |
|---|---|
| 7人チーム | 最大 **24** 人 |
| 6人チーム | 最大 **25** 人 |

となり、**単純な合計点では7人チームが構造的に不利**になる。

そのため順位決定スコアは合計点ではなく **平均点** を使う：

```
avg_score = 合計点 ÷ 実際にそのチームへ投票した人数     (0.000 〜 25.000)
```

投票者数で割るため、母数の差は順位に影響しない。実装は `team_results()` RPC（最終形は `supabase/migrations/0003_fix_rank_tiebreak.sql`）。

**順位は平均点のみで決め、タイブレークに合計点や投票者数は使わない。** これは実際にテストで踏んだ罠で、当初は「同点なら合計点で比較」していたところ、次のような逆転が起きた：

| | 人数 | 投票者 | 合計 | 平均 | 合計でタイブレークした場合の順位 |
|---|---|---|---|---|---|
| 6人チーム | 6 | 25 | 500 | 20.000 | 1位 |
| 7人チーム | 7 | **24** | **480** | 20.000 | **5位** |

全チームが全員から全項目4点（＝実力が完全に互角）を得たケース。平均は一致するのに、合計点でタイブレークすると7人チームだけが最下位に沈む。合計点も投票者数もどちらも「他チームからの投票者数の差」をそのまま反映する指標なので、タイブレークに使うと排除したはずの不利が復活する。

現在は平均が同じなら**本当の同順位**として扱う。`npm run verify:fairness` でこの挙動を検証できる。

> 平均点は小数第3位まで見るため、実データで同順位が出る可能性は低い。それでも1位が同点になる可能性をなくしたい場合は、投票者数に依存しない指標（例: 特定項目の平均）を第2キーに足す必要がある。

**7人のチームは「れあかつ」**（`0004_set_member_counts.sql` で設定済み）。

なお `teams.member_count` は表示用の値で、スコア計算には使っていない（`avg_score` は実際に投票した人数で割る）。当日になって人数が変わった場合は次の1行で済む：

```sql
update public.teams set member_count = 7 where slug = 'reakatsu';
```

## セットアップ

### 1. Supabase プロジェクトを用意する

[Supabase ダッシュボード](https://supabase.com/dashboard) でプロジェクトを作成し、SQL Editor で `supabase/migrations/` 配下を**番号順に**実行する。

| ファイル | 内容 |
|---|---|
| `0001_init.sql` | テーブル・トリガー・集計 RPC・RLS・Realtime |
| `0002_lock_down_rpc.sql` | 集計 RPC を anon から呼べないようにする（結果の先読み防止） |
| `0003_fix_rank_tiebreak.sql` | 順位のタイブレークから投票者数依存の指標を排除する |
| `0004_set_member_counts.sql` | 実際の参加人数を反映（れあかつ=7名、他=6名） |

### 2. 環境変数

`.env.local.example` をコピーして `.env.local` を作り、値を埋める。

```bash
cp .env.local.example .env.local
openssl rand -hex 32   # ADMIN_COOKIE_SECRET に使う
```

| 変数 | 取得場所 | 備考 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API | |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API | ブラウザに露出してよい |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API | **絶対に `NEXT_PUBLIC_` を付けない** |
| `ADMIN_PASSCODE` | 自分で決める | 当日の運用担当だけに共有 |
| `ADMIN_COOKIE_SECRET` | `openssl rand -hex 32` | 管理者 Cookie の署名鍵 |

### 3. 起動

```bash
npm install
npm run dev     # http://localhost:3000
```

> Node.js は 22 以上を推奨。20 でも Next.js 経由では動くが、`@supabase/supabase-js` が非推奨警告を出し、素の Node から使うと WebSocket が無くエラーになる（検証スクリプトが `--experimental-websocket` を付けているのはこのため）。

### 4. 検証

実 DB に対して設計上の保証を確認できる。**どちらもテストデータを投入して最後に完全に削除する**ので、本番前のリハーサルにも使える。

```bash
npm run verify           # RLS・自チーム投票禁止・UPSERT 編集・結果の先読み防止
npm run verify:fairness  # 人数差の補正が効いていることの実証
```

## セキュリティ設計

認証機能は無いが、票の改ざんと結果の先読みは構造的に防いでいる。

- **RLS**: `teams` と `session_state` だけが anon（ブラウザ）から読める。`votes` と `voters` には anon ポリシーを一切作っていないため、RLS 有効かつポリシー無し＝完全に不可視・書き込み不可。
- **票の操作はすべて Server Action 経由**。service role キーはサーバーにしか存在せず、`src/lib/supabase/admin.ts` は `server-only` を import しているのでクライアントから参照するとビルドが落ちる。
- **参加者の識別**は HttpOnly Cookie の UUID。JS から読めないので盗まれない。
- **管理者認証**は `ADMIN_PASSCODE`（サーバー側環境変数）との照合 → HMAC-SHA256 署名付き HttpOnly Cookie。全ての進行制御 Action は先頭で `requireAdmin()` を通る。
- **結果の先読み防止**: `getRevealPayload()` は `session_state.revealed_team_ids` に含まれるチームしか返さない。加えて集計 RPC (`team_results` / `vote_progress`) の EXECUTE 権限を anon から剥奪し `security invoker` にしてあるため、anon キーで `POST /rest/v1/rpc/team_results` を直接叩いても `permission denied` になる（`security definer` のままだと RLS をバイパスして点数が漏れる。これは実際にテストで検出して塞いだ）。
- **締切後の滑り込み防止**: `submitVote()` はクライアントの状態を信用せず、サーバー側で `phase === 'voting' && active_team_id === 送信先` を再検証する。

## 当日の進行手順

1. 参加者は `/` で名前と所属チームを入力（全員がこのページを開いたまま待機）
2. 管理者は `/admin` にパスコードでログイン
3. 発表するチームの「受付開始」を押す → 全参加者の画面が投票フォームに切り替わる
   - そのチームの所属メンバーには「自チーム発表中」と表示され、投票できない
   - 参加者は締切まで何度でも投票内容を変更できる
4. 「投票を締め切る」を押す → 入力がロックされる
5. 3〜4 を全5チーム分繰り返す
6. 「発表順」をドラッグで並び替え、各チームの「発表」を押す → 全参加者の画面が結果発表に切り替わる
7. 最後に「総合ランキングを表示」

大画面へ投影する場合は管理画面の「投影用画面を開く ↗」（`/results?stage=1`）を別ウィンドウで開く。文字が大きい投影専用レイアウトになる。

リハーサル後は管理画面の「リハーサル・リセット」から進行状態を戻せる（投票データを消す操作も別にある）。

## 構成

```
src/
├── app/
│   ├── page.tsx                 エントリ（名前・所属チーム入力）
│   ├── vote/page.tsx            投票画面
│   ├── results/page.tsx         結果発表（?stage=1 で投影モード）
│   ├── admin/
│   │   ├── page.tsx             パスコードゲート → 管理コンソール
│   │   └── actions.ts           進行制御 Server Actions
│   └── actions/                 登録・投票・結果取得 Server Actions
├── components/
│   ├── entry/ vote/ admin/      各画面の UI
│   ├── results/                 発表演出（TeamReveal, CommentDanmaku, FinalRanking …）
│   └── three/                   3D 背景（ParticleField, CrystalShard, ConfettiBurst）
├── hooks/useSessionState.ts     ★Realtime 進行同期
└── lib/                         Supabase クライアント・管理者認証・スコア定義
supabase/migrations/0001_init.sql
```

### 進行同期の仕組み

`session_state` テーブルは常に1行だけ存在し、そこに現在のフェーズ（`lobby` / `voting` / `intermission` / `reveal` / `final_ranking`）と対象チームが入っている。

管理者が Server Action でこの1行を更新 → Supabase Realtime が全端末に配信 → 各画面は `useSessionState()` が返す1つのオブジェクトだけを見て表示を切り替える。配信するのがこの1行だけなのでペイロードが小さく、多端末でも軽い。

会場のネットワークで WebSocket が塞がれても進行が止まらないよう、`useSessionState` は次の復旧経路を持つ：購読エラー時の再購読／タブ復帰・ネットワーク復帰時の再取得／15秒ごとのフォールバックポーリング。また `updated_at` を比較して、遅れて届いた古いイベントで表示が巻き戻らないようにしている。

## デプロイ（Vercel）

環境変数5つを設定する。`SUPABASE_SERVICE_ROLE_KEY` / `ADMIN_PASSCODE` / `ADMIN_COOKIE_SECRET` は Sensitive 扱いにすること。
