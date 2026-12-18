"use client";

import React, { useMemo, useState } from "react";
import { Mail, MessageSquare, Phone, Trash2 } from "lucide-react";
import { adminActions, useAdminState, usePermission } from "@/lib/adminStore";
import { downloadCsv, formatShortDate } from "@/lib/utils";
import type { GeneralInquiryRecord, GeneralInquiryStatus } from "@/types/admin";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DetailDrawer } from "@/components/ui/DetailDrawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { TriageToolbar } from "@/components/ui/TriageToolbar";

const STATUS_OPTIONS: GeneralInquiryStatus[] = ["New", "Replied", "Archived"];

export default function ContactMessagesPage() {
  const { generalInquiries } = useAdminState();
  const canWrite = usePermission("messages:write");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return generalInquiries.filter((item) => {
      if (statusFilter !== "All" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [generalInquiries, query, statusFilter]);

  const selected: GeneralInquiryRecord | null =
    generalInquiries.find((i) => i.id === selectedId) ?? null;

  const openDetail = (item: GeneralInquiryRecord) => {
    setSelectedId(item.id);
    setDraftNote(item.notes);
  };

  const handleExport = () => {
    downloadCsv(
      "eq14-contact-messages.csv",
      ["ID", "Name", "Number", "Email", "Message", "Status", "Date"],
      filtered.map((r) => [
        r.id,
        r.fullName,
        r.phone,
        r.email,
        r.message,
        r.status,
        r.createdAt,
      ])
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TriageToolbar
        query={query}
        onQueryChange={setQuery}
        searchPlaceholder="Search name, number, email, message, or ID..."
        statuses={STATUS_OPTIONS}
        activeStatus={statusFilter}
        onStatusChange={setStatusFilter}
        resultCount={filtered.length}
        onExport={handleExport}
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No contact messages found"
          description="Submissions from the website Contact form (Name, Number, Email, Message) will appear here from Google Sheets."
        />
      ) : (
        <>
          <div className="adm-card hidden overflow-x-auto rounded-2xl border md:block">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead className="adm-surface-muted adm-text-subtle border-b border-[var(--eq-border)] text-[11px] font-bold tracking-wider uppercase">
                <tr>
                  <th className="px-4 py-3.5">ID &amp; Date</th>
                  <th className="px-4 py-3.5">Name</th>
                  <th className="px-4 py-3.5">Number &amp; Email</th>
                  <th className="px-4 py-3.5">Message</th>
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
                    <td className="px-4 py-3.5 font-semibold">{item.fullName}</td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-medium">{item.phone}</p>
                      <p className="adm-text-subtle text-xs">{item.email}</p>
                    </td>
                    <td className="max-w-xs px-4 py-3.5">
                      <p className="truncate text-xs">{item.message}</p>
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
                  <span className="font-mono-num adm-text-subtle text-xs font-bold">
                    {item.id}
                  </span>
                  <StatusBadge status={item.status} />
                </div>
                <p className="mt-1.5 text-sm font-bold">{item.fullName}</p>
                <p className="adm-text-muted mt-0.5 text-xs">
                  {item.phone} · {item.email}
                </p>
                <p className="adm-text-subtle mt-2 line-clamp-2 text-xs">{item.message}</p>
                <p className="adm-text-subtle mt-2.5 text-right text-[11px]">
                  {formatShortDate(item.createdAt)}
                </p>
              </button>
            ))}
          </div>
        </>
      )}

      <DetailDrawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected?.fullName ?? ""}
        subtitle={selected ? `Contact Message · ${selected.id}` : undefined}
      >
        {selected && (
          <div className="space-y-6">
            {canWrite ? (
              <div>
                <label
                  htmlFor="general-status-select"
                  className="adm-text-subtle block text-xs font-semibold tracking-wider uppercase"
                >
                  Status
                </label>
                <select
                  id="general-status-select"
                  value={selected.status}
                  onChange={(e) =>
                    adminActions.updateGeneralInquiry(selected.id, {
                      status: e.target.value as GeneralInquiryStatus,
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
                <dt className="adm-text-subtle font-semibold uppercase">Name</dt>
                <dd className="mt-0.5 font-medium">{selected.fullName}</dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Number</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-medium">
                  <Phone className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
                  <a href={`tel:${selected.phone}`} className="hover:underline">
                    {selected.phone}
                  </a>
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="adm-text-subtle font-semibold uppercase">Email</dt>
                <dd className="mt-0.5 font-medium">{selected.email}</dd>
              </div>
            </dl>

            <div>
              <h3 className="adm-text-subtle text-xs font-semibold tracking-wider uppercase">
                Message
              </h3>
              <p className="adm-surface-muted mt-1 rounded-xl border p-3.5 text-sm">
                {selected.message}
              </p>
            </div>

            {canWrite && (
              <div>
                <label
                  htmlFor="general-internal-note"
                  className="adm-text-subtle block text-xs font-semibold tracking-wider uppercase"
                >
                  Internal Note
                </label>
                <textarea
                  id="general-internal-note"
                  rows={3}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Record follow-up details..."
                  className="adm-surface-muted mt-1.5 w-full rounded-xl border p-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    adminActions.updateGeneralInquiry(selected.id, { notes: draftNote })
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
                  `Re: EQ14 Contact · ${selected.fullName}`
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
                    adminActions.deleteGeneralInquiry(selected.id);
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
