import { redirect } from "next/navigation";

import { getCurrentVoter } from "@/app/actions/voter";
import { VoteClient } from "@/components/vote/VoteClient";
import { fetchSessionState, fetchTeams } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function VotePage() {
  const voter = await getCurrentVoter();
  if (!voter) redirect("/");

  const [teams, session] = await Promise.all([fetchTeams(), fetchSessionState()]);

  return <VoteClient teams={teams} voter={voter} initialSession={session} />;
}
