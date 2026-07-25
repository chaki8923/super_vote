import { AdminConsole } from "@/components/admin/AdminConsole";
import { PasscodeGate } from "@/components/admin/PasscodeGate";
import { isAdmin } from "@/lib/admin-auth";
import { fetchSessionState, fetchTeams } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!(await isAdmin())) {
    return <PasscodeGate />;
  }

  const [teams, session] = await Promise.all([fetchTeams(), fetchSessionState()]);

  return <AdminConsole teams={teams} initialSession={session} />;
}
