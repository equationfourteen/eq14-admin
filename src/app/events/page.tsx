"use client";

import React, { useMemo, useState } from "react";
import { CalendarDays, Mail, Trash2 } from "lucide-react";
import { adminActions, useAdminState, usePermission } from "@/lib/adminStore";
import { downloadCsv, formatShortDate } from "@/lib/utils";
import type { EventInquiryRecord, EventStatus } from "@/types/admin";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DetailDrawer } from "@/components/ui/DetailDrawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { TriageToolbar } from "@/components/ui/TriageToolbar";

const EVENT_STATUS_OPTIONS: EventStatus[] = [
  "New",
  "Scoping",
  "Venue Hold",
  "Confirmed",
  "Archived",
];

export default function EventRequestsPage() {
  const { eventInquiries } = useAdminState();
  const canWrite = usePermission("events:write");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return eventInquiries.filter((item) => {
      if (statusFilter !== "All" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.company.toLowerCase().includes(q) ||
        item.eventType.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [eventInquiries, query, statusFilter]);

  const selected: EventInquiryRecord | null =
    eventInquiries.find((i) => i.id === selectedId) ?? null;

  const openDetail = (item: EventInquiryRecord) => {
    setSelectedId(item.id);
    setDraftNote(item.notes);
  };

  const handleExport = () => {
    downloadCsv(
      "eq14-event-requests.csv",
      ["ID", "Company", "Contact", "Event Type", "Attendees", "Location", "Date", "Budget", "Status"],
      filtered.map((r) => [
        r.id,
        r.company,
        r.fullName,
        r.eventType,
        r.attendees,
        r.location,
        r.preferredDate,
        r.budgetRange,
        r.status,
      ])
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TriageToolbar
        query={query}
        onQueryChange={setQuery}
        searchPlaceholder="Search company, event type, city, or ID..."
        statuses={EVENT_STATUS_OPTIONS}
        activeStatus={statusFilter}
        onStatusChange={setStatusFilter}
        resultCount={filtered.length}
        onExport={handleExport}
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No event requests found"
          description="Corporate Canvas event and retreat inquiries submitted online will appear here from Google Sheets."
        />
      ) : (
        <>
          <div className="adm-card hidden overflow-x-auto rounded-2xl border md:block">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead className="adm-surface-muted adm-text-subtle border-b border-[var(--eq-border)] text-[11px] font-bold tracking-wider uppercase">
                <tr>
                  <th className="px-4 py-3.5">ID &amp; Date</th>
                  <th className="px-4 py-3.5">Organization</th>
                  <th className="px-4 py-3.5">Event Type &amp; Venue</th>
                  <th className="px-4 py-3.5">Attendees</th>
                  <th className="px-4 py-3.5">Budget</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--eq-border)]">
                {filtered.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-teal-500/5">
                    <td className="px-4 py-3.5">
                      <span className="font-mono-num block text-xs font-bold">{item.id}</span>
                      <span className="adm-text-subtle text-[11px]">
                        {formatShortDate(item.createdAt)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold">{item.company}</p>
                      <p className="adm-text-subtle text-xs">{item.fullName}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium">{item.eventType}</p>
                      <p className="adm-text-subtle text-xs">
                        {item.location} · {item.preferredDate}
                      </p>
                    </td>
                    <td className="adm-text-muted px-4 py-3.5 text-xs font-semibold">
                      {item.attendees}
                    </td>
                    <td className="adm-text-muted px-4 py-3.5 text-xs font-semibold">
                      {item.budgetRange || "TBD"}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(item)}
                        className="adm-surface-muted cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:border-[#087F82] hover:text-[#087F82]"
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
                className="adm-card w-full cursor-pointer rounded-2xl border p-4 text-left"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-num adm-text-subtle text-xs font-bold">{item.id}</span>
                  <StatusBadge status={item.status} />
                </div>
                <p className="mt-1.5 text-sm font-bold">{item.company}</p>
                <p className="adm-text-muted mt-0.5 text-xs">
                  {item.eventType} · {item.location}
                </p>
                <div className="adm-text-subtle mt-3 flex items-center justify-between border-t border-[var(--eq-border)] pt-2.5 text-[11px]">
                  <span>{item.attendees} guests</span>
                  <span>{item.budgetRange || "Budget TBD"}</span>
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
        subtitle={selected ? `Corporate Canvas Event · ${selected.id}` : undefined}
      >
        {selected && (
          <div className="space-y-6">
            {canWrite ? (
              <div>
                <label
                  htmlFor="event-status-select"
                  className="adm-text-subtle block text-xs font-semibold tracking-wider uppercase"
                >
                  Event Status
                </label>
                <select
                  id="event-status-select"
                  value={selected.status}
                  onChange={(e) =>
                    adminActions.updateEventInquiry(selected.id, {
                      status: e.target.value as EventStatus,
                    })
                  }
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm font-semibold"
                >
                  {EVENT_STATUS_OPTIONS.map((opt) => (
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
                  {selected.fullName} ({selected.designation || "Organizer"})
                </dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Email &amp; Phone</dt>
                <dd className="mt-0.5 font-medium">
                  {selected.email} · {selected.phone}
                </dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Event Format</dt>
                <dd className="mt-0.5 font-medium">{selected.eventType}</dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Location &amp; Date</dt>
                <dd className="mt-0.5 font-medium">
                  {selected.location} · {selected.preferredDate}
                </dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Attendees &amp; Duration</dt>
                <dd className="mt-0.5 font-medium">
                  {selected.attendees} · {selected.duration || "TBD"}
                </dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Estimated Budget</dt>
                <dd className="mt-0.5 font-medium">{selected.budgetRange || "To be discussed"}</dd>
              </div>
            </dl>

            <div>
              <h3 className="adm-text-subtle text-xs font-semibold tracking-wider uppercase">
                Event Brief
              </h3>
              <p className="adm-surface-muted mt-1 rounded-xl border p-3.5 text-sm leading-relaxed">
                {selected.message}
              </p>
            </div>

            {canWrite && (
              <div>
                <label
                  htmlFor="event-internal-note"
                  className="adm-text-subtle block text-xs font-semibold tracking-wider uppercase"
                >
                  Production &amp; Venue Note
                </label>
                <textarea
                  id="event-internal-note"
                  rows={3}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Venue shortlist, hospitality lead, AV vendor notes..."
                  className="adm-surface-muted mt-1.5 w-full rounded-xl border p-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    adminActions.updateEventInquiry(selected.id, { notes: draftNote })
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
                  `EQ14 Corporate Canvas · ${selected.eventType} (${selected.company})`
                )}`}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#087F82] bg-teal-500/10 px-4 text-xs font-semibold text-[#087F82] hover:bg-teal-500/20"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>Reply by Email</span>
              </a>

              {canWrite && (
                <button
                  type="button"
                  onClick={() => {
                    adminActions.deleteEventInquiry(selected.id);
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
