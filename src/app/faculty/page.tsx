"use client";

import React, { useMemo, useState } from "react";
import { ExternalLink, FileText, Mail, Trash2, Users } from "lucide-react";
import { adminActions, useAdminState, usePermission } from "@/lib/adminStore";
import { downloadCsv, formatShortDate } from "@/lib/utils";
import type { FacultyStatus, ResourcePersonRecord } from "@/types/admin";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DetailDrawer } from "@/components/ui/DetailDrawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { TriageToolbar } from "@/components/ui/TriageToolbar";

const FACULTY_STATUS_OPTIONS: FacultyStatus[] = [
  "Pending Review",
  "Shortlisted",
  "Interviewed",
  "Onboarded",
  "Declined",
];

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export default function ResourceNetworkPage() {
  const { resourceApplications } = useAdminState();
  const canWrite = usePermission("faculty:write");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resourceApplications.filter((item) => {
      if (statusFilter !== "All" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.expertise.toLowerCase().includes(q) ||
        item.currentLocation.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [resourceApplications, query, statusFilter]);

  const selected: ResourcePersonRecord | null =
    resourceApplications.find((i) => i.id === selectedId) ?? null;

  const openDetail = (item: ResourcePersonRecord) => {
    setSelectedId(item.id);
    setDraftNote(item.notes);
  };

  const handleExport = () => {
    downloadCsv(
      "eq14-resource-network.csv",
      ["ID", "Name", "Email", "Mobile", "Role", "Experience", "Expertise", "Mode", "Status"],
      filtered.map((r) => [
        r.id,
        r.fullName,
        r.email,
        r.mobile,
        r.engagementType,
        r.totalExperience,
        r.expertise,
        r.trainingMode,
        r.status,
      ])
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TriageToolbar
        query={query}
        onQueryChange={setQuery}
        searchPlaceholder="Search trainer name, expertise, city..."
        statuses={FACULTY_STATUS_OPTIONS}
        activeStatus={statusFilter}
        onStatusChange={setStatusFilter}
        resultCount={filtered.length}
        onExport={handleExport}
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No resource applications found"
          description="Trainers, consultants, and guest faculty applying via Apply as Resource Person will appear here from Google Sheets."
        />
      ) : (
        <>
          <div className="adm-card hidden overflow-x-auto rounded-2xl border md:block">
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead className="adm-surface-muted adm-text-subtle border-b border-[var(--eq-border)] text-[11px] font-bold tracking-wider uppercase">
                <tr>
                  <th className="px-4 py-3.5">Applicant</th>
                  <th className="px-4 py-3.5">Role &amp; Mode</th>
                  <th className="px-4 py-3.5">Expertise</th>
                  <th className="px-4 py-3.5">Experience</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--eq-border)]">
                {filtered.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-sky-500/5">
                    <td className="px-4 py-3.5">
                      <p className="font-semibold">{item.fullName}</p>
                      <p className="adm-text-subtle text-xs">
                        {item.currentDesignation} · {item.currentLocation}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-semibold">{item.engagementType}</p>
                      <p className="adm-text-subtle">{item.trainingMode}</p>
                    </td>
                    <td className="max-w-xs px-4 py-3.5">
                      <p className="truncate text-sm">{item.expertise}</p>
                      <p className="adm-text-subtle truncate text-xs">{item.industries}</p>
                    </td>
                    <td className="adm-text-muted px-4 py-3.5 text-xs font-semibold">
                      {item.totalExperience}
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
                        Review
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
                <p className="mt-1.5 text-sm font-bold">{item.fullName}</p>
                <p className="adm-text-muted mt-0.5 text-xs">{item.expertise}</p>
                <div className="adm-text-subtle mt-3 flex items-center justify-between border-t border-[var(--eq-border)] pt-2.5 text-[11px]">
                  <span>
                    {item.engagementType} · {item.totalExperience}
                  </span>
                  <span>{formatShortDate(item.createdAt)}</span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      <DetailDrawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected?.fullName ?? ""}
        subtitle={selected ? `${selected.engagementType} Application · ${selected.id}` : undefined}
      >
        {selected && (
          <div className="space-y-6">
            {canWrite ? (
              <div>
                <label
                  htmlFor="faculty-status-select"
                  className="adm-text-subtle block text-xs font-semibold tracking-wider uppercase"
                >
                  Vetting Status
                </label>
                <select
                  id="faculty-status-select"
                  value={selected.status}
                  onChange={(e) =>
                    adminActions.updateFacultyApplication(selected.id, {
                      status: e.target.value as FacultyStatus,
                    })
                  }
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm font-semibold"
                >
                  {FACULTY_STATUS_OPTIONS.map((opt) => (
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
                <dt className="adm-text-subtle font-semibold uppercase">Current Role</dt>
                <dd className="mt-0.5 font-medium">
                  {selected.currentDesignation} ({selected.currentOrganization || "Independent"})
                </dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Email &amp; Mobile</dt>
                <dd className="mt-0.5 font-medium">
                  {selected.email} · {selected.mobile}
                </dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Experience</dt>
                <dd className="mt-0.5 font-medium">
                  {selected.totalExperience} ({selected.trainingExperience || "N/A"})
                </dd>
              </div>
              <div>
                <dt className="adm-text-subtle font-semibold uppercase">Availability &amp; Mode</dt>
                <dd className="mt-0.5 font-medium">
                  {selected.availability} · {selected.trainingMode}
                </dd>
              </div>
            </dl>

            <div className="space-y-3">
              <div>
                <h3 className="adm-text-subtle text-xs font-semibold tracking-wider uppercase">
                  Topics Deliverable
                </h3>
                <p className="adm-surface-muted mt-1 rounded-xl border p-3.5 text-sm">
                  {selected.topics}
                </p>
              </div>
              <div>
                <h3 className="adm-text-subtle text-xs font-semibold tracking-wider uppercase">
                  Professional Bio
                </h3>
                <p className="adm-surface-muted mt-1 rounded-xl border p-3.5 text-sm leading-relaxed">
                  {selected.bio}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="adm-surface-muted inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium">
                  <FileText className="adm-text-subtle h-3.5 w-3.5" aria-hidden="true" />
                  <span>{selected.resumeFileName}</span>
                </span>
                {selected.linkedin && isSafeHttpUrl(selected.linkedin) && (
                  <a
                    href={selected.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="adm-surface-muted inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold text-[#0369A1] hover:border-[#0369A1]"
                  >
                    <span>LinkedIn Profile</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            {canWrite && (
              <div>
                <label
                  htmlFor="faculty-internal-note"
                  className="adm-text-subtle block text-xs font-semibold tracking-wider uppercase"
                >
                  Vetting Note
                </label>
                <textarea
                  id="faculty-internal-note"
                  rows={3}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Demo session feedback, cohort fit, fee band..."
                  className="adm-surface-muted mt-1.5 w-full rounded-xl border p-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    adminActions.updateFacultyApplication(selected.id, { notes: draftNote })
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
                  `EQ14 Resource Network · ${selected.fullName}`
                )}`}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#0369A1] bg-sky-500/10 px-4 text-xs font-semibold text-[#0369A1] hover:bg-sky-500/20"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>Invite to Interview</span>
              </a>

              {canWrite && (
                <button
                  type="button"
                  onClick={() => {
                    adminActions.deleteFacultyApplication(selected.id);
                    setSelectedId(null);
                  }}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/30 px-3.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
