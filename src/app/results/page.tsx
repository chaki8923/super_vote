import { ResultStage } from "@/components/results/ResultStage";
import { fetchSessionState, fetchTeams } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string }>;
}) {
  const [{ stage }, teams, session] = await Promise.all([
    searchParams,
    fetchTeams(),
    fetchSessionState(),
  ]);

  return (
    <ResultStage teams={teams} initialSession={session} stage={stage === "1"} />
  );
}
