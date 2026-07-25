import { getCurrentVoter } from "@/app/actions/voter";
import { EntryForm } from "@/components/entry/EntryForm";
import { fetchTeams } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function EntryPage() {
  const [teams, currentVoter] = await Promise.all([fetchTeams(), getCurrentVoter()]);

  return <EntryForm teams={teams} currentVoter={currentVoter} />;
}
