"use server";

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
