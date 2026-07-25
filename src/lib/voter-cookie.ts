import "server-only";

import { cookies } from "next/headers";

const COOKIE_NAME = "sv_voter";
const TTL_SECONDS = 12 * 60 * 60;

/**
 * 参加者の識別子（voters.id の UUID）を HttpOnly Cookie で保持する。
 *
 * votes / voters は RLS で anon から完全に不可視なので、この UUID を知っている
 * ことがそのまま「本人であること」の証明になる。JS から読めない HttpOnly に
 * しておくことで、他人に盗まれて票を書き換えられる経路を塞ぐ。
 */
export async function setVoterCookie(voterId: string): Promise<void> {
  (await cookies()).set(COOKIE_NAME, voterId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL_SECONDS,
  });
}

export async function getVoterId(): Promise<string | null> {
  return (await cookies()).get(COOKIE_NAME)?.value ?? null;
}

export async function clearVoterCookie(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}
