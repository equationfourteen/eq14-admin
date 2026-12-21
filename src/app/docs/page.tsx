"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Newspaper,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  adminActions,
  resolveMediaUrl,
  useAdminState,
  usePermission,
} from "@/lib/adminStore";
import { cn } from "@/lib/utils";
import type { DocsCategory, DocsItem, DocsStatus } from "@/types/admin";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DetailDrawer } from "@/components/ui/DetailDrawer";
import { EmptyState } from "@/components/ui/EmptyState";

interface DocsDraft {
  category: DocsCategory;
  slug: string;
  title: string;
  summary: string;
  content: string;
  author: string;
  tag: string;
  coverImageUrl: string;
  publishedDate: string;
  status: DocsStatus;
  featured: boolean;
  showInUpdates: boolean;
}

function createEmptyDraft(): DocsDraft {
  return {
    category: "Article",
    slug: "",
    title: "",
    summary: "",
    content: "",
    author: "EQ14 Editorial Desk",
    tag: "Leadership & Growth",
    coverImageUrl: "",
    publishedDate: new Date().toISOString().slice(0, 10),
    status: "Published",
    featured: false,
    showInUpdates: true,
  };
}

const CATEGORIES: Array<"All" | DocsCategory> = [
  "All",
  "Article",
  "Blog",
  "News",
  "Achievement",
  "Update",
];

const CATEGORY_META: Record<
  DocsCategory,
  { icon: React.ComponentType<{ className?: string }>; badge: string }
> = {
  Article: {
    icon: FileText,
    badge: "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:text-sky-300",
  },
  Blog: {
    icon: BookOpen,
    badge: "bg-teal-500/12 text-teal-700 border-teal-500/25 dark:text-teal-300",
  },
  News: {
    icon: Newspaper,
    badge: "bg-indigo-500/12 text-indigo-700 border-indigo-500/25 dark:text-indigo-300",
  },
  Achievement: {
    icon: Award,
    badge: "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300",
  },
  Update: {
    icon: ImageIcon,
    badge: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:text-emerald-300",
  },
};

