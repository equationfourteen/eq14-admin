"use client";

import React, { useMemo, useState } from "react";
import { BarChart3, Globe, Layers, PieChart, Sparkles, TrendingUp, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Ga4InsightsSummary, SeoInsightsSummary } from "@/types/admin";

export interface PageAuditChartItem {
  path: string;
  label: string;
  score: number;
  views: number;
  visibilityLabel: string;
}

interface SeoVisualChartsProps {
  seoInsights: SeoInsightsSummary | null | undefined;
  ga4Insights: Ga4InsightsSummary | null | undefined;
  pageAudits: PageAuditChartItem[];
  keywordCounts: {
    working: number;
    tracking: number;
    weak: number;
    paused: number;
  };
  onSyncGa4?: () => void;
  onSelectPage?: (path: string) => void;
}

const COUNTRY_META_MAP = new Map<string, { code: string; color: string }>([
  ["india", { code: "IN", color: "#0369A1" }],
  ["in", { code: "IN", color: "#0369A1" }],
  ["united states", { code: "US", color: "#087F82" }],
  ["usa", { code: "US", color: "#087F82" }],
  ["us", { code: "US", color: "#087F82" }],
  ["united kingdom", { code: "UK", color: "#7C3AED" }],
  ["uk", { code: "UK", color: "#7C3AED" }],
  ["gb", { code: "UK", color: "#7C3AED" }],
  ["united arab emirates", { code: "AE", color: "#D97706" }],
  ["uae", { code: "AE", color: "#D97706" }],
  ["ae", { code: "AE", color: "#D97706" }],
  ["singapore", { code: "SG", color: "#059669" }],
  ["sg", { code: "SG", color: "#059669" }],
  ["canada", { code: "CA", color: "#E11D48" }],
  ["ca", { code: "CA", color: "#E11D48" }],
  ["australia", { code: "AU", color: "#2563EB" }],
  ["au", { code: "AU", color: "#2563EB" }],
  ["germany", { code: "DE", color: "#4F46E5" }],
  ["de", { code: "DE", color: "#4F46E5" }],
]);

const PALETTE = [
  "#0369A1",
  "#087F82",
  "#7C3AED",
  "#D97706",
  "#059669",
  "#E11D48",
  "#2563EB",
  "#64748B",
];

function getCountryBadge(country: string, idx: number): { code: string; color: string } {
  const normalized = country.trim().toLowerCase();
  if (!normalized || normalized === "unknown" || normalized === "(not set)") {
    return { code: "--", color: "#64748B" };
  }
  const hit = COUNTRY_META_MAP.get(normalized);
  if (hit) return hit;
  const fallbackColor = PALETTE.at(idx % PALETTE.length) ?? "#0369A1";
  return { code: country.trim().slice(0, 2).toUpperCase(), color: fallbackColor };
}

function getChannelColor(channel: string, idx: number): string {
  const lower = channel.toLowerCase();
  if (lower.includes("google") || lower.includes("organic")) return "#0369A1";
  if (lower.includes("ai") || lower.includes("geo") || lower.includes("gpt")) return "#7C3AED";
  if (lower.includes("social")) return "#E11D48";
  if (lower.includes("direct")) return "#087F82";
  if (lower.includes("referral")) return "#D97706";
  return PALETTE.at(idx % PALETTE.length) ?? "#64748B";
}

interface CountryRow {
  country: string;
  sessions: number;
  leads: number;
  subtitle: string;
}

interface DailyBarRow {
  dateKey: string;
  label: string;
  sessions: number;
  secondaryValue: number;
}

interface DonutSlice {
  label: string;
  value: number;
  color: string;
  leads?: number;
}

