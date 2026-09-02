export const FINISH_PHOTO_BUCKET = "finish-photos";
export const MAX_FINISH_PHOTO_BYTES = 15 * 1024 * 1024;

export const FINISH_PHOTO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;

export type FinishPhotoMimeType = (typeof FINISH_PHOTO_MIME_TYPES)[number];

export const FINISH_PHOTO_ACCEPT = FINISH_PHOTO_MIME_TYPES.join(",");

const EXTENSION_BY_MIME: Record<FinishPhotoMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const MIME_BY_EXTENSION: Record<string, FinishPhotoMimeType> = {
  avif: "image/avif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export function isFinishPhotoMimeType(value: string): value is FinishPhotoMimeType {
  return FINISH_PHOTO_MIME_TYPES.some((mimeType) => mimeType === value);
}

export function extensionForFinishPhoto(mimeType: FinishPhotoMimeType) {
  return EXTENSION_BY_MIME[mimeType];
}

/** OSがMIMEを渡さない場合だけ、末尾の拡張子から画像形式を補完する。 */
export function resolveFinishPhotoMimeType(contentType: string, fileName: string) {
  if (isFinishPhotoMimeType(contentType)) return contentType;

  const extension = fileName.split(".").pop()?.toLowerCase();
  return extension ? MIME_BY_EXTENSION[extension] : undefined;
}
