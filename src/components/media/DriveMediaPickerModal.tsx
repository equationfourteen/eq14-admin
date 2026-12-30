"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  Video,
  X,
} from "lucide-react";
import { adminActions, resolveMediaUrl } from "@/lib/adminStore";
import { cn } from "@/lib/utils";

export interface DriveMediaItem {
  id: string;
  name: string;
  folderPath: string;
  mimeType: string;
  size: number;
  modifiedTime: string;
  webViewLink: string;
  proxyUrl: string;
}

interface DriveMediaPickerModalProps {
  open: boolean;
  title?: string;
  multiple?: boolean;
  mediaKind?: "image" | "video" | "any";
  onClose: () => void;
  onSelectExisting: (items: DriveMediaItem[]) => void;
  onUploadFromComputer: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function DriveMediaPickerDialog({
  title,
  multiple,
  mediaKind,
  onClose,
  onSelectExisting,
  onUploadFromComputer,
}: Omit<DriveMediaPickerModalProps, "open"> & {
  title: string;
  multiple: boolean;
  mediaKind: "image" | "video" | "any";
}) {
  const [files, setFiles] = useState<DriveMediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [folderFilter, setFolderFilter] = useState<string>("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const loadFiles = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError("");
    const res = await adminActions.fetchDriveMediaLibrary(forceRefresh);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || "Could not load existing files from Google Drive.");
      return;
    }
    setFiles(res.files || []);
  }, []);

  useEffect(() => {
    let active = true;
    adminActions
      .fetchDriveMediaLibrary(false)
      .then((res) => {
        if (!active) return;
        setLoading(false);
        if (!res.ok) {
          setError(res.error || "Could not load existing files from Google Drive.");
          return;
        }
        setFiles(res.files || []);
      })
      .catch((err) => {
        if (!active) return;
        setLoading(false);
        setError(err instanceof Error ? err.message : "Network error.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const kindFiltered = useMemo(() => {
    return files.filter((file) => {
      const mime = String(file.mimeType || "").toLowerCase();
      if (mediaKind === "image") return mime.startsWith("image/");
      if (mediaKind === "video") return mime.startsWith("video/");
      return mime.startsWith("image/") || mime.startsWith("video/");
    });
  }, [files, mediaKind]);

  const folders = useMemo(() => {
    const set = new Set<string>();
    for (const f of kindFiltered) {
      const top = String(f.folderPath || "").trim() || "Root";
      set.add(top);
    }
    return ["ALL", ...Array.from(set).sort()];
  }, [kindFiltered]);

  const visibleFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return kindFiltered.filter((file) => {
      const folder = String(file.folderPath || "").trim() || "Root";
      if (folderFilter !== "ALL" && folder !== folderFilter) return false;
      if (!q) return true;
      return file.name.toLowerCase().includes(q) || folder.toLowerCase().includes(q);
    });
  }, [kindFiltered, folderFilter, search]);

  const selectedItems = useMemo(
    () => kindFiltered.filter((f) => selectedIds.includes(f.id)),
    [kindFiltered, selectedIds]
  );

  const handleCardClick = (file: DriveMediaItem) => {
    if (!multiple) {
      onSelectExisting([file]);
      onClose();
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(file.id) ? prev.filter((id) => id !== file.id) : [...prev, file.id]
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-[2px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="adm-card flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--eq-border)] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--eq-accent-soft)] text-[var(--eq-accent)]">
              <HardDrive className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold tracking-tight">{title}</h2>
              <p className="adm-text-muted text-xs">
                Pick an already-stored file from Google Drive, or upload a new one from your computer.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onUploadFromComputer();
              }}
              className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Upload from Computer
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="adm-surface-muted flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border hover:border-[var(--eq-accent)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--eq-border)] px-5 py-3">
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="adm-text-muted pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Drive photos by name or folder..."
              className="adm-surface-muted h-9 w-full rounded-xl border pr-3 pl-8 text-xs focus:border-[var(--eq-accent)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {folders.map((folder) => (
              <button
                key={folder}
                type="button"
                onClick={() => setFolderFilter(folder)}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors",
                  folderFilter === folder
                    ? "border-[var(--eq-accent)] bg-[var(--eq-accent-soft)] text-[var(--eq-accent)]"
                    : "adm-surface-muted adm-text-subtle hover:border-[var(--eq-accent)]"
                )}
              >
                {folder !== "ALL" && <FolderOpen className="h-3 w-3" aria-hidden="true" />}
                {folder === "ALL" ? `All (${kindFiltered.length})` : folder}
              </button>
            ))}

            <button
              type="button"
              onClick={() => void loadFiles(true)}
              disabled={loading}
              title="Refresh Google Drive list"
              className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold hover:border-[var(--eq-accent)] disabled:opacity-50"
            >
              <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading && kindFiltered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--eq-accent)]" aria-hidden="true" />
              <p className="text-xs font-semibold">Loading existing files from Google Drive…</p>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-rose-300/60 bg-rose-50/70 p-8 text-center dark:border-rose-900 dark:bg-rose-950/30">
              <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void loadFiles(true)}
                  className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry Drive
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onUploadFromComputer();
                  }}
                  className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload from Computer instead
                </button>
              </div>
            </div>
          ) : visibleFiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--eq-border)] p-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--eq-accent-soft)] text-[var(--eq-accent)]">
                {mediaKind === "video" ? (
                  <Video className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <ImageIcon className="h-6 w-6" aria-hidden="true" />
                )}
              </span>
              <div>
                <p className="text-sm font-bold">
                  No matching {mediaKind === "video" ? "videos" : "photos"} found in Google Drive
                </p>
                <p className="adm-text-muted mt-1 text-xs">
                  {search
                    ? "Try clearing your search filter or upload a fresh file from your computer."
                    : "Upload a file from your computer — it will also be saved in Drive for reuse."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onUploadFromComputer();
                }}
                className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Upload from Computer
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {visibleFiles.map((file) => {
                const isSelected = selectedIds.includes(file.id);
                const isVideoFile = String(file.mimeType).toLowerCase().startsWith("video/");
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => handleCardClick(file)}
                    className={cn(
                      "group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border text-left transition-all hover:-translate-y-0.5 hover:border-[var(--eq-accent)]",
                      isSelected
                        ? "border-[var(--eq-accent)] ring-2 ring-[var(--eq-accent)]/35"
                        : "border-[var(--eq-border)] bg-[var(--eq-surface-muted)]"
                    )}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900/10">
                      {isVideoFile ? (
                        <video
                          src={resolveMediaUrl(file.proxyUrl)}
                          muted
                          playsInline
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={resolveMediaUrl(file.proxyUrl)}
                          alt={file.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      )}
                      {isSelected && (
                        <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--eq-accent)] text-white shadow">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )}
                      <span className="absolute bottom-1.5 left-1.5 rounded bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {file.folderPath || "Drive"}
                      </span>
                    </div>
                    <div className="space-y-0.5 p-2">
                      <p className="truncate text-[11px] font-semibold" title={file.name}>
                        {file.name}
                      </p>
                      <p className="adm-text-muted text-[10px]">{formatBytes(file.size)}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--eq-border)] px-5 py-3">
          <span className="adm-text-muted text-xs">
            {multiple
              ? selectedItems.length > 0
                ? `${selectedItems.length} photo(s) selected`
                : "Click photo(s) to select from Drive, or upload a new file"
              : "Click any photo to use it right away"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="adm-surface-muted h-9 cursor-pointer rounded-xl border px-3.5 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onUploadFromComputer();
              }}
              className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold hover:border-[var(--eq-accent)]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Upload from Computer
            </button>
            {multiple && selectedItems.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onSelectExisting(selectedItems);
                  onClose();
                }}
                className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Use Selected ({selectedItems.length})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function DriveMediaPickerModal({
  open,
  title = "Select Photo from Google Drive",
  multiple = false,
  mediaKind = "image",
  onClose,
  onSelectExisting,
  onUploadFromComputer,
}: DriveMediaPickerModalProps) {
  if (!open) return null;
  return (
    <DriveMediaPickerDialog
      title={title}
      multiple={multiple}
      mediaKind={mediaKind}
      onClose={onClose}
      onSelectExisting={onSelectExisting}
      onUploadFromComputer={onUploadFromComputer}
    />
  );
}
