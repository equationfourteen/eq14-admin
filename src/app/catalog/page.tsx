"use client";

import React, { useMemo, useState } from "react";
import { Layers, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { adminActions, useAdminState, usePermission } from "@/lib/adminStore";
import { cn } from "@/lib/utils";
import type { CatalogItem, CatalogStatus } from "@/types/admin";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DetailDrawer } from "@/components/ui/DetailDrawer";
import { EmptyState } from "@/components/ui/EmptyState";

interface CatalogDraft {
  division: CatalogItem["division"];
  code: string;
  title: string;
  trackOrCategory: string;
  formatOrScope: string;
  summary: string;
  status: CatalogStatus;
  featured: boolean;
}

const EMPTY_DRAFT: CatalogDraft = {
  division: "Corporate Training",
  code: "01",
  title: "",
  trackOrCategory: "Executive Track",
  formatOrScope: "Blended · Custom Scope",
  summary: "",
  status: "Active",
  featured: false,
};

export default function CatalogPage() {
  const { catalog } = useAdminState();
  const canWrite = usePermission("catalog:write");
  const [divisionTab, setDivisionTab] = useState<
    "All" | "Corporate Training" | "Corporate Canvas"
  >("All");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CatalogDraft>(EMPTY_DRAFT);

  const filtered = useMemo(() => {
    if (divisionTab === "All") return catalog;
    return catalog.filter((item) => item.division === divisionTab);
  }, [catalog, divisionTab]);

  const openCreate = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setDrawerOpen(true);
  };

  const openEdit = (item: CatalogItem) => {
    setEditingId(item.id);
    setDraft({
      division: item.division,
      code: item.code,
      title: item.title,
      trackOrCategory: item.trackOrCategory,
      formatOrScope: item.formatOrScope,
      summary: item.summary,
      status: item.status,
      featured: item.featured,
    });
    setDrawerOpen(true);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim() || !draft.summary.trim()) return;

    const clean = {
      division: draft.division,
      code: draft.code.trim() || "01",
      title: draft.title.trim(),
      trackOrCategory: draft.trackOrCategory.trim() || "Program",
      formatOrScope: draft.formatOrScope.trim() || "Custom",
      summary: draft.summary.trim(),
      status: draft.status,
      featured: draft.featured,
    };

    if (editingId) {
      adminActions.updateCatalogItem(editingId, clean);
    } else {
      adminActions.addCatalogItem(clean);
    }
    setDrawerOpen(false);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="adm-card flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(["All", "Corporate Training", "Corporate Canvas"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setDivisionTab(tab)}
              aria-pressed={divisionTab === tab}
              className={cn(
                "min-h-[38px] cursor-pointer rounded-xl border px-3.5 text-xs font-semibold transition-all",
                divisionTab === tab
                  ? "adm-pill-active"
                  : "adm-surface-muted adm-text-muted hover:border-[var(--eq-accent)]"
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={openCreate}
            className="adm-btn-primary inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold"
          >
            <Plus className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
            <span>Add Program / Canvas</span>
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No published catalog items in Google Sheets yet"
          description="Create your first Corporate Training track or Corporate Canvas framework to publish it directly onto the live public website."
          action={
            canWrite ? (
              <button
                type="button"
                onClick={openCreate}
                className="adm-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold"
              >
                <Plus className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
                <span>Add First Offering</span>
              </button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="adm-card adm-card-interactive flex flex-col justify-between rounded-2xl border p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num rounded-md bg-[#FFCA20] px-2 py-0.5 text-[11px] font-bold text-[#0F172A]">
                      {item.code}
                    </span>
                    <span className="adm-text-subtle text-[11px] font-semibold tracking-wide uppercase">
                      {item.division}
                    </span>
                  </div>
                  {canWrite && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={item.featured ? "Remove featured star" : "Mark as featured"}
                        onClick={() =>
                          adminActions.updateCatalogItem(item.id, { featured: !item.featured })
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

                <h2 className="mt-3 text-base font-bold">{item.title}</h2>
                <p className="adm-accent-text mt-1 text-xs font-semibold">
                  {item.trackOrCategory} · {item.formatOrScope}
                </p>
                <p className="adm-text-muted mt-2.5 text-xs leading-relaxed">{item.summary}</p>
              </div>

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-[var(--eq-border)] pt-3.5">
                <StatusBadge status={item.status} />
                {canWrite && (
                  <select
                    aria-label={`Status for ${item.title}`}
                    value={item.status}
                    onChange={(e) =>
                      adminActions.updateCatalogItem(item.id, {
                        status: e.target.value as CatalogStatus,
                      })
                    }
                    className="adm-surface-muted h-8 rounded-lg border px-2.5 text-xs font-semibold"
                  >
                    <option value="Active">Active</option>
                    <option value="Draft">Draft</option>
                    <option value="Paused">Paused</option>
                  </select>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? "Edit Catalog Offering" : "Add Catalog Offering"}
        subtitle="Synced with Google Sheets & Frontend Live Offerings"
      >
        {canWrite ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cat-division" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Division
                </label>
                <select
                  id="cat-division"
                  value={draft.division}
                  onChange={(e) =>
                    setDraft({ ...draft, division: e.target.value as CatalogItem["division"] })
                  }
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
                >
                  <option value="Corporate Training">Corporate Training</option>
                  <option value="Corporate Canvas">Corporate Canvas</option>
                </select>
              </div>
              <div>
                <label htmlFor="cat-status" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Publish Status
                </label>
                <select
                  id="cat-status"
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({ ...draft, status: e.target.value as CatalogStatus })
                  }
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
                >
                  <option value="Active">Active (Live on Website)</option>
                  <option value="Draft">Draft</option>
                  <option value="Paused">Paused</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="cat-code" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Code
                </label>
                <input
                  id="cat-code"
                  type="text"
                  value={draft.code}
                  onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
                />
              </div>
              <div className="col-span-2">
                <label htmlFor="cat-track" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Track / Category
                </label>
                <input
                  id="cat-track"
                  type="text"
                  value={draft.trackOrCategory}
                  onChange={(e) => setDraft({ ...draft, trackOrCategory: e.target.value })}
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cat-title" className="adm-text-subtle block text-xs font-semibold uppercase">
                Program / Canvas Title
              </label>
              <input
                id="cat-title"
                type="text"
                required
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="e.g., Executive Negotiation Intensive"
                className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="cat-format" className="adm-text-subtle block text-xs font-semibold uppercase">
                Format / Scope
              </label>
              <input
                id="cat-format"
                type="text"
                value={draft.formatOrScope}
                onChange={(e) => setDraft({ ...draft, formatOrScope: e.target.value })}
                className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="cat-summary" className="adm-text-subtle block text-xs font-semibold uppercase">
                Summary
              </label>
              <textarea
                id="cat-summary"
                required
                rows={3}
                value={draft.summary}
                onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                placeholder="Short outcome-focused description..."
                className="adm-surface-muted mt-1.5 w-full rounded-xl border p-3 text-sm"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={draft.featured}
                onChange={(e) => setDraft({ ...draft, featured: e.target.checked })}
                className="h-4 w-4 rounded"
              />
              <span>Highlight as featured offering on website</span>
            </label>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                className="adm-btn-primary inline-flex h-11 flex-1 cursor-pointer items-center justify-center rounded-xl px-4 text-sm font-semibold"
              >
                {editingId ? "Save Changes" : "Publish Offering"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    adminActions.deleteCatalogItem(editingId);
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
