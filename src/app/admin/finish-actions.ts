"use server";

import { revalidatePath } from "next/cache";

import {
  extensionForFinishPhoto,
  FINISH_PHOTO_BUCKET,
  isFinishPhotoMimeType,
  MAX_FINISH_PHOTO_BYTES,
} from "@/lib/finish-config";
import { requireAdmin } from "@/lib/admin-auth";
import { getServiceClient } from "@/lib/supabase/admin";
import type { ActionResult } from "@/lib/types";

type FinishPhotoUploadRequest = {
  contentType: string;
  size: number;
};

type FinishPhotoUploadTicket = {
  path: string;
  token: string;
};

export type FinishPhotoItem = {
  path: string;
  publicUrl: string;
};

const FINISH_PHOTO_PATH_PATTERN = /^[^/\\]{1,255}\.(?:avif|jpe?g|png|webp)$/i;

/** 管理者だけに、1ファイル・2時間有効のStorageアップロード権限を発行する。 */
export async function createFinishPhotoUpload(
  request: FinishPhotoUploadRequest,
): Promise<ActionResult<FinishPhotoUploadTicket>> {
  await requireAdmin();

  if (!isFinishPhotoMimeType(request.contentType)) {
    return {
      ok: false,
      error: "JPEG、PNG、WebP、AVIFの画像を選んでください。",
    };
  }

  if (!Number.isSafeInteger(request.size) || request.size <= 0) {
    return { ok: false, error: "空のファイルはアップロードできません。" };
  }

  if (request.size > MAX_FINISH_PHOTO_BYTES) {
    return { ok: false, error: "1枚のサイズを15MB以下にしてください。" };
  }

  const extension = extensionForFinishPhoto(request.contentType);
  const objectPath = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const { data, error } = await getServiceClient()
    .storage
    .from(FINISH_PHOTO_BUCKET)
    .createSignedUploadUrl(objectPath);

  if (error || !data) {
    return {
      ok: false,
      error: `アップロードの準備に失敗しました: ${error?.message ?? "保存先を確認してください"}`,
    };
  }

  return {
    ok: true,
    data: { path: data.path, token: data.token },
  };
}

/** 管理画面の削除UIに、Storageへアップロード済みの写真だけを返す。 */
export async function listFinishPhotos(): Promise<ActionResult<FinishPhotoItem[]>> {
  await requireAdmin();

  const storage = getServiceClient().storage.from(FINISH_PHOTO_BUCKET);
  const { data, error } = await storage.list("", {
    limit: 1000,
    sortBy: { column: "created_at", order: "desc" },
  });

  if (error || !data) {
    return {
      ok: false,
      error: `写真一覧を取得できませんでした: ${error?.message ?? "保存先を確認してください"}`,
    };
  }

  const photos = data
    .filter((item) => item.id !== null && FINISH_PHOTO_PATH_PATTERN.test(item.name))
    .map((item) => ({
      path: item.name,
      publicUrl: storage.getPublicUrl(item.name).data.publicUrl,
    }));

  return { ok: true, data: photos };
}

/** 管理者が選択した1枚をStorageから完全に削除する。 */
export async function deleteFinishPhoto(path: string): Promise<ActionResult> {
  await requireAdmin();

  if (!FINISH_PHOTO_PATH_PATTERN.test(path)) {
    return { ok: false, error: "削除対象のファイル名が不正です。" };
  }

  const { data, error } = await getServiceClient()
    .storage
    .from(FINISH_PHOTO_BUCKET)
    .remove([path]);

  if (error) {
    return { ok: false, error: `写真を削除できませんでした: ${error.message}` };
  }

  if (!data.some((item) => item.name === path)) {
    return { ok: false, error: "写真が見つかりませんでした。一覧を更新してください。" };
  }

  revalidatePath("/finish");
  return { ok: true, data: undefined };
}