export default function DocsManagementPage() {
  const { docs } = useAdminState();
  const canWrite = usePermission("docs:write");

  const [categoryTab, setCategoryTab] = useState<"All" | DocsCategory>("All");
  const [statusFilter, setStatusFilter] = useState<"All" | DocsStatus>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DocsDraft>(createEmptyDraft);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const countsByCategory = useMemo(() => {
    const map: Record<string, number> = { All: docs.length };
    for (const cat of ["Article", "Blog", "News", "Achievement", "Update"]) map[cat] = 0;
    for (const item of docs) {
      map[item.category] = (map[item.category] ?? 0) + 1;
    }
    return map;
  }, [docs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return docs.filter((item) => {
      if (categoryTab !== "All" && item.category !== categoryTab) return false;
      if (statusFilter !== "All" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q)
      );
    });
  }, [docs, categoryTab, statusFilter, searchQuery]);

  const openCreate = () => {
    setEditingId(null);
    setDraft(createEmptyDraft());
    setUploadError("");
    setDrawerOpen(true);
  };

  const openEdit = (item: DocsItem) => {
    setEditingId(item.id);
    setDraft({
      category: item.category,
      slug: item.slug,
      title: item.title,
      summary: item.summary,
      content: item.content,
      author: item.author,
      tag: item.tag,
      coverImageUrl: item.coverImageUrl,
      publishedDate: item.publishedDate || new Date().toISOString().slice(0, 10),
      status: item.status,
      featured: item.featured,
      showInUpdates: item.showInUpdates !== false,
    });
    setUploadError("");
    setDrawerOpen(true);
  };

  const handleCoverUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploadError("");
    setUploadingCover(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        setUploadError("Could not read selected file.");
        setUploadingCover(false);
        return;
      }
      const res = await adminActions.uploadDocsMedia({
        fileName: file.name,
        mimeType: file.type || "image/jpeg",
        dataBase64: result,
      });
      setUploadingCover(false);
      if (!res.ok || !res.mediaUrl) {
        setUploadError(res.error || "Drive upload failed.");
        return;
      }
      setDraft((prev) => ({ ...prev, coverImageUrl: res.mediaUrl || "" }));
    };
    reader.onerror = () => {
      setUploadError("Failed to read image file.");
      setUploadingCover(false);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim()) return;
    const isImageUpdate = draft.category === "Update";
    if (isImageUpdate) {
      if (!draft.coverImageUrl.trim() && !draft.summary.trim() && !draft.content.trim()) {
        setUploadError("Upload an image or enter a short caption for this image update.");
        return;
      }
    } else if (!draft.summary.trim() || !draft.content.trim()) {
      return;
    }

    const clean = {
      category: draft.category,
      slug: draft.slug.trim(),
      title: draft.title.trim(),
      summary: draft.summary.trim(),
      content: draft.content.trim(),
      author: draft.author.trim() || "EQ14 Editorial Desk",
      tag: draft.tag.trim(),
      coverImageUrl: draft.coverImageUrl.trim(),
      publishedDate: draft.publishedDate || new Date().toISOString().slice(0, 10),
      status: draft.status,
      featured: draft.featured,
      showInUpdates: draft.showInUpdates,
    };

    if (editingId) {
      adminActions.updateDocsItem(editingId, clean);
    } else {
      adminActions.addDocsItem(clean);
    }
    setDrawerOpen(false);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="adm-card flex flex-col gap-3 rounded-2xl border p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setCategoryTab(tab)}
                aria-pressed={categoryTab === tab}
                className={cn(
                  "min-h-[38px] cursor-pointer rounded-xl border px-3.5 text-xs font-semibold transition-all",
                  categoryTab === tab
                    ? "adm-pill-active"
                    : "adm-surface-muted adm-text-muted hover:border-[var(--eq-accent)]"
                )}
              >
                {tab}{" "}
                <span className="font-mono-num ml-1 opacity-75">
                  ({countsByCategory[tab] ?? 0})
                </span>
              </button>
            ))}
          </div>

          {canWrite && (
            <button
              type="button"
              onClick={openCreate}
              className="adm-btn-primary inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold"
            >
              <Plus className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
              <span>Publish New Doc</span>
            </button>
          )}
        </div>

        <div className="flex flex-col gap-2.5 border-t border-[var(--eq-border)] pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              aria-hidden="true"
              className="adm-text-subtle pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search articles, blogs, news, achievements..."
              aria-label="Search docs"
              className="adm-surface-muted h-9 w-full rounded-xl border pr-3 pl-9 text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="adm-text-subtle text-[11px] font-semibold uppercase">Status:</span>
            {(["All", "Published", "Draft", "Archived"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                aria-pressed={statusFilter === st}
                className={cn(
                  "cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all",
                  statusFilter === st
                    ? "adm-pill-active"
                    : "adm-surface-muted adm-text-muted hover:border-[var(--eq-accent)]"
                )}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={
            docs.length === 0
              ? "No Docs published in Google Sheets yet"
              : "No Docs match your active filters"
          }
          description="Publish articles, blogs, company news, and milestone achievements directly to your live /docs page."
          action={
            canWrite ? (
              <button
                type="button"
                onClick={openCreate}
                className="adm-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold"
              >
                <Plus className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
                <span>Create First Post</span>
              </button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const catMeta = CATEGORY_META[item.category] ?? CATEGORY_META.Article;
            const CatIcon = catMeta.icon;
            const coverSrc = resolveMediaUrl(item.coverImageUrl);
            return (
              <article
                key={item.id}
                className="adm-card adm-card-interactive flex flex-col justify-between overflow-hidden rounded-2xl border"
              >
                <div>
                  {coverSrc && (
                    <div className="relative h-36 w-full overflow-hidden border-b border-[var(--eq-border)] bg-slate-900/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverSrc}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}

                  <div className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                          catMeta.badge
                        )}
                      >
                        <CatIcon className="h-3 w-3" aria-hidden="true" />
                        <span>{item.category}</span>
                      </span>

                      {canWrite && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={item.featured ? "Remove featured star" : "Mark as featured"}
                            onClick={() =>
                              adminActions.updateDocsItem(item.id, { featured: !item.featured })
                            }
                            className={cn(
                              "cursor-pointer rounded-lg p-1.5 transition-colors",
                              item.featured
                                ? "text-amber-500 hover:bg-amber-500/10"
                                : "adm-text-subtle hover:bg-slate-500/10"
                            )}
                          >
                            <Star
                              aria-hidden="true"
                              className="h-4 w-4"
                              fill={item.featured ? "currentColor" : "none"}
                            />
                          </button>
                          <button
                            type="button"
                            aria-label={`Edit ${item.title}`}
                            onClick={() => openEdit(item)}
                            className="adm-text-subtle cursor-pointer rounded-lg p-1.5 transition-colors hover:bg-slate-500/10 hover:text-[var(--eq-accent)]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>

                    <h2 className="mt-3 line-clamp-2 text-base font-bold">{item.title}</h2>
                    <p className="adm-text-subtle mt-1 text-[11px] font-medium">
                      {item.publishedDate || "Recent"} · {item.author}
                      {item.tag ? ` · ${item.tag}` : ""}
                    </p>
                    <p className="adm-text-muted mt-2.5 line-clamp-3 text-xs leading-relaxed">
                      {item.summary}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--eq-border)] px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={item.status} />
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() =>
                          adminActions.updateDocsItem(item.id, {
                            showInUpdates: item.showInUpdates === false,
                          })
                        }
                        title="Toggle visibility in Homepage Who We Are updates ticker"
                        className={cn(
                          "cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] font-semibold transition-colors",
                          item.showInUpdates !== false
                            ? "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300"
                            : "adm-surface-muted adm-text-subtle"
                        )}
                      >
                        {item.showInUpdates !== false ? "Home Ticker On" : "Ticker Off"}
                      </button>
                    )}
                  </div>
                  {canWrite && (
                    <select
                      aria-label={`Status for ${item.title}`}
                      value={item.status}
                      onChange={(e) =>
                        adminActions.updateDocsItem(item.id, {
                          status: e.target.value as DocsStatus,
                        })
                      }
                      className="adm-surface-muted h-8 rounded-lg border px-2.5 text-xs font-semibold"
                    >
                      <option value="Published">Published</option>
                      <option value="Draft">Draft</option>
                      <option value="Archived">Archived</option>
                    </select>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? "Edit Doc Publication" : "Publish to Docs"}
        subtitle="Saved to Google Sheets (docs_items) & streamed live to /docs"
      >
        {canWrite ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="doc-category" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Category
                </label>
                <select
                  id="doc-category"
                  value={draft.category}
                  onChange={(e) =>
                    setDraft({ ...draft, category: e.target.value as DocsCategory })
                  }
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
                >
                  <option value="Article">Article</option>
                  <option value="Blog">Blog</option>
                  <option value="News">News</option>
                  <option value="Achievement">Achievement</option>
                  <option value="Update">Update (Image / Poster)</option>
                </select>
              </div>
              <div>
                <label htmlFor="doc-status" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Visibility
                </label>
                <select
                  id="doc-status"
                  value={draft.status}
                  onChange={(e) => setDraft({ ...draft, status: e.target.value as DocsStatus })}
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
                >
                  <option value="Published">Published (Live on /docs)</option>
                  <option value="Draft">Draft (Hidden)</option>
                  <option value="Archived">Archived</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="doc-title" className="adm-text-subtle block text-xs font-semibold uppercase">
                Headline / Title
              </label>
              <input
                id="doc-title"
                type="text"
                required
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="e.g., How CXO Teams Operationalize Strategy Execution"
                className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="doc-tag" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Topic / Tag
                </label>
                <input
                  id="doc-tag"
                  type="text"
                  value={draft.tag}
                  onChange={(e) => setDraft({ ...draft, tag: e.target.value })}
                  placeholder="Leadership, Recognition, AI..."
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="doc-date" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Published Date
                </label>
                <input
                  id="doc-date"
                  type="date"
                  value={draft.publishedDate}
                  onChange={(e) => setDraft({ ...draft, publishedDate: e.target.value })}
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="doc-author" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Author / Source
                </label>
                <input
                  id="doc-author"
                  type="text"
                  value={draft.author}
                  onChange={(e) => setDraft({ ...draft, author: e.target.value })}
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="doc-slug" className="adm-text-subtle block text-xs font-semibold uppercase">
                  URL Slug (Optional)
                </label>
                <input
                  id="doc-slug"
                  type="text"
                  value={draft.slug}
                  onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                  placeholder="auto-generated-from-title"
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="doc-cover" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Cover Image (Drive Upload or URL)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--eq-border)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--eq-accent)] disabled:opacity-50"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{uploadingCover ? "Uploading..." : "Upload to Drive"}</span>
                </button>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="doc-cover"
                  type="text"
                  value={draft.coverImageUrl}
                  onChange={(e) => setDraft({ ...draft, coverImageUrl: e.target.value })}
                  placeholder="https://... or uploaded Google Drive image path"
                  className="adm-surface-muted h-10 flex-1 rounded-xl border px-3 text-xs"
                />
                {draft.coverImageUrl && (
                  <button
                    type="button"
                    aria-label="Clear cover image"
                    onClick={() => setDraft({ ...draft, coverImageUrl: "" })}
                    className="adm-surface-muted inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              {uploadError && (
                <p className="mt-1 text-xs font-medium text-rose-500">{uploadError}</p>
              )}
              {draft.coverImageUrl && (
                <div className="mt-2 overflow-hidden rounded-xl border border-[var(--eq-border)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolveMediaUrl(draft.coverImageUrl)}
                    alt="Cover preview"
                    className="h-28 w-full object-cover"
                  />
                </div>
              )}
            </div>

            <div>
              <label htmlFor="doc-summary" className="adm-text-subtle block text-xs font-semibold uppercase">
                Short Summary / Excerpt {draft.category === "Update" ? "(Optional)" : ""}
              </label>
              <textarea
                id="doc-summary"
                required={draft.category !== "Update"}
                rows={2}
                value={draft.summary}
                onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                placeholder={
                  draft.category === "Update"
                    ? "Optional short caption for this image update..."
                    : "One- or two-sentence summary shown on the Docs feed card..."
                }
                className="adm-surface-muted mt-1.5 w-full rounded-xl border p-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="doc-content" className="adm-text-subtle block text-xs font-semibold uppercase">
                Full Write-up / Body {draft.category === "Update" ? "(Optional)" : ""}
              </label>
              <textarea
                id="doc-content"
                required={draft.category !== "Update"}
                rows={draft.category === "Update" ? 4 : 7}
                value={draft.content}
                onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                placeholder={
                  draft.category === "Update"
                    ? "Optional extra details alongside the image..."
                    : "Write the full article, blog post, news update, or achievement details. Blank lines create paragraphs; lines starting with ## render as subheadings and - as bullet points."
                }
                className="adm-surface-muted mt-1.5 w-full rounded-xl border p-3 text-sm leading-relaxed"
              />
            </div>

            <div className="space-y-2.5">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={draft.featured}
                  onChange={(e) => setDraft({ ...draft, featured: e.target.checked })}
                  className="h-4 w-4 rounded"
                />
                <span>Pin as Featured on the Docs page</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={draft.showInUpdates}
                  onChange={(e) => setDraft({ ...draft, showInUpdates: e.target.checked })}
                  className="h-4 w-4 rounded"
                />
                <span>Show in &ldquo;Who We Are&rdquo; homepage updates ticker</span>
              </label>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                className="adm-btn-primary inline-flex h-11 flex-1 cursor-pointer items-center justify-center rounded-xl px-4 text-sm font-semibold"
              >
                {editingId ? "Save Changes" : "Publish Doc"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    adminActions.deleteDocsItem(editingId);
                    setDrawerOpen(false);
                  }}
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 px-4 text-xs font-semibold text-rose-600 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </form>
        ) : (
          <p className="adm-surface-muted adm-text-subtle rounded-xl border p-4 text-center text-xs">
            Read-only access — ask a Super Admin for manage permission.
          </p>
        )}
      </DetailDrawer>
    </div>
  );
}
