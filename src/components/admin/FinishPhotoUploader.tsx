"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  createFinishPhotoUpload,
  deleteFinishPhoto,
  listFinishPhotos,
  type FinishPhotoItem,
} from "@/app/admin/finish-actions";
import {
  FINISH_PHOTO_ACCEPT,
  FINISH_PHOTO_BUCKET,
  MAX_FINISH_PHOTO_BYTES,
  resolveFinishPhotoMimeType,
} from "@/lib/finish-config";
import { getBrowserClient } from "@/lib/supabase/client";

type UploadStatus = "queued" | "uploading" | "complete" | "error";

type UploadItem = {
  id: string;
  file: File;
  status: UploadStatus;
  error?: string;
};

export function FinishPhotoUploader() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<UploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photos, setPhotos] = useState<FinishPhotoItem[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(true);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [deletingPath, setDeletingPath] = useState<string | null>(null);

  const pendingCount = items.filter(isReadyToUpload).length;
  const completedCount = items.filter((item) => item.status === "complete").length;

  const refreshGallery = useCallback(async () => {
    setGalleryLoading(true);
    setGalleryError(null);

    try {
      const result = await listFinishPhotos();
      if (!result.ok) {
        setGalleryError(result.error);
        return;
      }
      setPhotos(result.data);
    } catch (error) {
      setGalleryError(
        error instanceof Error ? error.message : "写真一覧を取得できませんでした。",
      );
    } finally {
      setGalleryLoading(false);
    }
  }, []);

  useEffect(() => {
    const firstLoad = window.setTimeout(() => void refreshGallery(), 0);
    return () => window.clearTimeout(firstLoad);
  }, [refreshGallery]);

  function addFiles(files: FileList | File[]) {
    const next = Array.from(files).map<UploadItem>((file) => {
      const validationError = validateFile(file);
      return {
        id: crypto.randomUUID(),
        file,
        status: validationError ? "error" : "queued",
        error: validationError,
      };
    });

    setItems((current) => [...current, ...next]);
  }

  function patchItem(id: string, patch: Partial<UploadItem>) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  async function uploadAll() {
    const targets = items.filter(isReadyToUpload);
    if (targets.length === 0) return;

    setUploading(true);
    let uploadedAny = false;
    try {
      const storage = getBrowserClient().storage.from(FINISH_PHOTO_BUCKET);

      for (const item of targets) {
        patchItem(item.id, { status: "uploading", error: undefined });
        const contentType = resolveFinishPhotoMimeType(item.file.type, item.file.name);

        if (!contentType) {
          patchItem(item.id, {
            status: "error",
            error: "画像形式を判定できませんでした。",
          });
          continue;
        }

        try {
          const ticket = await createFinishPhotoUpload({
            contentType,
            size: item.file.size,
          });

          if (!ticket.ok) {
            patchItem(item.id, { status: "error", error: ticket.error });
            continue;
          }

          const { error } = await storage.uploadToSignedUrl(
            ticket.data.path,
            ticket.data.token,
            item.file,
            {
              cacheControl: "31536000",
              contentType,
            },
          );

          if (error) {
            patchItem(item.id, { status: "error", error: error.message });
            continue;
          }

          patchItem(item.id, { status: "complete", error: undefined });
          uploadedAny = true;
        } catch (error) {
          patchItem(item.id, {
            status: "error",
            error: error instanceof Error ? error.message : "アップロードに失敗しました。",
          });
        }
      }

      if (uploadedAny) await refreshGallery();
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(photo: FinishPhotoItem) {
    const confirmed = window.confirm(
      "この写真をフィナーレから完全に削除します。取り消せません。よろしいですか？",
    );
    if (!confirmed) return;

    setDeletingPath(photo.path);
    setGalleryError(null);

    try {
      const result = await deleteFinishPhoto(photo.path);
      if (!result.ok) {
        setGalleryError(result.error);
        return;
      }
      setPhotos((current) => current.filter((item) => item.path !== photo.path));
    } catch (error) {
      setGalleryError(error instanceof Error ? error.message : "写真を削除できませんでした。");
    } finally {
      setDeletingPath(null);
    }
  }

  return (
    <section className="glass overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/8 px-5 py-4">
        <div>
          <p className="font-[family-name:var(--font-display)] text-[9px] tracking-[0.32em] text-neon-cyan/55">
            FINALE ARCHIVE
          </p>
          <h2 className="mt-1 text-sm font-bold">フィナーレ写真</h2>
          <p className="mt-1 text-xs leading-relaxed text-white/45">
            当日の写真を追加します。投影画面を再読み込みするとフィルムに反映されます。
          </p>
        </div>
        <Link
          href="/finish"
          target="_blank"
          className="rounded-lg border border-neon-cyan/25 px-3 py-2 text-[11px] font-bold text-neon-cyan/80 transition hover:border-neon-cyan/55 hover:bg-neon-cyan/8 hover:text-neon-cyan"
        >
          画面を確認 ↗
        </Link>
      </div>

      <div className="p-5">
        <input
          ref={inputRef}
          type="file"
          accept={FINISH_PHOTO_ACCEPT}
          multiple
          className="sr-only"
          onChange={(event) => {
            if (event.target.files) addFiles(event.target.files);
            event.target.value = "";
          }}
        />

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragEnter={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={(event) => {
            event.preventDefault();
            if (event.currentTarget === event.target) setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            addFiles(event.dataTransfer.files);
          }}
          className={`group relative flex w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed px-4 py-7 text-center transition ${
            dragging
              ? "border-neon-cyan bg-neon-cyan/12"
              : "border-white/15 bg-black/20 hover:border-neon-cyan/45 hover:bg-neon-cyan/5"
          }`}
        >
          <span
            className="mb-3 grid h-9 w-12 place-items-center border border-neon-cyan/35 bg-neon-cyan/8 text-[9px] tracking-[0.2em] text-neon-cyan transition group-hover:shadow-[0_0_20px_rgba(34,211,238,0.16)]"
            aria-hidden="true"
          >
            + IMG
          </span>
          <span className="text-xs font-bold text-white/75">
            写真を選ぶ、またはここへドロップ
          </span>
          <span className="mt-1 text-[10px] text-white/35">
            JPEG / PNG / WebP / AVIF　1枚15MBまで　複数選択可
          </span>
        </button>

        {items.length > 0 && (
          <div className="mt-4">
            <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-lg border border-white/7 bg-black/20 px-3 py-2"
                >
                  <StatusMark status={item.status} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs text-white/75">{item.file.name}</p>
                    <p
                      className={`mt-0.5 truncate text-[10px] ${
                        item.error ? "text-rose-300" : "text-white/30"
                      }`}
                    >
                      {item.error ?? formatBytes(item.file.size)}
                    </p>
                  </div>
                  {item.status !== "uploading" && item.status !== "complete" && (
                    <button
                      type="button"
                      onClick={() =>
                        setItems((current) => current.filter((candidate) => candidate.id !== item.id))
                      }
                      className="text-[10px] text-white/30 transition hover:text-white/70"
                    >
                      外す
                    </button>
                  )}
                </li>
              ))}
            </ul>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[10px] text-white/40">
                {completedCount > 0 && `${completedCount}枚 完了`}
                {completedCount > 0 && pendingCount > 0 && " / "}
                {pendingCount > 0 && `${pendingCount}枚 待機中`}
              </p>
              <div className="flex gap-2">
                {completedCount > 0 && !uploading && (
                  <button
                    type="button"
                    onClick={() =>
                      setItems((current) => current.filter((item) => item.status !== "complete"))
                    }
                    className="rounded-lg border border-white/10 px-3 py-2 text-[11px] text-white/45 transition hover:text-white/75"
                  >
                    完了を閉じる
                  </button>
                )}
                <button
                  type="button"
                  disabled={uploading || pendingCount === 0}
                  onClick={uploadAll}
                  className="rounded-lg border border-neon-cyan/50 bg-neon-cyan/15 px-4 py-2 text-xs font-bold text-neon-cyan transition hover:bg-neon-cyan/25 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  {uploading ? "アップロード中…" : `${pendingCount}枚を追加`}
                </button>
              </div>
            </div>

            {completedCount > 0 && !uploading && (
              <p className="mt-3 rounded-lg border border-emerald-400/20 bg-emerald-400/8 px-3 py-2 text-[11px] text-emerald-300">
                写真を保存しました。開いているフィナーレ画面を再読み込みしてください。
              </p>
            )}
          </div>
        )}

        <div className="mt-5 border-t border-white/8 pt-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-bold text-white/70">アップロード済み</h3>
              <p className="mt-0.5 text-[10px] text-white/35">
                {galleryLoading ? "読み込み中…" : `${photos.length}枚`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshGallery()}
              disabled={galleryLoading || deletingPath !== null}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[10px] text-white/45 transition hover:border-white/20 hover:text-white/75 disabled:opacity-35"
            >
              一覧を更新
            </button>
          </div>

          {galleryError && (
            <p className="mb-3 rounded-lg border border-rose-400/20 bg-rose-400/8 px-3 py-2 text-[11px] text-rose-300">
              {galleryError}
            </p>
          )}

          {galleryLoading ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="写真を読み込み中">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="aspect-4/3 animate-pulse rounded-lg bg-white/5"
                />
              ))}
            </div>
          ) : photos.length > 0 ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photos.map((photo, index) => {
                const deleting = deletingPath === photo.path;
                return (
                  <li
                    key={photo.path}
                    className="group relative aspect-4/3 overflow-hidden rounded-lg border border-white/10 bg-black/35"
                  >
                    <Image
                      src={photo.publicUrl}
                      alt={`アップロード済みのフィナーレ写真 ${photos.length - index}`}
                      fill
                      sizes="(max-width: 640px) 30vw, 170px"
                      className={`object-cover transition ${deleting ? "opacity-25" : "group-hover:scale-[1.03]"}`}
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/90 to-transparent px-2 pb-1.5 pt-6">
                      <span className="font-[family-name:var(--font-display)] text-[8px] tracking-widest text-white/45">
                        FRAME {String(photos.length - index).padStart(2, "0")}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDelete(photo)}
                        disabled={deletingPath !== null}
                        className="rounded border border-rose-300/35 bg-black/60 px-2 py-1 text-[9px] font-bold text-rose-200 transition hover:border-rose-300/70 hover:bg-rose-400/20 disabled:opacity-40"
                      >
                        {deleting ? "削除中…" : "削除"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-white/10 px-3 py-5 text-center text-[11px] text-white/30">
              アップロード済みの写真はありません
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function StatusMark({ status }: { status: UploadStatus }) {
  const style =
    status === "complete"
      ? "border-emerald-300/40 bg-emerald-300/10 text-emerald-300"
      : status === "error"
        ? "border-rose-300/40 bg-rose-300/10 text-rose-300"
        : "border-neon-cyan/30 bg-neon-cyan/8 text-neon-cyan";

  return (
    <span
      className={`grid size-6 shrink-0 place-items-center rounded-full border text-[10px] ${style} ${
        status === "uploading" ? "animate-pulse" : ""
      }`}
      aria-label={statusLabel(status)}
    >
      {status === "complete" ? "✓" : status === "error" ? "!" : status === "uploading" ? "↑" : "+"}
    </span>
  );
}

function statusLabel(status: UploadStatus) {
  if (status === "complete") return "アップロード完了";
  if (status === "error") return "エラー";
  if (status === "uploading") return "アップロード中";
  return "アップロード待ち";
}

function validateFile(file: File) {
  if (!resolveFinishPhotoMimeType(file.type, file.name)) {
    return "JPEG、PNG、WebP、AVIFの画像を選んでください。";
  }
  if (file.size <= 0) return "空のファイルは追加できません。";
  if (file.size > MAX_FINISH_PHOTO_BYTES) return "1枚のサイズを15MB以下にしてください。";
  return undefined;
}

function isReadyToUpload(item: UploadItem) {
  return (
    item.status === "queued" ||
    (item.status === "error" && validateFile(item.file) === undefined)
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
