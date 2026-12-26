"use client";

import React, { useMemo, useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import type { AdminState } from "@/lib/adminStore";
import { createEmptyWeek, toIstDateKey } from "@/lib/defaults";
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
  const days = useMemo(() => {
    const base =
      state.weeklyVelocity.length > 0
        ? state.weeklyVelocity.map((d) => ({ ...d, training: 0, events: 0, faculty: 0 }))
        : createEmptyWeek();
    const byDate = new Map(base.map((b) => [b.dateKey, b]));

    if (canRead.training) {
      for (const item of state.trainingInquiries) {
        const b = byDate.get(toIstDateKey(item.createdAt));
        if (b) b.training += 1;
      }
    }
    if (canRead.events) {
      for (const item of state.eventInquiries) {
        const b = byDate.get(toIstDateKey(item.createdAt));
        if (b) b.events += 1;
      }
    }
    if (canRead.faculty) {
      for (const item of state.resourceApplications) {
        const b = byDate.get(toIstDateKey(item.createdAt));
        if (b) b.faculty += 1;
      }
    }
    return base;
  }, [
    state.weeklyVelocity,
    state.trainingInquiries,
    state.eventInquiries,
    state.resourceApplications,
    canRead.training,
    canRead.events,
    canRead.faculty,
  ]);
  const [viewMode, setViewMode] = useState<"chart" | "table">("chart");
  const [inspectedIdx, setInspectedIdx] = useState<number>(Math.max(days.length - 1, 0));

  const allSeries: SeriesDef[] = [
    {
      key: "training",
      label: "Training",
      short: "T",
      color: "bg-[#0369A1]",
      fullLabel: "Corporate training inquiries",
      count: canRead.training ? state.trainingInquiries.length : 0,
    },
    {
      key: "events",
      label: "Events",
      short: "E",
      color: "bg-[#087F82]",
      fullLabel: "Corporate Canvas event requests",
      count: canRead.events ? state.eventInquiries.length : 0,
    },
    {
      key: "faculty",
      label: "Faculty",
      short: "F",
      color: "bg-[#D97706]",
      fullLabel: "Resource person applications",
      count: canRead.faculty ? state.resourceApplications.length : 0,
    },
  ];
  const series = allSeries.filter((item) => canRead[item.key]);
  if (series.length === 0) return null;

  const dayTotal = (day: (typeof days)[number]) =>
    series.reduce((sum, item) => sum + Number(day[item.key] || 0), 0);

  const safeIdx = Math.min(inspectedIdx, days.length - 1);
  const inspectedDay = days[safeIdx];

  const maxTotal = Math.max(...days.map(dayTotal), 1);
  const weekTotal = days.reduce((sum, day) => sum + dayTotal(day), 0);
  const allInbound = Math.max(series.reduce((sum, item) => sum + item.count, 0), 1);

  const shares = series.map((item) => ({
    key: item.key,
    label: item.fullLabel,
    count: item.count,
    pct: Math.round((item.count / allInbound) * 100),
    color: item.color,
  }));

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      <section className="adm-card rounded-2xl border p-5 sm:p-6 xl:col-span-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">Inbound activity</h2>
            <p className="adm-text-subtle mt-0.5 text-xs">
              Last 7 days · {weekTotal} submissions
            </p>
          </div>

          <fieldset
            aria-label="Chart view mode"
            className="adm-surface-muted inline-flex rounded-lg border p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode("chart")}
              aria-pressed={viewMode === "chart"}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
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
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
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

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            {series.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-2">
                <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-xs", item.color)} />
                <span className="adm-text-muted">{item.label}</span>
              </span>
            ))}
          </div>
          {inspectedDay && (
            <div className="font-mono-num adm-text-muted text-xs">
              {inspectedDay.label}, {inspectedDay.dateKey} · {dayTotal(inspectedDay)} total
            </div>
          )}
        </div>

        {viewMode === "chart" ? (
          <>
            <div className="mt-5 grid h-48 grid-cols-7 items-end gap-3 border-b border-[var(--eq-border)] pb-2 sm:gap-4">
              {days.map((day, idx) => {
                const total = dayTotal(day);
                const heightPct = total > 0 ? Math.max(Math.round((total / maxTotal) * 100), 10) : 0;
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
                      "group flex h-full cursor-pointer flex-col items-center justify-end gap-2 rounded-md px-0.5 pt-1 transition-colors focus:outline-none",
                      isSelected ? "bg-slate-500/5" : "hover:bg-slate-500/5"
                    )}
                  >
                    <span className="font-mono-num adm-text-muted shrink-0 text-[11px] leading-none">
                      {total}
                    </span>
                    <div className="flex min-h-0 w-full flex-1 items-end justify-center">
                      {total > 0 ? (
                        <div
                          className="flex w-full max-w-[34px] flex-col overflow-hidden rounded-t-[4px]"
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
                        <div className="h-1 w-full max-w-[34px] rounded-full bg-[var(--eq-border)]" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 grid grid-cols-7 gap-3 text-center text-xs sm:gap-4">
              {days.map((day, idx) => (
                <span
                  key={day.dateKey}
                  className={cn(
                    "adm-text-subtle",
                    idx === safeIdx && "font-medium text-[var(--eq-ink)]"
                  )}
                >
                  {day.label}
                </span>
              ))}
            </div>
          </>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-[var(--eq-border)] text-xs font-medium">
                <tr className="adm-text-muted">
                  <th className="px-3 py-2 font-medium">Day</th>
                  {series.map((item) => (
                    <th key={item.key} className="px-3 py-2 font-medium">
                      {item.label}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--eq-border)]">
                {days.map((day) => (
                  <tr key={day.dateKey} className="transition-colors hover:bg-slate-500/5">
                    <td className="px-3 py-2">
                      {day.label}{" "}
                      <span className="font-mono-num adm-text-subtle text-xs">
                        {day.dateKey}
                      </span>
                    </td>
                    {series.map((item) => (
                      <td key={item.key} className="font-mono-num px-3 py-2">
                        {day[item.key]}
                      </td>
                    ))}
                    <td className="font-mono-num px-3 py-2 text-right font-medium">
                      {dayTotal(day)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="adm-card flex flex-col rounded-2xl border p-5 sm:p-6 xl:col-span-4">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">Pipeline mix</h2>
          <p className="adm-text-subtle mt-0.5 text-xs">
            Share of inquiries and applications
          </p>

          <div className="mt-6 space-y-5">
            {shares.map((item) => (
              <div key={item.key}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="adm-text-muted">{item.label}</span>
                  <span className="font-mono-num font-medium">
                    {item.count} <span className="adm-text-subtle font-normal">({item.pct}%)</span>
                  </span>
                </div>
                <div className="adm-surface-muted mt-2 h-2 w-full overflow-hidden rounded-full">
                  <div
                    className={cn("h-full rounded-full", item.color)}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
