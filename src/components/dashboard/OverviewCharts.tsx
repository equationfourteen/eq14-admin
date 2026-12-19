"use client";

import React, { useState } from "react";
import { BarChart3, Layers3, Table2, TrendingUp } from "lucide-react";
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
  const inspectedTotal = inspectedDay ? dayTotal(inspectedDay) : 0;

  const maxTotal = Math.max(...days.map(dayTotal), 1);
  const weekTotal = days.reduce((sum, day) => sum + dayTotal(day), 0);
  const allInbound = Math.max(series.reduce((sum, item) => sum + item.count, 0), 1);

  const shares = series.map((item) => ({
    label: item.fullLabel,
    count: item.count,
    pct: Math.round((item.count / allInbound) * 100),
    color: item.color,
    short: item.label,
  }));

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Live 7-Day Google Sheets Activity */}
      <section className="adm-card relative overflow-hidden rounded-2xl border p-5 sm:p-6 xl:col-span-8">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{
            backgroundImage:
              "linear-gradient(90deg, var(--eq-accent), var(--eq-secondary), transparent 80%)",
          }}
        />

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="adm-surface-muted inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border">
              <TrendingUp className="adm-accent-text h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div>
              <p className="adm-accent-text text-[10px] font-bold tracking-[0.14em] uppercase">
                Weekly Pulse
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold tracking-tight">Inbound Activity</h2>
                <span className="font-mono-num adm-surface-muted rounded-full border px-2 py-0.5 text-[11px] font-bold">
                  {weekTotal} / 7d
                </span>
              </div>
              <p className="adm-text-subtle mt-0.5 text-xs">
                Daily submissions by channel · live from Google Sheets
              </p>
            </div>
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

        {/* Legend + Interactive Readout */}
        <div className="adm-surface-muted mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2">
          <div className="flex flex-wrap items-center gap-3.5 text-[11px] font-semibold">
            {series.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-xs", item.color)} />
                {item.label}
              </span>
            ))}
          </div>
          {inspectedDay && (
            <div className="font-mono-num adm-text-muted text-[11px]">
              <strong className="text-[var(--eq-ink)]">{inspectedDay.label}</strong> ·{" "}
              <span className="font-bold text-[var(--eq-accent)]">{inspectedTotal}</span> total
              <span className="adm-text-subtle"> · {inspectedDay.dateKey}</span>
            </div>
          )}
        </div>

        {viewMode === "chart" ? (
          <>
            <div className="relative mt-5 h-44">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between"
              >
                {[0, 1, 2].map((line) => (
                  <span key={line} className="border-t border-dashed border-[var(--eq-border)]" />
                ))}
              </div>
              <div className="absolute inset-x-0 bottom-0 grid h-[calc(100%-1.5rem)] grid-cols-7 items-end gap-2 sm:gap-3">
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
                        "group relative flex h-full cursor-pointer flex-col items-center justify-end gap-1.5 rounded-lg px-1 py-1 transition-colors focus:outline-none",
                        isSelected ? "bg-sky-500/8" : "hover:bg-slate-500/5"
                      )}
                    >
                      <span
                        className={cn(
                          "font-mono-num text-[11px] font-bold",
                          isSelected ? "text-[var(--eq-accent)]" : "adm-text-muted"
                        )}
                      >
                        {total}
                      </span>
                      {total > 0 ? (
                        <div
                          className="flex w-full max-w-[38px] flex-col overflow-hidden rounded-t-md shadow-xs ring-1 ring-[var(--eq-border)]"
                          style={{ height: `${heightPct}%` }}
                        >
                          {series.map((item) =>
                            day[item.key] > 0 ? (
                              <div
                                key={item.key}
                                className={cn(item.color, "transition-[height] duration-300")}
                                style={{ height: `${(day[item.key] / total) * 100}%` }}
                              />
                            ) : null
                          )}
                        </div>
                      ) : (
                        <div className="h-1.5 w-full max-w-[38px] rounded-full bg-[var(--eq-border)]" />
                      )}
                    </button>
                  );
                })}
              </div>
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
                  <tr key={day.dateKey} className="transition-colors hover:bg-slate-500/5">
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

      {/* Pipeline Mix */}
      <section className="adm-card relative flex flex-col justify-between overflow-hidden rounded-2xl border p-5 sm:p-6 xl:col-span-4">
        <div>
          <div className="flex items-start gap-3">
            <span className="adm-surface-muted inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border">
              <Layers3 className="h-[18px] w-[18px] text-[#087F82]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-bold tracking-[0.14em] text-[#087F82] uppercase">
                Distribution
              </p>
              <h2 className="mt-0.5 text-sm font-bold tracking-tight">Pipeline Mix</h2>
              <p className="adm-text-subtle mt-0.5 text-xs">Live share across divisions</p>
            </div>
          </div>

          <div className="mt-6 space-y-5">
            {shares.map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-semibold">
                    <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-xs", item.color)} />
                    <span className="truncate">{item.short}</span>
                  </span>
                  <span className="font-mono-num font-bold">
                    {item.count} <span className="adm-text-subtle font-normal">({item.pct}%)</span>
                  </span>
                </div>
                <div className="adm-surface-muted mt-2 h-2.5 w-full overflow-hidden rounded-full border">
                  <div
                    className={cn("h-full rounded-full transition-[width] duration-500", item.color)}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
                <p className="adm-text-subtle mt-1 truncate text-[10px]">{item.label}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="adm-surface-muted mt-6 rounded-xl border p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/50" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <p className="text-xs font-bold">Live Catalog</p>
            </div>
            <span className="font-mono-num rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              {state.catalog.filter((c) => c.status === "Active").length} published
            </span>
          </div>
          <p className="adm-text-subtle mt-1.5 text-[11px] leading-relaxed">
            Active offerings sync automatically to Corporate Training and Corporate Canvas pages.
          </p>
        </div>
      </section>
    </div>
  );
}