function SvgDonutRing({
  slices,
  centerValue,
  centerLabel,
}: {
  slices: DonutSlice[];
  centerValue: string;
  centerLabel: string;
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    if (total <= 0) return [];
    let offsetAcc = 0;
    return slices
      .filter((s) => s.value > 0)
      .map((s) => {
        const dash = (s.value / total) * circumference;
        const segment = {
          ...s,
          dash,
          offset: offsetAcc,
          pct: Math.round((s.value / total) * 100),
        };
        offsetAcc += dash;
        return segment;
      });
  }, [slices, total, circumference]);

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="var(--eq-border)"
            strokeWidth="16"
          />
          {segments.map((seg) => (
            <circle
              key={seg.label}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth="16"
              strokeDasharray={`${seg.dash} ${circumference}`}
              strokeDashoffset={-seg.offset}
              strokeLinecap="butt"
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono-num text-xl font-bold leading-none">{centerValue}</span>
          <span className="adm-text-subtle mt-1 text-[10px] font-semibold uppercase tracking-wider">
            {centerLabel}
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-2 w-full">
        {segments.length === 0 ? (
          <p className="adm-text-subtle text-xs">No data recorded yet.</p>
        ) : (
          segments.map((seg) => (
            <div key={seg.label} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="truncate font-semibold">{seg.label}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono-num font-bold">{seg.value.toLocaleString()}</span>
                <span className="adm-text-subtle font-mono-num w-9 text-right text-[11px]">
                  {seg.pct}%
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function SeoVisualCharts({
  seoInsights,
  ga4Insights,
  pageAudits,
  keywordCounts,
  onSyncGa4,
  onSelectPage,
}: SeoVisualChartsProps) {
  const ga4Countries = ga4Insights?.countries;
  const ga4DailyTrend = ga4Insights?.dailyTrend;
  const ga4Channels = ga4Insights?.channels;
  const sheetsCountries = seoInsights?.countryBreakdown;
  const sheetsDaily = seoInsights?.dailySessions;
  const sheetsChannels = seoInsights?.referrerBreakdown;

  const hasGa4Countries = (ga4Countries?.length ?? 0) > 0;
  const hasGa4Daily = (ga4DailyTrend?.length ?? 0) > 0;
  const [countrySource, setCountrySource] = useState<"auto" | "ga4" | "sheets">("auto");
  const [hoveredDayKey, setHoveredDayKey] = useState<string | null>(null);

  const effectiveSource: "ga4" | "sheets" =
    countrySource === "ga4" && hasGa4Countries
      ? "ga4"
      : countrySource === "sheets"
        ? "sheets"
        : hasGa4Countries
          ? "ga4"
          : "sheets";

  const countryRows = useMemo<CountryRow[]>(() => {
    if (effectiveSource === "ga4" && ga4Countries && ga4Countries.length > 0) {
      return ga4Countries.map((c) => ({
        country: c.country,
        sessions: c.sessions,
        leads: c.activeUsers,
        subtitle: `${c.activeUsers.toLocaleString()} users · ${c.pageViews.toLocaleString()} views`,
      }));
    }
    return (sheetsCountries ?? []).map((c) => ({
      country: c.country,
      sessions: c.sessions,
      leads: c.leads,
      subtitle: c.topCity
        ? `Top city: ${c.topCity}${c.leads > 0 ? ` · ${c.leads} leads` : ""}`
        : c.leads > 0
          ? `${c.leads} inquiry leads`
          : "Visitor session logs",
    }));
  }, [effectiveSource, ga4Countries, sheetsCountries]);

  const totalCountrySessions = useMemo(
    () => countryRows.reduce((sum, r) => sum + r.sessions, 0),
    [countryRows]
  );

  const maxCountrySessions = useMemo(
    () => Math.max(1, ...countryRows.map((r) => r.sessions)),
    [countryRows]
  );

  const dailyBars = useMemo<DailyBarRow[]>(() => {
    if (effectiveSource === "ga4" && hasGa4Daily && ga4DailyTrend && ga4DailyTrend.length > 0) {
      return ga4DailyTrend.slice(-14).map((d) => ({
        dateKey: d.dateKey,
        label: d.label,
        sessions: d.sessions,
        secondaryValue: d.pageViews,
      }));
    }
    return (sheetsDaily ?? []).map((d) => ({
      dateKey: d.dateKey,
      label: d.label,
      sessions: d.sessions,
      secondaryValue: d.leads,
    }));
  }, [effectiveSource, hasGa4Daily, ga4DailyTrend, sheetsDaily]);

  const maxDailySessions = useMemo(
    () => Math.max(1, ...dailyBars.map((d) => d.sessions)),
    [dailyBars]
  );

  const totalDailySessions = useMemo(
    () => dailyBars.reduce((sum, d) => sum + d.sessions, 0),
    [dailyBars]
  );

  const activeDay = useMemo(() => {
    if (dailyBars.length === 0) return null;
    if (hoveredDayKey) {
      return dailyBars.find((d) => d.dateKey === hoveredDayKey) ?? dailyBars.at(-1) ?? null;
    }
    return dailyBars.at(-1) ?? null;
  }, [dailyBars, hoveredDayKey]);

  const channelSlices = useMemo<DonutSlice[]>(() => {
    if (effectiveSource === "ga4" && ga4Channels && ga4Channels.length > 0) {
      return ga4Channels.slice(0, 6).map((ch, idx) => ({
        label: ch.channel,
        value: ch.sessions,
        color: getChannelColor(ch.channel, idx),
      }));
    }
    return (sheetsChannels ?? []).slice(0, 6).map((ch, idx) => ({
      label: ch.channel,
      value: ch.sessions,
      leads: ch.leads,
      color: getChannelColor(ch.channel, idx),
    }));
  }, [effectiveSource, ga4Channels, sheetsChannels]);

  const totalChannelSessions = useMemo(
    () => channelSlices.reduce((sum, c) => sum + c.value, 0),
    [channelSlices]
  );

  const keywordSlices = useMemo<DonutSlice[]>(() => {
    return [
      { label: "Working (Clicks)", value: keywordCounts.working, color: "#059669" },
      { label: "Active Tracking", value: keywordCounts.tracking, color: "#0369A1" },
      { label: "Weak · Replace", value: keywordCounts.weak, color: "#D97706" },
      { label: "Paused", value: keywordCounts.paused, color: "#64748B" },
    ];
  }, [keywordCounts]);

  const totalKeywords =
    keywordCounts.working + keywordCounts.tracking + keywordCounts.weak + keywordCounts.paused;

  const sortedAudits = useMemo(
    () => [...pageAudits].sort((a, b) => b.score - a.score || b.views - a.views),
    [pageAudits]
  );

  return (
    <div className="space-y-4">
      {/* Top Banner with Source Toggle */}
      <div className="adm-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--eq-accent-soft)] text-[var(--eq-accent)]">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-bold">Visual SEO, Traffic &amp; Country Analytics</h3>
            <p className="adm-text-subtle text-[11.5px]">
              Charts showing where visitors come from (country &amp; source), daily traffic trend, and page SEO strength.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="adm-surface-muted inline-flex rounded-xl border p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setCountrySource("sheets")}
              className={cn(
                "cursor-pointer rounded-lg px-2.5 py-1 transition-colors",
                effectiveSource === "sheets"
                  ? "bg-[var(--eq-accent)] text-white"
                  : "adm-text-subtle hover:text-[var(--eq-text)]"
              )}
            >
              Website Visitors ({seoInsights?.totalTrackedSessions ?? 0})
            </button>
            <button
              type="button"
              disabled={!hasGa4Countries}
              onClick={() => setCountrySource("ga4")}
              title={
                hasGa4Countries
                  ? "Show GA4 country & daily report"
                  : "Click Sync GA4 API in GA4, GSC & Trends tab to load GA4 country data"
              }
              className={cn(
                "cursor-pointer rounded-lg px-2.5 py-1 transition-colors disabled:cursor-not-allowed disabled:opacity-45",
                effectiveSource === "ga4"
                  ? "bg-[var(--eq-accent)] text-white"
                  : "adm-text-subtle hover:text-[var(--eq-text)]"
              )}
            >
              GA4 Live {hasGa4Countries ? "" : "(Sync needed)"}
            </button>
          </div>
          {!hasGa4Countries && onSyncGa4 ? (
            <button
              type="button"
              onClick={onSyncGa4}
              className="adm-surface-muted inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
            >
              <Sparkles className="h-3 w-3 text-[var(--eq-accent)]" aria-hidden="true" />
              <span>Sync GA4 Countries</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Row 1: Country Visitors Chart + Daily Traffic Trend */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Visitor Countries Graph */}
        <section className="adm-card rounded-2xl border p-5 xl:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-bold">
                <Globe className="h-4 w-4 text-[var(--eq-accent)]" aria-hidden="true" />
                <span>Visitors by Country</span>
              </h4>
              <p className="adm-text-subtle mt-0.5 text-xs">
                {effectiveSource === "ga4"
                  ? `Top countries from Google Analytics 4 (last ${ga4Insights?.days ?? 28} days).`
                  : "Countries & cities where your website visitors are coming from."}
              </p>
            </div>
            <div className="text-right">
              <span className="font-mono-num text-lg font-bold">
                {countryRows.length}
              </span>
              <span className="adm-text-subtle block text-[10px] font-semibold uppercase tracking-wider">
                {countryRows.length === 1 ? "Country" : "Countries"}
              </span>
            </div>
          </div>

          {countryRows.length === 0 ? (
            <div className="adm-surface-muted mt-4 rounded-xl border border-dashed p-6 text-center text-xs adm-text-subtle">
              No country visitor logs recorded yet. Country data fills automatically as visitors browse equation14.com or when GA4 API is synced.
            </div>
          ) : (
            <>
              {/* Stacked country share strip */}
              <div className="mt-4">
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--eq-surface-muted)]">
                  {countryRows.slice(0, 8).map((row, idx) => {
                    const badge = getCountryBadge(row.country, idx);
                    const pct =
                      totalCountrySessions > 0
                        ? Math.max(2, (row.sessions / totalCountrySessions) * 100)
                        : 0;
                    return (
                      <div
                        key={row.country}
                        title={`${row.country}: ${row.sessions} sessions (${Math.round(pct)}%)`}
                        style={{ width: `${pct}%`, backgroundColor: badge.color }}
                        className="h-full border-r border-white/25 last:border-r-0"
                      />
                    );
                  })}
                </div>
              </div>

              {/* Horizontal Bar Chart */}
              <div className="mt-4 space-y-2.5">
                {countryRows.slice(0, 8).map((row, idx) => {
                  const badge = getCountryBadge(row.country, idx);
                  const barWidth = Math.max(
                    6,
                    Math.round((row.sessions / maxCountrySessions) * 100)
                  );
                  const sharePct =
                    totalCountrySessions > 0
                      ? Math.round((row.sessions / totalCountrySessions) * 100)
                      : 0;
                  return (
                    <div key={row.country} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="inline-flex h-5 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white"
                            style={{ backgroundColor: badge.color }}
                          >
                            {badge.code}
                          </span>
                          <span className="truncate font-semibold">{row.country}</span>
                          <span className="adm-text-subtle hidden truncate text-[11px] sm:inline">
                            · {row.subtitle}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-mono-num font-bold">
                            {row.sessions.toLocaleString()}
                          </span>
                          <span className="adm-surface-muted font-mono-num rounded-md border px-1.5 py-0.5 text-[10px] font-semibold">
                            {sharePct}%
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--eq-surface-muted)]">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${barWidth}%`, backgroundColor: badge.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Daily Traffic Trend Column Chart */}
        <section className="adm-card flex flex-col justify-between rounded-2xl border p-5 xl:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-bold">
                <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Daily Traffic Graph (Last 14 Days)</span>
              </h4>
              <p className="adm-text-subtle mt-0.5 text-xs">
                {effectiveSource === "ga4" && hasGa4Daily
                  ? "GA4 daily visitor sessions. Hover or tap a bar for exact numbers."
                  : "Website visitor sessions per day (IST). Hover or tap a bar to inspect."}
              </p>
            </div>
            <div className="text-right">
              <span className="font-mono-num text-lg font-bold">
                {totalDailySessions.toLocaleString()}
              </span>
              <span className="adm-text-subtle block text-[10px] font-semibold uppercase tracking-wider">
                14-Day Sessions
              </span>
            </div>
          </div>

          {dailyBars.length === 0 ? (
            <div className="adm-surface-muted mt-4 rounded-xl border border-dashed p-6 text-center text-xs adm-text-subtle">
              No daily traffic data yet.
            </div>
          ) : (
            <div className="mt-4">
              <div className="flex h-40 items-end gap-1.5 rounded-xl bg-[var(--eq-surface-muted)]/60 px-3 pb-2 pt-5">
                {dailyBars.map((d) => {
                  const pct = Math.max(
                    d.sessions > 0 ? 12 : 4,
                    Math.round((d.sessions / maxDailySessions) * 100)
                  );
                  const isSelected = activeDay?.dateKey === d.dateKey;
                  return (
                    <button
                      key={d.dateKey}
                      type="button"
                      onMouseEnter={() => setHoveredDayKey(d.dateKey)}
                      onFocus={() => setHoveredDayKey(d.dateKey)}
                      onClick={() => setHoveredDayKey(d.dateKey)}
                      aria-label={`${d.label}: ${d.sessions} sessions`}
                      className="group flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-1"
                    >
                      <span
                        className={cn(
                          "font-mono-num text-[9.5px] font-bold transition-opacity",
                          d.sessions > 0 || isSelected
                            ? "opacity-100"
                            : "opacity-0 group-hover:opacity-100"
                        )}
                      >
                        {d.sessions}
                      </span>
                      <div className="flex h-24 w-full items-end justify-center">
                        <div
                          className={cn(
                            "w-full max-w-[20px] rounded-t-md transition-all",
                            isSelected
                              ? "bg-[var(--eq-accent)] ring-2 ring-[var(--eq-accent)]/30"
                              : d.sessions > 0
                                ? "bg-sky-500/80 group-hover:bg-[var(--eq-accent)]"
                                : "bg-[var(--eq-border)]"
                          )}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="adm-text-subtle truncate text-[9px] font-medium">
                        {d.label.split(" ")[0]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeDay ? (
                <div className="adm-surface-muted mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[var(--eq-accent)]" />
                    <span className="font-bold">{activeDay.label}</span>
                    <span className="adm-text-subtle font-mono text-[11px]">({activeDay.dateKey})</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span>
                      <strong className="font-mono-num">{activeDay.sessions}</strong>{" "}
                      <span className="adm-text-subtle">sessions</span>
                    </span>
                    <span>
                      <strong className="font-mono-num">{activeDay.secondaryValue}</strong>{" "}
                      <span className="adm-text-subtle">
                        {effectiveSource === "ga4" && hasGa4Daily ? "page views" : "leads"}
                      </span>
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Traffic Sources Donut + Page SEO Score Graph + Keyword Health Donut */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Traffic Sources Donut */}
        <section className="adm-card rounded-2xl border p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-bold">
                <Users className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>Traffic Sources</span>
              </h4>
              <p className="adm-text-subtle text-[11px]">Search vs Direct vs AI / GEO</p>
            </div>
          </div>
          <SvgDonutRing
            slices={channelSlices}
            centerValue={totalChannelSessions.toLocaleString()}
            centerLabel="Sessions"
          />
        </section>

        {/* Page SEO Score Bar Chart */}
        <section className="adm-card rounded-2xl border p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-bold">
                <Layers className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Page SEO Health Graph</span>
              </h4>
              <p className="adm-text-subtle text-[11px]">Score per page (click bar to edit)</p>
            </div>
          </div>
          <div className="space-y-2.5">
            {sortedAudits.slice(0, 6).map((p) => {
              const barCls =
                p.score >= 85
                  ? "bg-emerald-500"
                  : p.score >= 65
                    ? "bg-sky-500"
                    : "bg-amber-500";
              return (
                <button
                  key={p.path}
                  type="button"
                  onClick={() => onSelectPage?.(p.path)}
                  className="block w-full cursor-pointer text-left group"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold group-hover:text-[var(--eq-accent)]">
                      {p.label}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="adm-text-subtle font-mono-num text-[10.5px]">
                        {p.views.toLocaleString()} views
                      </span>
                      <span className="font-mono-num w-9 text-right font-bold">{p.score}%</span>
                    </div>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[var(--eq-surface-muted)]">
                    <div
                      className={cn("h-full rounded-full transition-all", barCls)}
                      style={{ width: `${Math.max(4, p.score)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Keyword Health Donut */}
        <section className="adm-card rounded-2xl border p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-bold">
                <PieChart className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                <span>Keyword Performance</span>
              </h4>
              <p className="adm-text-subtle text-[11px]">Working vs Weak vs Tracking</p>
            </div>
          </div>
          <SvgDonutRing
            slices={keywordSlices}
            centerValue={totalKeywords.toLocaleString()}
            centerLabel="Keywords"
          />
        </section>
      </div>
    </div>
  );
}
