"use client";

import React, { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import type { AdminState } from "@/lib/adminStore";
import { createEmptyWeek } from "@/lib/defaults";
import { cn } from "@/lib/utils";

type SeriesKey = "training" | "events" | "faculty";

interface SeriesDef {
  key: SeriesKey;
  label: string;
  short: string;
  color: string;
  fullLabel: string;
  count: number;
}

interface OverviewChartsProps {
  state: AdminState;
  canRead: Record<SeriesKey, boolean>;
}

export function OverviewCharts({ state, canRead }: OverviewChartsProps) {
  const days = state.weeklyVelocity.length > 0 ? state.weeklyVelocity : createEmptyWeek();
  const [viewMode, setViewMode] = useState<"chart" | "table">("chart");
  const [inspectedIdx, setInspectedIdx] = useState<number>(days.length - 1);

  const allSeries: SeriesDef[] = [
    {
      key: "training",
      label: "Training",
      short: "T",
      color: "bg-[#0369A1]",
      fullLabel: "Corporate Training Inquiries",
      count: canRead.training ? state.trainingInquiries.length : 0,
    },
    {
      key: "events",
      label: "Events",
      short: "E",
      color: "bg-[#087F82]",
      fullLabel: "Corporate Canvas Event Requests",
      count: canRead.events ? state.eventInquiries.length : 0,
    },
    {
      key: "faculty",
      label: "Faculty",
      short: "F",
      color: "bg-[#FFCA20]",
      fullLabel: "Resource Person Applications",
      count: canRead.faculty ? state.resourceApplications.length : 0,
    },
  ];
  const series = allSeries.filter((item) => canRead[item.key]);

  const dayTotal = (day: (typeof days)[number]) =>
    series.reduce((sum, item) => sum + Number(day[item.key] || 0), 0);

  const safeIdx = Math.min(inspectedIdx, days.length - 1);
  const inspectedDay = days[safeIdx];

  const maxTotal = Math.max(...days.map(dayTotal), 1);
  const weekTotal = days.reduce((sum, day) => sum + dayTotal(day), 0);
  const allInbound = Math.max(series.reduce((sum, item) => sum + item.count, 0), 1);

  const shares = series.map((item) => ({
    label: item.fullLabel,
    count: item.count,
    pct: Math.round((item.count / allInbound) * 100),
    color: item.color,
  }));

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
            {series.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-xs", item.color)} />
                {item.label}
              </span>
            ))}
          </div>

          {inspectedDay && (
            <div className="font-mono-num adm-text-muted text-[11px]">
              <strong className="text-[var(--eq-ink)]">{inspectedDay.label}</strong>{" "}
              ({inspectedDay.dateKey}):{" "}
              {series.map((item) => `${inspectedDay[item.key]}${item.short}`).join(" · ")}
            </div>
          )}
        </div>

        {viewMode === "chart" ? (
          <>
            <div className="mt-5 grid h-44 grid-cols-7 items-end gap-2 border-b border-[var(--eq-border)] pt-3 pb-2 sm:gap-3">
              {days.map((day, idx) => {
                const total = dayTotal(day);
                const heightPct = total > 0 ? Math.max(Math.round((total / maxTotal) * 100), 14) : 0;
                const isSelected = idx === safeIdx;
                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    onMouseEnter={() => setInspectedIdx(idx)}
                    onFocus={() => setInspectedIdx(idx)}
                    onClick={() => setInspectedIdx(idx)}
                    aria-label={`${day.dateKey} (${day.label}): ${series
                      .map((item) => `${day[item.key]} ${item.label.toLowerCase()}`)
                      .join(", ")}`}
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
                        {series.map((item) =>
                          day[item.key] > 0 ? (
                            <div
                              key={item.key}
                              className={item.color}
                              style={{ height: `${(day[item.key] / total) * 100}%` }}
                            />
                          ) : null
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
                  {series.map((item) => (
                    <th key={item.key} className="px-3 py-2">
                      {item.label}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--eq-border)]">
                {days.map((day) => (
                  <tr key={day.dateKey}>
                    <td className="px-3 py-2 font-semibold">
                      {day.label}{" "}
                      <span className="font-mono-num adm-text-subtle font-normal">
                        ({day.dateKey})
                      </span>
                    </td>
                    {series.map((item) => (
                      <td key={item.key} className="font-mono-num px-3 py-2">
                        {day[item.key]}
                      </td>
                    ))}
                    <td className="font-mono-num px-3 py-2 text-right font-bold">
                      {dayTotal(day)}
                    </td>
                  </tr>
                ))}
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
