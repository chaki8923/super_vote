import type { Metadata } from "next";

import { FinishExperience } from "@/components/finish/FinishExperience";
import { getFinishImages } from "@/lib/finish-images";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "2026 IBJ HACKATHON — Finale",
  description: "2026 IBJ HACKATHON フィナーレ",
};

export default async function FinishPage() {
  const images = await getFinishImages();

  return <FinishExperience images={images} />;
}
