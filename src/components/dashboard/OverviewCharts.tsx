"use client";

import React, { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import type { AdminState } from "@/lib/adminStore";
import { createEmptyWeek } from "@/lib/defaults";
import { cn } from "@/lib/utils";

export function OverviewCharts({ state }: { state: AdminState }) {
  const days = state.weeklyVelocity.length > 0 ? state.weeklyVelocity : createEmptyWeek();
  const [viewMode, setViewMode] = useState<"chart" | "table">("chart");
  const [inspectedIdx, setInspectedIdx] = useState<number>(days.length - 1);

  const safeIdx = Math.min(inspectedIdx, days.length - 1);
  const inspectedDay = days[safeIdx];

  const maxTotal = Math.max(
    ...days.map((d) => d.training + d.events + d.faculty),
    1
  );
  const weekTotal = days.reduce(
    (sum, d) => sum + d.training + d.events + d.faculty,
    0
  );

  const totalTraining = state.trainingInquiries.length;
  const totalEvents = state.eventInquiries.length;
  const totalFaculty = state.resourceApplications.length;
  const allInbound = Math.max(totalTraining + totalEvents + totalFaculty, 1);

  const shares = [
    {
      label: "Corporate Training Inquiries",
      count: totalTraining,
      pct: Math.round((totalTraining / allInbound) * 100),
      color: "bg-[#0369A1]",
    },
    {
      label: "Corporate Canvas Event Requests",
      count: totalEvents,
      pct: Math.round((totalEvents / allInbound) * 100),
      color: "bg-[#087F82]",
    },
    {
      label: "Resource Person Applications",
      count: totalFaculty,
      pct: Math.round((totalFaculty / allInbound) * 100),
      color: "bg-[#FFCA20]",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Live 7-Day Google Sheets Activity Bento */}
      <section className="adm-card rounded-2xl border p-5 sm:p-6 lg:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold tracking-tight">
                Weekly Inbound Activity
              </h2>
              <span className="font-mono-num adm-surface-muted rounded-full border px-2 py-0.5 text-[11px] font-semibold">
                {weekTotal} last 7d
              </span>
            </div>
            <p className="adm-text-subtle mt-0.5 text-xs">
              Daily submissions segmented by division channel (live from Google Sheets)
            </p>
          </div>

          <fieldset
            aria-label="Chart view mode"
            className="adm-surface-muted inline-flex rounded-xl border p-0.5"
          >
              <button
                type="button"
                onClick={() => setViewMode("chart")}
                aria-pressed={viewMode === "chart"}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors",
                  viewMode === "chart"
                    ? "adm-pill-active"
                    : "adm-text-muted hover:text-[var(--eq-accent)]"
                )}
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Chart</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-pressed={viewMode === "table"}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors",
                  viewMode === "table"
                    ? "adm-pill-active"
                    : "adm-text-muted hover:text-[var(--eq-accent)]"
                )}
              >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Table</span>
            </button>
          </fieldset>
        </div>

        {/* Legend + Interactive Readout Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--eq-border)] bg-[var(--eq-surface-muted)] px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-xs bg-[#0369A1]" />
              Training
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-xs bg-[#087F82]" />
              Events
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-xs bg-[#FFCA20]" />
              Faculty
            </span>
          </div>

          {inspectedDay && (
            <div className="font-mono-num adm-text-muted text-[11px]">
              <strong className="text-[var(--eq-ink)]">{inspectedDay.label}</strong>{" "}
              ({inspectedDay.dateKey}): {inspectedDay.training}T · {inspectedDay.events}E ·{" "}
              {inspectedDay.faculty}F
            </div>
          )}
        </div>

        {viewMode === "chart" ? (
          <>
            <div className="mt-5 grid h-44 grid-cols-7 items-end gap-2 border-b border-[var(--eq-border)] pt-3 pb-2 sm:gap-3">
              {days.map((day, idx) => {
                const total = day.training + day.events + day.faculty;
                const heightPct = total > 0 ? Math.max(Math.round((total / maxTotal) * 100), 14) : 0;
                const isSelected = idx === safeIdx;
                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    onMouseEnter={() => setInspectedIdx(idx)}
                    onFocus={() => setInspectedIdx(idx)}
                    onClick={() => setInspectedIdx(idx)}
                    aria-label={`${day.dateKey} (${day.label}): ${day.training} training, ${day.events} events, ${day.faculty} faculty`}
                    className={cn(
                      "group flex h-full cursor-pointer flex-col items-center justify-end gap-1.5 rounded-lg px-1 py-1 transition-colors focus:outline-none",
                      isSelected ? "bg-sky-500/8" : "hover:bg-slate-500/5"
                    )}
                  >
                    <span className="font-mono-num text-[11px] font-bold">
                      {total}
                    </span>
                    {total > 0 ? (
                      <div
                        className="flex w-full max-w-[36px] flex-col overflow-hidden rounded-t-md shadow-xs"
                        style={{ height: `${heightPct}%` }}
                      >
                        {day.faculty > 0 && (
                          <div
                            className="bg-[#FFCA20]"
                            style={{ height: `${(day.faculty / total) * 100}%` }}
                          />
                        )}
                        {day.events > 0 && (
                          <div
                            className="bg-[#087F82]"
                            style={{ height: `${(day.events / total) * 100}%` }}
                          />
                        )}
                        {day.training > 0 && (
                          <div
                            className="bg-[#0369A1]"
                            style={{ height: `${(day.training / total) * 100}%` }}
                          />
                        )}
                      </div>
                    ) : (
                      <div className="h-1.5 w-full max-w-[36px] rounded-full bg-[var(--eq-border)]" />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 grid grid-cols-7 gap-2 text-center text-xs font-semibold sm:gap-3">
              {days.map((day, idx) => (
                <span
                  key={day.dateKey}
                  className={cn(
                    "adm-text-subtle",
                    idx === safeIdx && "font-bold text-[var(--eq-accent)]"
                  )}
                >
                  {day.label}
                </span>
              ))}
            </div>
          </>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="adm-surface-muted border-b border-[var(--eq-border)] text-[10.5px] font-bold tracking-wider uppercase">
                <tr>
                  <th className="px-3 py-2">Day</th>
                  <th className="px-3 py-2">Training</th>
                  <th className="px-3 py-2">Events</th>
                  <th className="px-3 py-2">Faculty</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--eq-border)]">
                {days.map((day) => {
                  const total = day.training + day.events + day.faculty;
                  return (
                    <tr key={day.dateKey}>
                      <td className="px-3 py-2 font-semibold">
                        {day.label}{" "}
                        <span className="font-mono-num adm-text-subtle font-normal">
                          ({day.dateKey})
                        </span>
                      </td>
                      <td className="font-mono-num px-3 py-2">{day.training}</td>
                      <td className="font-mono-num px-3 py-2">{day.events}</td>
                      <td className="font-mono-num px-3 py-2">{day.faculty}</td>
                      <td className="font-mono-num px-3 py-2 text-right font-bold">
                        {total}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pipeline Mix Bento */}
      <section className="adm-card flex flex-col justify-between rounded-2xl border p-5 sm:p-6 lg:col-span-5">
        <div>
          <h2 className="text-sm font-bold tracking-tight">
            Active Pipeline Distribution
          </h2>
          <p className="adm-text-subtle mt-0.5 text-xs">
            Live share across inquiry &amp; onboarding divisions
          </p>

          <div className="mt-6 space-y-5">
            {shares.map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{item.label}</span>
                  <span className="font-mono-num">
                    {item.count} ({item.pct}%)
                  </span>
                </div>
                <div className="adm-surface-muted mt-2 h-2.5 w-full overflow-hidden rounded-full border">
                  <div
                    className={`h-full rounded-full ${item.color}`}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="adm-surface-muted mt-6 rounded-xl border p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold">Published Website Catalog</p>
            <span className="font-mono-num rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              {state.catalog.filter((c) => c.status === "Active").length} Live
            </span>
          </div>
          <p className="adm-text-subtle mt-1 text-xs leading-relaxed">
            Active offerings in Google Sheets sync automatically to Corporate Training and Corporate Canvas pages.
          </p>
        </div>
      </section>
    </div>
  );
}
