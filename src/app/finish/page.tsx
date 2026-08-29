import type { Metadata } from "next";
import { readdir } from "node:fs/promises";
import path from "node:path";

import { FinishExperience } from "@/components/finish/FinishExperience";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "2026 IBJ HACKATHON — Finale",
  description: "2026 IBJ HACKATHON フィナーレ",
};

const IMAGE_EXTENSIONS = new Set([".avif", ".jpeg", ".jpg", ".png", ".webp"]);

async function getFinishImages() {
  const assetsDirectory = path.join(process.cwd(), "public", "assets");

  try {
    const entries = await readdir(assetsDirectory, { withFileTypes: true });
    const collator = new Intl.Collator("ja", { numeric: true, sensitivity: "base" });

    return entries
      .filter(
        (entry) =>
          entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()),
      )
      .map((entry) => entry.name)
      .sort(collator.compare)
      .map((fileName) => `/assets/${encodeURIComponent(fileName)}`);
  } catch {
    // assets ディレクトリが未作成でも、ロゴだけのフィナーレ画面は表示する。
    return [];
  }
}

export default async function FinishPage() {
  const images = await getFinishImages();

  return <FinishExperience images={images} />;
}
