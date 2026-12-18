"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  Clock,
  Globe,
  Laptop,
  Mail,
  MapPin,
  Phone,
  Smartphone,
  Trash2,
  UserCheck,
} from "lucide-react";
import { adminActions, useAdminState, usePermission } from "@/lib/adminStore";
import { downloadCsv, formatShortDate } from "@/lib/utils";
import type { VisitorSessionRecord } from "@/types/admin";
import { DetailDrawer } from "@/components/ui/DetailDrawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { TriageToolbar } from "@/components/ui/TriageToolbar";

const FILTER_OPTIONS = ["Identified Leads", "Anonymous", "Mobile", "Desktop"] as const;

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

export default function VisitorsPage() {
  const { visitorLogs } = useAdminState();
  const canWrite = usePermission("visitors:write");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visitorLogs.filter((v) => {
      if (statusFilter === "Identified Leads" && !v.leadEmail && !v.leadName) return false;
      if (statusFilter === "Anonymous" && (v.leadEmail || v.leadName)) return false;
      if (statusFilter === "Mobile" && v.deviceType !== "Mobile") return false;
      if (statusFilter === "Desktop" && v.deviceType !== "Desktop") return false;

      if (!q) return true;
      return (
        v.ipAddress.toLowerCase().includes(q) ||
        v.city.toLowerCase().includes(q) ||
        v.country.toLowerCase().includes(q) ||
        v.browser.toLowerCase().includes(q) ||
        v.os.toLowerCase().includes(q) ||
        v.landingPage.toLowerCase().includes(q) ||
        v.lastPage.toLowerCase().includes(q) ||
        v.leadName.toLowerCase().includes(q) ||
        v.leadEmail.toLowerCase().includes(q) ||
        v.leadCompany.toLowerCase().includes(q)
      );
    });
  }, [visitorLogs, query, statusFilter]);

  const metrics = useMemo(() => {
    const total = visitorLogs.length;
    const identified = visitorLogs.filter((v) => Boolean(v.leadEmail || v.leadName)).length;
    const totalPageViews = visitorLogs.reduce((acc, v) => acc + v.pageCount, 0);
    const totalSeconds = visitorLogs.reduce((acc, v) => acc + v.totalTimeSeconds, 0);
    const avgSeconds = total > 0 ? Math.round(totalSeconds / total) : 0;
    return { total, identified, totalPageViews, avgSeconds };
  }, [visitorLogs]);

  const selected: VisitorSessionRecord | null =
    visitorLogs.find((v) => v.sessionId === selectedSessionId) ?? null;

  const handleExport = () => {
    downloadCsv(
      "eq14-visitor-logs.csv",
      [
        "Session ID",
        "IP Address",
        "Location",
        "Device",
        "Browser",
        "OS",
        "Referrer",
        "Landing Page",
        "Last Page",
        "Page Views",
        "Time Spent (s)",
        "Lead Name",
        "Lead Email",
        "Lead Phone",
        "Company",
        "Last Seen",
      ],
      filtered.map((v) => [
        v.sessionId,
        v.ipAddress,
        [v.city, v.country].filter(Boolean).join(", ") || "—",
        v.deviceType,
        v.browser,
        v.os,
        v.referrer || "Direct",
        v.landingPage,
        v.lastPage,
        String(v.pageCount),
        String(v.totalTimeSeconds),
        v.leadName,
        v.leadEmail,
        v.leadPhone,
        v.leadCompany,
        v.lastSeenAt,
      ])
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="adm-card relative overflow-hidden rounded-2xl border p-4">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[var(--eq-accent)] to-sky-400" />
          <p className="adm-text-subtle text-[11px] font-semibold tracking-wider uppercase">
            Tracked Sessions
          </p>
          <p className="font-mono-num mt-1.5 text-2xl font-bold">{metrics.total}</p>
        </div>
        <div className="adm-card relative overflow-hidden rounded-2xl border p-4">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400" />
          <p className="adm-text-subtle text-[11px] font-semibold tracking-wider uppercase">
            Identified Leads
          </p>
          <p className="font-mono-num adm-accent-text mt-1.5 text-2xl font-bold">
            {metrics.identified}
          </p>
        </div>
        <div className="adm-card relative overflow-hidden rounded-2xl border p-4">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 to-cyan-400" />
          <p className="adm-text-subtle text-[11px] font-semibold tracking-wider uppercase">
            Total Page Views
          </p>
          <p className="font-mono-num mt-1.5 text-2xl font-bold">{metrics.totalPageViews}</p>
        </div>
        <div className="adm-card relative overflow-hidden rounded-2xl border p-4">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 to-orange-400" />
          <p className="adm-text-subtle text-[11px] font-semibold tracking-wider uppercase">
            Avg. Session Time
          </p>
          <p className="font-mono-num mt-1.5 text-2xl font-bold">
            {formatDuration(metrics.avgSeconds)}
          </p>
        </div>
      </div>

      <TriageToolbar
        query={query}
        onQueryChange={setQuery}
        searchPlaceholder="Search IP, city, browser, page path, or lead name/email..."
        statuses={FILTER_OPTIONS}
        activeStatus={statusFilter}
        onStatusChange={setStatusFilter}
        resultCount={filtered.length}
        onExport={handleExport}
      />

      {canWrite && visitorLogs.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              adminActions.clearVisitorLogs();
              setSelectedSessionId(null);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear All Visitor Logs</span>
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No visitor activity recorded yet"
          description="Live page visits, time spent, IP addresses, and form-linked visitor profiles from the public website will appear here automatically."
        />
      ) : (
        <>
          <div className="adm-card hidden overflow-x-auto rounded-2xl border md:block">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="adm-surface-muted adm-text-subtle border-b text-[11px] font-semibold tracking-wider uppercase">
                  <th className="px-5 py-3.5">Visitor / Lead</th>
                  <th className="px-4 py-3.5">IP &amp; Location</th>
                  <th className="px-4 py-3.5">Device &amp; Browser</th>
                  <th className="px-4 py-3.5">Pages &amp; Referrer</th>
                  <th className="px-4 py-3.5">Time Spent</th>
                  <th className="px-5 py-3.5 text-right">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--eq-border)]">
                {filtered.map((item) => {
                  const isIdentified = Boolean(item.leadEmail || item.leadName);
                  const locationText =
                    [item.city, item.country].filter(Boolean).join(", ") || "Unknown";

                  return (
                    <tr
                      key={item.sessionId}
                      onClick={() => setSelectedSessionId(item.sessionId)}
                      className="cursor-pointer transition-colors hover:bg-[var(--eq-surface-muted)]"
                    >
                      <td className="px-5 py-4">
                        {isIdentified ? (
                          <div>
                            <div className="flex items-center gap-1.5">
                              <UserCheck
                                className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                                aria-hidden="true"
                              />
                              <span className="font-semibold">{item.leadName}</span>
                              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                {item.leadType || "Lead"}
                              </span>
                            </div>
                            <p className="adm-text-muted mt-0.5 text-xs">
                              {item.leadCompany || item.leadEmail}
                            </p>
                          </div>
                        ) : (
                          <div>
                            <p className="font-semibold">Anonymous Visitor</p>
                            <p className="font-mono-num adm-text-subtle mt-0.5 text-[11px]">
                              {item.sessionId.slice(0, 18)}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-mono-num text-xs font-semibold">{item.ipAddress}</p>
                        <p className="adm-text-muted mt-0.5 flex items-center gap-1 text-xs">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{locationText}</span>
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="flex items-center gap-1.5 text-xs font-medium">
                          {item.deviceType === "Mobile" ? (
                            <Smartphone className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
                          ) : (
                            <Laptop className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
                          )}
                          <span>
                            {item.deviceType} · {item.browser || "Unknown"}
                          </span>
                        </p>
                        <p className="adm-text-subtle mt-0.5 text-[11px]">{item.os || "—"}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-mono-num text-xs font-semibold">
                          {item.pageCount} {item.pageCount === 1 ? "page" : "pages"} ·{" "}
                          <span className="font-normal">{item.lastPage}</span>
                        </p>
                        <p className="adm-text-subtle mt-0.5 max-w-[210px] truncate text-[11px]">
                          Ref: {item.referrer || "Direct"}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <span className="font-mono-num inline-flex items-center gap-1 rounded-full bg-sky-500/12 px-2.5 py-1 text-xs font-semibold text-[#0369A1]">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {formatDuration(item.totalTimeSeconds)}
                        </span>
                      </td>
                      <td className="adm-text-muted px-5 py-4 text-right text-xs">
                        {formatShortDate(item.lastSeenAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {filtered.map((item) => {
              const isIdentified = Boolean(item.leadEmail || item.leadName);
              const locationText =
                [item.city, item.country].filter(Boolean).join(", ") || "Unknown";

              return (
                <button
                  key={item.sessionId}
                  type="button"
                  onClick={() => setSelectedSessionId(item.sessionId)}
                  className="adm-card w-full cursor-pointer rounded-2xl border p-4 text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {isIdentified ? item.leadName : "Anonymous Visitor"}
                      </p>
                      <p className="font-mono-num adm-text-muted mt-0.5 text-xs">
                        {item.ipAddress} · {locationText}
                      </p>
                    </div>
                    <span className="font-mono-num shrink-0 rounded-full bg-sky-500/12 px-2.5 py-1 text-[11px] font-semibold text-[#0369A1]">
                      {formatDuration(item.totalTimeSeconds)}
                    </span>
                  </div>
                  <div className="adm-text-subtle mt-2.5 flex items-center justify-between text-xs">
                    <span>
                      {item.deviceType} · {item.browser} · {item.pageCount} pages
                    </span>
                    <span>{formatShortDate(item.lastSeenAt)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      <DetailDrawer
        open={Boolean(selected)}
        onClose={() => setSelectedSessionId(null)}
        title={selected?.leadName ? `${selected.leadName} (${selected.leadType})` : "Visitor Session"}
        subtitle={selected ? `${selected.ipAddress} · ${selected.sessionId}` : undefined}
      >
        {selected && (
          <div className="space-y-6 text-sm">
            {(selected.leadEmail || selected.leadName) && (
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Identified Form Submission ({selected.leadId || selected.leadType})
                </p>
                <div className="mt-2.5 space-y-1.5 text-xs">
                  <p className="font-semibold text-[var(--eq-ink)]">
                    {selected.leadName}
                    {selected.leadCompany ? ` · ${selected.leadCompany}` : ""}
                  </p>
                  {selected.leadEmail && (
                    <a
                      href={`mailto:${selected.leadEmail}`}
                      className="adm-accent-text flex items-center gap-1.5 font-medium hover:underline"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      {selected.leadEmail}
                    </a>
                  )}
                  {selected.leadPhone && (
                    <a
                      href={`tel:${selected.leadPhone}`}
                      className="adm-accent-text flex items-center gap-1.5 font-medium hover:underline"
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      {selected.leadPhone}
                    </a>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="adm-surface-muted rounded-xl border p-3">
                <p className="adm-text-subtle">IP &amp; Location</p>
                <p className="font-mono-num mt-1 font-semibold">{selected.ipAddress}</p>
                <p className="adm-text-muted mt-0.5">
                  {[selected.city, selected.country].filter(Boolean).join(", ") || "Unknown"}
                </p>
              </div>
              <div className="adm-surface-muted rounded-xl border p-3">
                <p className="adm-text-subtle">Device &amp; Browser</p>
                <p className="mt-1 font-semibold">
                  {selected.deviceType} · {selected.browser}
                </p>
                <p className="adm-text-muted mt-0.5">{selected.os}</p>
              </div>
              <div className="adm-surface-muted rounded-xl border p-3">
                <p className="adm-text-subtle">Total Engagement</p>
                <p className="font-mono-num mt-1 font-semibold">
                  {formatDuration(selected.totalTimeSeconds)} ({selected.pageCount} pages)
                </p>
              </div>
              <div className="adm-surface-muted rounded-xl border p-3">
                <p className="adm-text-subtle">Referrer</p>
                <p className="mt-1 truncate font-semibold" title={selected.referrer || "Direct"}>
                  {selected.referrer || "Direct"}
                </p>
              </div>
            </div>

            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase">
                <Globe className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
                Page-by-Page Journey
              </h3>
              <div className="mt-3 space-y-2">
                {selected.pageViews.length === 0 ? (
                  <p className="adm-text-muted text-xs">No page views recorded for this session.</p>
                ) : (
                  selected.pageViews.map((pv) => (
                    <div
                      key={pv.id}
                      className="adm-surface-muted flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-mono-num truncate font-semibold">{pv.pagePath}</p>
                        {pv.pageTitle && (
                          <p className="adm-text-subtle mt-0.5 truncate">{pv.pageTitle}</p>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="font-mono-num font-semibold text-[#0369A1]">
                          {formatDuration(pv.timeSpentSeconds)}
                        </span>
                        <p className="adm-text-subtle mt-0.5 text-[11px]">
                          {formatShortDate(pv.viewedAt)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {selected.userAgent && (
              <div className="adm-surface-muted rounded-xl border p-3 text-[11px]">
                <p className="adm-text-subtle font-semibold uppercase">User-Agent</p>
                <p className="font-mono-num adm-text-muted mt-1 break-all">
                  {selected.userAgent}
                </p>
              </div>
            )}

            {canWrite && (
              <div className="flex justify-end border-t border-[var(--eq-border)] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    adminActions.deleteVisitorSession(selected.sessionId);
                    setSelectedSessionId(null);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete Session Log
                </button>
              </div>
            )}
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
