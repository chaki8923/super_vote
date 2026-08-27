import { AdminConsole } from "@/components/admin/AdminConsole";
import { PasscodeGate } from "@/components/admin/PasscodeGate";
import { isAdmin } from "@/lib/admin-auth";
import { fetchSessionState, fetchTeams } from "@/lib/session";

export const dynamic = "force-dynamic";

/** 管理画面で進行するときのチーム表示順。 */
const ADMIN_TEAM_ORDER = [
  "oh-sekai",
  "giant-kirin",
  "akachanz",
  "think-r",
  "reakatsu",
] as const;

export default async function AdminPage() {
  if (!(await isAdmin())) {
    return <PasscodeGate />;
  }

  const [fetchedTeams, session] = await Promise.all([fetchTeams(), fetchSessionState()]);
  const orderBySlug = new Map<string, number>(
    ADMIN_TEAM_ORDER.map((slug, index) => [slug, index]),
  );
  const teams = [...fetchedTeams].sort(
    (a, b) =>
      (orderBySlug.get(a.slug) ?? Number.MAX_SAFE_INTEGER) -
      (orderBySlug.get(b.slug) ?? Number.MAX_SAFE_INTEGER),
  );

  return <AdminConsole teams={teams} initialSession={session} />;
}
