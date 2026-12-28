"use client";

import React, { useMemo, useState } from "react";
import { Activity, BarChart3, PieChart, Table2, TrendingUp } from "lucide-react";
import type { AdminState } from "@/lib/adminStore";
import { createEmptyWeek, toIstDateKey } from "@/lib/defaults";
import { cn } from "@/lib/utils";

type SeriesKey = "training" | "events" | "faculty";

interface SeriesDef {
  key: SeriesKey;
  label: string;
  colorClass: string;
  hex: string;
  fullLabel: string;
  count: number;
}

interface OverviewChartsProps {
  state: AdminState;
  canRead: Record<SeriesKey, boolean>;
  canReadSeo?: boolean;
}

export function OverviewCharts({ state, canRead, canReadSeo = false }: OverviewChartsProps) {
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

  const ga4Daily = state.seoInsights?.ga4Insights?.dailyTrend;
  const sheetsDaily = state.seoInsights?.dailySessions;
  const trafficDays = useMemo(() => {
    if (!canReadSeo) return [];
    if (ga4Daily && ga4Daily.length > 0) {
      return ga4Daily.slice(-14).map((d) => ({
        dateKey: d.dateKey,
        label: d.label,
        sessions: d.sessions,
        secondary: d.pageViews,
        secondaryLabel: "page views",
      }));
    }
    return (sheetsDaily ?? []).map((d) => ({
      dateKey: d.dateKey,
      label: d.label,
      sessions: d.sessions,
      secondary: d.leads,
      secondaryLabel: "leads",
    }));
  }, [canReadSeo, ga4Daily, sheetsDaily]);

  const allSeries: SeriesDef[] = [
    {
      key: "training",
      label: "Training",
      colorClass: "bg-[#0369A1]",
      hex: "#0369A1",
      fullLabel: "Corporate Training",
      count: canRead.training ? state.trainingInquiries.length : 0,
    },
    {
      key: "events",
      label: "Events",
      colorClass: "bg-[#087F82]",
      hex: "#087F82",
      fullLabel: "Corporate Canvas Events",
      count: canRead.events ? state.eventInquiries.length : 0,
    },
    {
      key: "faculty",
      label: "Faculty",
      colorClass: "bg-[#D97706]",
      hex: "#D97706",
      fullLabel: "Resource Network",
      count: canRead.faculty ? state.resourceApplications.length : 0,
    },
  ];
  const series = allSeries.filter((item) => canRead[item.key]);

  const dayTotal = (day: (typeof days)[number]) =>
    series.reduce((sum, item) => sum + Number(day[item.key] || 0), 0);

  const weekTotal = days.reduce((sum, day) => sum + dayTotal(day), 0);
  const [chartDataset, setChartDataset] = useState<"auto" | "traffic" | "inbound">("auto");
  const [viewMode, setViewMode] = useState<"chart" | "table">("chart");
  const [inspectedIdx, setInspectedIdx] = useState<number>(Math.max(days.length - 1, 0));
  const [hoveredTrafficKey, setHoveredTrafficKey] = useState<string | null>(null);

  const activeDataset: "traffic" | "inbound" =
    chartDataset === "traffic" && trafficDays.length > 0
      ? "traffic"
      : chartDataset === "inbound"
        ? "inbound"
        : weekTotal === 0 && trafficDays.length > 0
          ? "traffic"
          : "inbound";

  if (series.length === 0 && trafficDays.length === 0) return null;

  const safeIdx = Math.min(inspectedIdx, days.length - 1);
  const inspectedDay = days[safeIdx];
  const maxInboundTotal = Math.max(...days.map(dayTotal), 1);

  const maxTrafficSessions = Math.max(1, ...trafficDays.map((d) => d.sessions));
  const totalTrafficWindow = trafficDays.reduce((s, d) => s + d.sessions, 0);
  const activeTrafficDay =
    trafficDays.find((d) => d.dateKey === hoveredTrafficKey) ?? trafficDays.at(-1) ?? null;

  // Build SVG Donut Ring for Pipeline Mix
  const totalPipeline = series.reduce((sum, item) => sum + item.count, 0);
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  let ringOffset = 0;
  const donutSegments =
    totalPipeline > 0
      ? series
          .filter((item) => item.count > 0)
          .map((item) => {
            const dash = (item.count / totalPipeline) * circumference;
            const seg = {
              ...item,
              dash,
              offset: ringOffset,
              pct: Math.round((item.count / totalPipeline) * 100),
            };
            ringOffset += dash;
            return seg;
          })
      : [];

  // Smooth SVG Area Path for 14d Traffic
  const svgW = 560;
  const svgH = 148;
  const padX = 16;
  const padTop = 14;
  const padBot = 10;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padTop - padBot;

  const trafficPoints = trafficDays.map((d, i) => {
    const x =
      trafficDays.length > 1
        ? padX + (i / (trafficDays.length - 1)) * plotW
        : padX + plotW / 2;
    const y = padTop + plotH - (d.sessions / maxTrafficSessions) * plotH;
    return { ...d, x, y };
  });

  const linePath =
    trafficPoints.length > 0
      ? trafficPoints
          .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
          .join(" ")
      : "";
  const areaPath =
    trafficPoints.length > 0
      ? `${linePath} L ${trafficPoints[trafficPoints.length - 1].x.toFixed(1)} ${(
          padTop + plotH
        ).toFixed(1)} L ${trafficPoints[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Main Interactive Trend Card */}
      <section className="adm-card rounded-2xl border p-5 sm:p-6 xl:col-span-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--eq-accent-soft)] text-[var(--eq-accent)]">
                {activeDataset === "traffic" ? (
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Activity className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
              <h2 className="text-sm font-bold tracking-tight">
                {activeDataset === "traffic" ? "Website Visitor Trend" : "Inbound Submissions"}
              </h2>
            </div>
            <p className="adm-text-subtle mt-1 text-xs">
              {activeDataset === "traffic"
                ? `Last ${trafficDays.length} days · ${totalTrafficWindow.toLocaleString()} live sessions`
                : `Last 7 days · ${weekTotal} form submissions`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {trafficDays.length > 0 && series.length > 0 && (
              <div className="adm-surface-muted inline-flex rounded-lg border p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setChartDataset("traffic")}
                  className={cn(
                    "cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors",
                    activeDataset === "traffic"
                      ? "bg-[var(--eq-accent)] text-white"
                      : "adm-text-muted hover:text-[var(--eq-fg)]"
                  )}
                >
                  Live Traffic
                </button>
                <button
                  type="button"
                  onClick={() => setChartDataset("inbound")}
                  className={cn(
                    "cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors",
                    activeDataset === "inbound"
                      ? "bg-[var(--eq-accent)] text-white"
                      : "adm-text-muted hover:text-[var(--eq-fg)]"
                  )}
                >
                  Inquiries
                </button>
              </div>
            )}

            {activeDataset === "inbound" && (
              <fieldset
                aria-label="Chart view mode"
                className="adm-surface-muted inline-flex rounded-lg border p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("chart")}
                  aria-pressed={viewMode === "chart"}
                  className={cn(
                    "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors",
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
                    "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors",
                    viewMode === "table"
                      ? "adm-pill-active"
                      : "adm-text-muted hover:text-[var(--eq-accent)]"
                  )}
                >
                  <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Table</span>
                </button>
              </fieldset>
            )}
          </div>
        </div>

        {activeDataset === "traffic" ? (
          <div className="mt-4">
            {/* SVG Area + Line Chart */}
            <div className="adm-surface-muted relative overflow-hidden rounded-xl border p-3">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="h-44 w-full overflow-visible"
                role="img"
                aria-label="Website visitor sessions over time"
              >
                <defs>
                  <linearGradient id="eqOverviewTrafficGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0369A1" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#0369A1" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {[0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = padTop + plotH * (1 - ratio);
                  return (
                    <line
                      key={ratio}
                      x1={padX}
                      x2={svgW - padX}
                      y1={y}
                      y2={y}
                      stroke="var(--eq-border)"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                  );
                })}

                {areaPath ? <path d={areaPath} fill="url(#eqOverviewTrafficGrad)" /> : null}
                {linePath ? (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#0369A1"
                    strokeWidth="2.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : null}

                {trafficPoints.map((pt) => {
                  const isActive = activeTrafficDay?.dateKey === pt.dateKey;
                  return (
                    <g key={pt.dateKey}>
                      {isActive && (
                        <line
                          x1={pt.x}
                          x2={pt.x}
                          y1={padTop}
                          y2={padTop + plotH}
                          stroke="#0369A1"
                          strokeOpacity="0.35"
                          strokeWidth="1.5"
                          strokeDasharray="3 3"
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5.5 : 3.5}
                        fill={isActive ? "#0369A1" : "#ffffff"}
                        stroke="#0369A1"
                        strokeWidth="2"
                        className="cursor-pointer transition-all"
                        onMouseEnter={() => setHoveredTrafficKey(pt.dateKey)}
                        onClick={() => setHoveredTrafficKey(pt.dateKey)}
                      />
                    </g>
                  );
                })}
              </svg>

              <div className="mt-1 grid grid-cols-7 gap-1 px-2 text-center text-[10px] adm-text-subtle">
                {trafficPoints
                  .filter((_, i) => i % 2 === 0 || i === trafficPoints.length - 1)
                  .slice(0, 7)
                  .map((pt) => (
                    <span key={pt.dateKey} className="truncate font-mono">
                      {pt.label}
                    </span>
                  ))}
              </div>
            </div>

            {activeTrafficDay && (
              <div className="adm-surface-muted mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#0369A1]" />
                  <span className="font-bold">{activeTrafficDay.label}</span>
                  <span className="adm-text-subtle font-mono text-[11px]">
                    ({activeTrafficDay.dateKey})
                  </span>
                </div>
                <div className="flex items-center gap-4 font-mono-num">
                  <span>
                    <strong>{activeTrafficDay.sessions.toLocaleString()}</strong>{" "}
                    <span className="adm-text-subtle">sessions</span>
                  </span>
                  <span>
                    <strong>{activeTrafficDay.secondary.toLocaleString()}</strong>{" "}
                    <span className="adm-text-subtle">{activeTrafficDay.secondaryLabel}</span>
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : viewMode === "chart" ? (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                {series.map((item) => (
                  <span key={item.key} className="inline-flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={cn("h-2.5 w-2.5 rounded-full", item.colorClass)}
                    />
                    <span className="adm-text-muted font-medium">{item.label}</span>
                  </span>
                ))}
              </div>
              {inspectedDay && (
                <div className="font-mono-num adm-text-muted text-xs">
                  {inspectedDay.label}, {inspectedDay.dateKey} ·{" "}
                  <strong>{dayTotal(inspectedDay)}</strong> total
                </div>
              )}
            </div>

            <div className="mt-4 grid h-48 grid-cols-7 items-end gap-3 border-b border-[var(--eq-border)] pb-2 sm:gap-4">
              {days.map((day, idx) => {
                const total = dayTotal(day);
                const heightPct =
                  total > 0 ? Math.max(Math.round((total / maxInboundTotal) * 100), 12) : 0;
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
                      "group flex h-full cursor-pointer flex-col items-center justify-end gap-2 rounded-lg px-0.5 pt-1 transition-colors focus:outline-none",
                      isSelected ? "bg-slate-500/8" : "hover:bg-slate-500/5"
                    )}
                  >
                    <span className="font-mono-num adm-text-muted shrink-0 text-[11px] font-semibold leading-none">
                      {total}
                    </span>
                    <div className="flex min-h-0 w-full flex-1 items-end justify-center">
                      {total > 0 ? (
                        <div
                          className="flex w-full max-w-[34px] flex-col overflow-hidden rounded-t-md shadow-xs"
                          style={{ height: `${heightPct}%` }}
                        >
                          {series.map((item) =>
                            day[item.key] > 0 ? (
                              <div
                                key={item.key}
                                className={item.colorClass}
                                style={{ height: `${(day[item.key] / total) * 100}%` }}
                              />
                            ) : null
                          )}
                        </div>
                      ) : (
                        <div className="h-1.5 w-full max-w-[34px] rounded-full bg-[var(--eq-border)]" />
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
                    idx === safeIdx && "font-semibold text-[var(--eq-fg)]"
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
                      <span className="font-mono-num adm-text-subtle text-xs">{day.dateKey}</span>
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

      {/* Pipeline Mix Donut Card */}
      <section className="adm-card flex flex-col justify-between rounded-2xl border p-5 sm:p-6 xl:col-span-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/12 text-violet-600 dark:text-violet-400">
              <PieChart className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold tracking-tight">Pipeline Mix</h2>
              <p className="adm-text-subtle text-xs">Share of inquiries &amp; applications</p>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-center">
            <div className="relative h-36 w-36">
              <svg viewBox="0 0 136 136" className="h-full w-full -rotate-90">
                <circle
                  cx="68"
                  cy="68"
                  r={radius}
                  fill="none"
                  stroke="var(--eq-border)"
                  strokeWidth="16"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.key}
                    cx="68"
                    cy="68"
                    r={radius}
                    fill="none"
                    stroke={seg.hex}
                    strokeWidth="16"
                    strokeDasharray={`${seg.dash} ${circumference}`}
                    strokeDashoffset={-seg.offset}
                    strokeLinecap="butt"
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono-num text-2xl font-bold leading-none">
                  {totalPipeline}
                </span>
                <span className="adm-text-subtle mt-1 text-[10px] font-semibold uppercase tracking-wider">
                  Total Inbound
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {series.map((item) => {
              const pct = totalPipeline > 0 ? Math.round((item.count / totalPipeline) * 100) : 0;
              return (
                <div key={item.key}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.hex }}
                      />
                      <span>{item.fullLabel}</span>
                    </span>
                    <span className="font-mono-num font-bold">
                      {item.count}{" "}
                      <span className="adm-text-subtle font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="adm-surface-muted mt-1.5 h-2 w-full overflow-hidden rounded-full">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${Math.max(item.count > 0 ? 6 : 0, pct)}%`, backgroundColor: item.hex }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
