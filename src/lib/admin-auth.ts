import "server-only";

import { cookies } from "next/headers";

const COOKIE_NAME = "sv_admin";
/** セッション有効期間。ハッカソン当日1日を通して切れないように長めに取る。 */
const TTL_MS = 12 * 60 * 60 * 1000;

function getSecret(): string {
  const secret = process.env.ADMIN_COOKIE_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "ADMIN_COOKIE_SECRET が未設定か短すぎます。`openssl rand -hex 32` で生成して .env.local に設定してください。",
    );
  }
  return secret;
}

function toBase64Url(bytes: ArrayBuffer): string {
  return Buffer.from(bytes).toString("base64url");
}

async function sign(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payload),
  );
  return toBase64Url(sig);
}

/** タイミング攻撃を避けるための固定時間比較。 */
function timingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    // 長さが違っても早期 return しないよう、ダミー比較してから false を返す
    Buffer.compare(bufA, bufA);
    return false;
  }
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) diff |= bufA[i] ^ bufB[i];
  return diff === 0;
}

/** 入力されたパスコードがサーバー側の ADMIN_PASSCODE と一致するか。 */
export function verifyPasscode(input: string): boolean {
  const expected = process.env.ADMIN_PASSCODE;
  if (!expected) {
    throw new Error("ADMIN_PASSCODE が未設定です。.env.local を確認してください。");
  }
  return timingSafeEqual(input, expected);
}

/** パスコード照合が通った後に呼ぶ。署名付き HttpOnly Cookie を発行する。 */
export async function issueAdminCookie(): Promise<void> {
  const expiresAt = String(Date.now() + TTL_MS);
  const value = `${expiresAt}.${await sign(expiresAt)}`;

  (await cookies()).set(COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(TTL_MS / 1000),
  });
}

export async function clearAdminCookie(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}

/** Cookie が有効な管理者セッションかどうか。例外を投げずに真偽値を返す。 */
export async function isAdmin(): Promise<boolean> {
  const raw = (await cookies()).get(COOKIE_NAME)?.value;
  if (!raw) return false;

  const [expiresAt, signature] = raw.split(".");
  if (!expiresAt || !signature) return false;

  const expiry = Number(expiresAt);
  if (!Number.isFinite(expiry) || expiry < Date.now()) return false;

  return timingSafeEqual(signature, await sign(expiresAt));
}

/**
 * 全ての管理者用 Server Action の先頭で呼ぶガード。
 * これを通らないと service role クライアントに到達できない。
 */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) {
    throw new Error("管理者として認証されていません。");
  }
}
