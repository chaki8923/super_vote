import "server-only";

import { readdir } from "node:fs/promises";
import path from "node:path";

import { FINISH_PHOTO_BUCKET } from "@/lib/finish-config";
import { getServiceClient } from "@/lib/supabase/admin";

const IMAGE_EXTENSIONS = new Set([".avif", ".jpeg", ".jpg", ".png", ".webp"]);
const collator = new Intl.Collator("ja", { numeric: true, sensitivity: "base" });

/** public/assets 以下とSupabase Storageの写真を、フィルムに出す順で返す。 */
export async function getFinishImages() {
  const [localImages, storedImages] = await Promise.all([
    getLocalFinishImages(),
    getStoredFinishImages(),
  ]);

  return [...new Set([...localImages, ...storedImages])];
}

async function getLocalFinishImages() {
  const assetsDirectory = path.join(process.cwd(), "public", "assets");

  try {
    const relativePaths = await collectImagePaths(assetsDirectory);
    return relativePaths
      .sort(collator.compare)
      .map((relativePath) => `/assets/${encodeUrlPath(relativePath)}`);
  } catch {
    // assets ディレクトリが無くてもStorage側の写真とロゴは表示できる。
    return [];
  }
}

async function collectImagePaths(directory: string, prefix = ""): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const paths = await Promise.all(
    entries.map(async (entry) => {
      const relativePath = prefix ? path.join(prefix, entry.name) : entry.name;

      if (entry.isDirectory()) {
        return collectImagePaths(path.join(directory, entry.name), relativePath);
      }

      if (entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        return [relativePath];
      }

      return [];
    }),
  );

  return paths.flat();
}

async function getStoredFinishImages() {
  const storage = getServiceClient().storage.from(FINISH_PHOTO_BUCKET);
  const { data, error } = await storage.list("", {
    limit: 1000,
    sortBy: { column: "created_at", order: "asc" },
  });

  // マイグレーション適用前のローカル環境でも静的写真は表示し続ける。
  if (error || !data) return [];

  return data
    .filter(
      (item) => item.id !== null && IMAGE_EXTENSIONS.has(path.extname(item.name).toLowerCase()),
    )
    .map((item) => storage.getPublicUrl(item.name).data.publicUrl);
}

function encodeUrlPath(relativePath: string) {
  return relativePath.split(path.sep).map(encodeURIComponent).join("/");
}
