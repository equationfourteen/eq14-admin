"use client";

import React, { useMemo, useState } from "react";
import { Briefcase, Mail, Trash2 } from "lucide-react";
import { adminActions, useAdminState, usePermission } from "@/lib/adminStore";
import { downloadCsv, formatShortDate } from "@/lib/utils";
import type { InquiryStatus, TrainingInquiryRecord } from "@/types/admin";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DetailDrawer } from "@/components/ui/DetailDrawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { TriageToolbar } from "@/components/ui/TriageToolbar";

const STATUS_OPTIONS: InquiryStatus[] = [
  "New",
  "In Review",
  "Proposal Sent",
  "Confirmed",
  "Archived",
];

export default function TrainingInquiriesPage() {
  const { trainingInquiries } = useAdminState();
  const canWrite = usePermission("inquiries:write");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trainingInquiries.filter((item) => {
      if (statusFilter !== "All" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.company.toLowerCase().includes(q) ||
        item.fullName.toLowerCase().includes(q) ||
        item.trainingRequired.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [trainingInquiries, query, statusFilter]);

  const selected: TrainingInquiryRecord | null =
    trainingInquiries.find((i) => i.id === selectedId) ?? null;

  const openDetail = (item: TrainingInquiryRecord) => {
    setSelectedId(item.id);
    setDraftNote(item.notes);
  };

  const handleExport = () => {
    downloadCsv(
      "eq14-training-inquiries.csv",
      ["ID", "Company", "Contact", "Email", "Phone", "Training", "Mode", "Expected Date", "Status"],
      filtered.map((r) => [
        r.id,
        r.company,
        r.fullName,
        r.email,
        r.phone,
        r.trainingRequired,
        r.trainingMode,
        r.expectedDate,
        r.status,
      ])
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TriageToolbar
        query={query}
        onQueryChange={setQuery}
        searchPlaceholder="Search company, contact, track, or ID..."
        statuses={STATUS_OPTIONS}
        activeStatus={statusFilter}
        onStatusChange={setStatusFilter}
        resultCount={filtered.length}
        onExport={handleExport}
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No training inquiries found"
          description="Corporate training requirements submitted on the public website will appear here in real time from Google Sheets."
        />
      ) : (
        <>
          <div className="adm-card hidden overflow-x-auto rounded-2xl border md:block">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead className="adm-surface-muted adm-text-subtle border-b border-[var(--eq-border)] text-[11px] font-bold tracking-wider uppercase">
                <tr>
                  <th className="px-4 py-3.5">ID &amp; Date</th>
                  <th className="px-4 py-3.5">Organization</th>
                  <th className="px-4 py-3.5">Training Scope</th>
                  <th className="px-4 py-3.5">Mode</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--eq-border)]">
                {filtered.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-sky-500/5">
                    <td className="px-4 py-3.5">
                      <span className="font-mono-num block text-xs font-bold">{item.id}</span>
                      <span className="adm-text-subtle text-[11px]">
                        {formatShortDate(item.createdAt)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold">{item.company}</p>
                      <p className="adm-text-subtle text-xs">
                        {item.fullName} · {item.designation}
                      </p>
                    </td>
                    <td className="max-w-xs px-4 py-3.5">
                      <p className="truncate font-medium">{item.trainingRequired}</p>
                      <p className="adm-text-subtle truncate text-xs">
                        {item.employees} staff · {item.duration}
                      </p>
                    </td>
                    <td className="adm-text-muted px-4 py-3.5 text-xs font-semibold">
                      {item.trainingMode}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(item)}
                        className="adm-surface-muted cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:border-[#0369A1] hover:text-[#0369A1]"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openDetail(item)}
                className="adm-card w-full cursor-pointer rounded-2xl border p-4 text-left transition-colors hover:border-[#0369A1]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num adm-text-subtle text-xs font-bold">{item.id}</span>
                  <StatusBadge status={item.status} />
                </div>
                <p className="mt-1.5 text-sm font-bold">{item.company}</p>
                <p className="adm-text-muted mt-0.5 text-xs">{item.trainingRequired}</p>
                <div className="adm-text-subtle mt-3 flex items-center justify-between border-t border-[var(--eq-border)] pt-2.5 text-[11px]">
                  <span>{item.fullName}</span>
                  <span>
                    {item.trainingMode} · {formatShortDate(item.createdAt)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      <DetailDrawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected?.company ?? ""}
        subtitle={selected ? `Training Inquiry · ${selected.id}` : undefined}
      >
        {selected && (
          <div className="space-y-6">
            {canWrite ? (
              <div>
                <label
                  htmlFor="training-status-select"
                  className="adm-text-subtle block text-xs font-semibold tracking-wider uppercase"
                >
                  Pipeline Status
                </label>
                <select
                  id="training-status-select"
                  value={selected.status}
                  onChange={(e) =>
                    adminActions.updateTrainingInquiry(selected.id, {
                      status: e.target.value as InquiryStatus,
                    })
                  }
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm font-semibold"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <p className="adm-surface-muted adm-text-subtle rounded-xl border p-3 text-xs">
                Read-only access — ask a Super Admin for manage permission.
              </p>
            )}

            <dl className="adm-surface-muted grid grid-cols-1 gap-3 rounded-2xl border p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Contact</dt>
                <dd className="mt-0.5 font-medium">
                  {selected.fullName} ({selected.designation})
                </dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Email</dt>
                <dd className="mt-0.5 font-medium">{selected.email}</dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Phone</dt>
                <dd className="mt-0.5 font-medium">{selected.phone}</dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Industry / Size</dt>
                <dd className="mt-0.5 font-medium">
                  {selected.industry} · {selected.employees}
                </dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Expected Start</dt>
                <dd className="mt-0.5 font-medium">
                  {selected.expectedDate} ({selected.duration})
                </dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Mode / Location</dt>
                <dd className="mt-0.5 font-medium">
                  {selected.trainingMode} · {selected.location || "Flexible"}
                </dd>
              </div>
            </dl>

            <div className="space-y-3">
              <div>
                <h3 className="adm-text-subtle text-xs font-semibold tracking-wider uppercase">
                  Topics / Skills Required
                </h3>
                <p className="adm-surface-muted mt-1 rounded-xl border p-3.5 text-sm">
                  {selected.topics}
                </p>
              </div>
              {selected.message && (
                <div>
                  <h3 className="adm-text-subtle text-xs font-semibold tracking-wider uppercase">
                    Brief Notes
                  </h3>
                  <p className="adm-surface-muted mt-1 rounded-xl border p-3.5 text-sm">
                    {selected.message}
                  </p>
                </div>
              )}
            </div>

            {canWrite && (
              <div>
                <label
                  htmlFor="training-internal-note"
                  className="adm-text-subtle block text-xs font-semibold tracking-wider uppercase"
                >
                  Internal Team Note
                </label>
                <textarea
                  id="training-internal-note"
                  rows={3}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Record TNA follow-up, assigned facilitator, or quote status..."
                  className="adm-surface-muted mt-1.5 w-full rounded-xl border p-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    adminActions.updateTrainingInquiry(selected.id, { notes: draftNote })
                  }
                  className="adm-btn-primary mt-2 inline-flex h-10 cursor-pointer items-center justify-center rounded-xl px-4 text-xs font-semibold"
                >
                  Save Note
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--eq-border)] pt-4">
              <a
                href={`mailto:${selected.email}?subject=${encodeURIComponent(
                  `EQ14 Corporate Training · ${selected.company}`
                )}`}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#0369A1] bg-sky-500/10 px-4 text-xs font-semibold text-[#0369A1] hover:bg-sky-500/20"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>Reply by Email</span>
              </a>

              {canWrite && (
                <button
                  type="button"
                  onClick={() => {
                    adminActions.deleteTrainingInquiry(selected.id);
                    setSelectedId(null);
                  }}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/30 px-3.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
