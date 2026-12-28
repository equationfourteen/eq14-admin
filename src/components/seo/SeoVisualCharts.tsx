"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Bot,
  CheckCircle2,
  Clock,
  Eye,
  Globe,
  Layers,
  MapPin,
  MonitorSmartphone,
  Pause,
  PieChart,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  Ga4InsightsSummary,
  SeoEndpointVerification,
  SeoInsightsSummary,
} from "@/types/admin";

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
  aeoGeoStats: {
    homeFaqs: number;
    trainingFaqs: number;
    canvasFaqs: number;
    allowedBots: number;
    totalBots: number;
    targetedTrends: number;
    newTrends: number;
  };
  autoRefreshEnabled: boolean;
  nextRefreshAtMs: number;
  lastLiveSyncAt: string;
  isLiveSyncing: boolean;
  syncingGsc?: boolean;
  endpointVerification?: SeoEndpointVerification | null;
  verifyingEndpoints?: boolean;
  onVerifyEndpoints?: () => void;
  onToggleAutoRefresh: () => void;
  onRefreshNow: () => void;
  onSyncGa4?: () => void;
  onSyncGsc?: (days?: number) => void;
  onResubmitSitemap?: () => void;
  onSelectPage?: (path: string) => void;
  onOpenTrends?: () => void;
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

function getDeviceColor(device: string, idx: number): string {
  const lower = device.toLowerCase();
  if (lower.includes("mobile")) return "#0369A1";
  if (lower.includes("desktop")) return "#059669";
  if (lower.includes("tablet")) return "#D97706";
  return PALETTE.at(idx % PALETTE.length) ?? "#64748B";
}

function formatDurationShort(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem}s`;
}

function formatClockTime(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

function LiveCountdownText({
  targetMs,
  enabled,
}: {
  targetMs: number;
  enabled: boolean;
}) {
  const [nowMs, setNowMs] = useState<number>(() => targetMs - 20 * 60 * 1000);

  useEffect(() => {
    const syncNow = () => setNowMs(Date.now());
    const initTimer = window.setTimeout(syncNow, 0);
    if (!enabled) {
      return () => window.clearTimeout(initTimer);
    }
    const id = window.setInterval(syncNow, 1000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(id);
    };
  }, [enabled, targetMs]);

  if (!enabled) {
    return <span>Auto-refresh paused</span>;
  }
  if (!targetMs || targetMs <= 0) {
    return <span className="font-mono-num">Live sync active · 20:00</span>;
  }

  const remainingSec = Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return (
    <span className="font-mono-num">
      Next live sync: {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
    </span>
  );
}

interface CountryRow {
  country: string;
  sessions: number;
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

      <div className="w-full min-w-0 flex-1 space-y-2">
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
  aeoGeoStats,
  autoRefreshEnabled,
  nextRefreshAtMs,
  lastLiveSyncAt,
  isLiveSyncing,
  syncingGsc,
  endpointVerification,
  verifyingEndpoints,
  onVerifyEndpoints,
  onToggleAutoRefresh,
  onRefreshNow,
  onSyncGa4,
  onSyncGsc,
  onResubmitSitemap,
  onSelectPage,
  onOpenTrends,
}: SeoVisualChartsProps) {
  const ga4Countries = ga4Insights?.countries;
  const ga4DailyTrend = ga4Insights?.dailyTrend;
  const ga4Channels = ga4Insights?.channels;
  const ga4Devices = ga4Insights?.devices;
  const ga4Cities = ga4Insights?.cities;
  const ga4TopPages = ga4Insights?.topPages;

  const sheetsCountries = seoInsights?.countryBreakdown;
  const sheetsDaily = seoInsights?.dailySessions;
  const sheetsChannels = seoInsights?.referrerBreakdown;
  const sheetsDevices = seoInsights?.deviceBreakdown;
  const sheetsBrowsers = seoInsights?.browserBreakdown;
  const sheetsCities = seoInsights?.cityBreakdown;
  const sheetsHourly = seoInsights?.hourlyActivity;
  const sheetsPagePerf = seoInsights?.pagePerformance;
  const keywordMetrics = seoInsights?.keywordMetrics;
  const gscInsights = seoInsights?.gscInsights;
  const gscPagesList = gscInsights?.topPages;
  const gscDailyList = gscInsights?.dailyTrend;
  const gscSitemapsList = gscInsights?.sitemaps;
  const botBreakdownList = seoInsights?.botBreakdown;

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
        subtitle: `${c.activeUsers.toLocaleString()} users · ${c.pageViews.toLocaleString()} views`,
      }));
    }
    return (sheetsCountries ?? []).map((c) => ({
      country: c.country,
      sessions: c.sessions,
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

  const deviceSlices = useMemo<DonutSlice[]>(() => {
    if (effectiveSource === "ga4" && ga4Devices && ga4Devices.length > 0) {
      return ga4Devices.map((d, idx) => ({
        label: d.device.charAt(0).toUpperCase() + d.device.slice(1),
        value: d.sessions,
        color: getDeviceColor(d.device, idx),
      }));
    }
    return (sheetsDevices ?? []).map((d, idx) => ({
      label: d.device,
      value: d.sessions,
      color: getDeviceColor(d.device, idx),
    }));
  }, [effectiveSource, ga4Devices, sheetsDevices]);

  const totalDeviceSessions = useMemo(
    () => deviceSlices.reduce((sum, d) => sum + d.value, 0),
    [deviceSlices]
  );

  const cityRows = useMemo(() => {
    if (effectiveSource === "ga4" && ga4Cities && ga4Cities.length > 0) {
      return ga4Cities
        .filter((c) => c.city && c.city !== "(not set)")
        .slice(0, 6)
        .map((c) => ({
          city: c.city,
          country: c.country,
          sessions: c.sessions,
        }));
    }
    return (sheetsCities ?? []).slice(0, 6).map((c) => ({
      city: c.city,
      country: c.country,
      sessions: c.sessions,
    }));
  }, [effectiveSource, ga4Cities, sheetsCities]);

  const maxCitySessions = useMemo(
    () => Math.max(1, ...cityRows.map((c) => c.sessions)),
    [cityRows]
  );

  const topVisitedPages = useMemo(() => {
    const isContentPath = (p: string) =>
      p && !p.startsWith("/api/") && !p.startsWith("/_next/");
    if (effectiveSource === "ga4" && ga4TopPages && ga4TopPages.length > 0) {
      return ga4TopPages
        .filter((p) => isContentPath(p.pagePath))
        .slice(0, 6)
        .map((p) => ({
          path: p.pagePath,
          views: p.pageViews,
          avgSec: p.avgDurationSec,
          secondary: `${p.activeUsers} users`,
        }));
    }
    return (sheetsPagePerf ?? [])
      .filter((p) => isContentPath(p.pagePath))
      .slice(0, 6)
      .map((p) => ({
        path: p.pagePath,
        views: p.views,
        avgSec: p.avgTimeSeconds,
        secondary: p.leads > 0 ? `${p.leads} leads` : "Organic / Direct",
      }));
  }, [effectiveSource, ga4TopPages, sheetsPagePerf]);

  const maxPageViews = useMemo(
    () => Math.max(1, ...topVisitedPages.map((p) => p.views)),
    [topVisitedPages]
  );

  const hourlyBars = useMemo(() => sheetsHourly ?? [], [sheetsHourly]);
  const maxHourlySessions = useMemo(
    () => Math.max(1, ...hourlyBars.map((h) => h.sessions)),
    [hourlyBars]
  );

  const topSearchQueries = useMemo(
    () => (keywordMetrics ?? []).slice(0, 6),
    [keywordMetrics]
  );
  const maxQueryImpressions = useMemo(
    () => Math.max(1, ...topSearchQueries.map((q) => q.impressions)),
    [topSearchQueries]
  );

  const gscRankedPages = useMemo(() => {
    const merged = new Map<
      string,
      { pagePath: string; clicks: number; impressions: number; ctr: number; position: number | null }
    >();
    for (const p of gscPagesList ?? []) {
      const key = p.pagePath === "/" ? "/" : `${p.pagePath.replace(/\/+$/, "")}/`;
      const prev = merged.get(key);
      if (!prev) {
        merged.set(key, { ...p, pagePath: key });
      } else {
        const clicks = prev.clicks + p.clicks;
        const impressions = prev.impressions + p.impressions;
        merged.set(key, {
          pagePath: key,
          clicks,
          impressions,
          ctr: impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0,
          position:
            prev.position !== null && p.position !== null
              ? Number(((prev.position + p.position) / 2).toFixed(1))
              : prev.position ?? p.position,
        });
      }
    }
    return [...merged.values()]
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
      .slice(0, 6);
  }, [gscPagesList]);
  const maxGscPageImpr = useMemo(
    () => Math.max(1, ...gscRankedPages.map((p) => p.impressions)),
    [gscRankedPages]
  );

  const gscDailyBars = useMemo(
    () => (gscDailyList ?? []).slice(-14),
    [gscDailyList]
  );
  const maxGscDailyImpr = useMemo(
    () => Math.max(1, ...gscDailyBars.map((d) => d.impressions)),
    [gscDailyBars]
  );

  const sitemapSummary = useMemo(() => {
    const sitemaps = gscSitemapsList ?? [];
    const submitted = sitemaps.reduce((s, x) => s + (x.submitted || 0), 0);
    const indexed = sitemaps.reduce((s, x) => s + (x.indexed || 0), 0);
    const errors = sitemaps.reduce((s, x) => s + (x.errors || 0), 0);
    const warnings = sitemaps.reduce((s, x) => s + (x.warnings || 0), 0);
    const lastDownloaded = sitemaps[0]?.lastDownloaded || "";
    const pct = submitted > 0 ? Math.min(100, Math.round((indexed / submitted) * 100)) : 0;
    return { submitted, indexed, errors, warnings, lastDownloaded, pct, count: sitemaps.length };
  }, [gscSitemapsList]);

  const totalFaqs = aeoGeoStats.homeFaqs + aeoGeoStats.trainingFaqs + aeoGeoStats.canvasFaqs;
  const totalTrends = aeoGeoStats.targetedTrends + aeoGeoStats.newTrends;
  const trendCoveragePct =
    totalTrends > 0 ? Math.round((aeoGeoStats.targetedTrends / totalTrends) * 100) : 0;
  const botAccessPct =
    aeoGeoStats.totalBots > 0
      ? Math.round((aeoGeoStats.allowedBots / aeoGeoStats.totalBots) * 100)
      : 0;
  const faqCoveragePct = Math.min(100, Math.round((totalFaqs / 9) * 100));
  const readinessScore = Math.round((botAccessPct + faqCoveragePct + trendCoveragePct) / 3);

  const readinessSlices = useMemo<DonutSlice[]>(
    () => [
      { label: "GEO AI Bots", value: botAccessPct, color: "#7C3AED" },
      { label: "AEO FAQs", value: faqCoveragePct, color: "#0369A1" },
      { label: "Trends Targeted", value: trendCoveragePct, color: "#059669" },
    ],
    [botAccessPct, faqCoveragePct, trendCoveragePct]
  );

  const faqBars = useMemo(
    () => [
      { label: "Home", count: aeoGeoStats.homeFaqs, color: "#0369A1" },
      { label: "Training", count: aeoGeoStats.trainingFaqs, color: "#087F82" },
      { label: "Canvas", count: aeoGeoStats.canvasFaqs, color: "#7C3AED" },
    ],
    [aeoGeoStats.homeFaqs, aeoGeoStats.trainingFaqs, aeoGeoStats.canvasFaqs]
  );
  const maxFaqBarCount = useMemo(
    () => Math.max(1, ...faqBars.map((f) => f.count)),
    [faqBars]
  );

  const botRows = useMemo(() => (botBreakdownList ?? []).slice(0, 5), [botBreakdownList]);
  const maxBotHits = useMemo(() => Math.max(1, ...botRows.map((b) => b.hits)), [botRows]);

  return (
    <div className="space-y-4">
      {/* Top LIVE Status & Auto-Refresh Every 20 Minutes Control Bar */}
      <div className="adm-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3.5">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--eq-accent-soft)] text-[var(--eq-accent)]">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold">Live Visual SEO, Traffic &amp; Country Analytics</h3>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-bold",
                  autoRefreshEnabled
                    ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                    : "border-[var(--eq-border)] bg-[var(--eq-surface-muted)] adm-text-subtle"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    autoRefreshEnabled ? "animate-pulse bg-emerald-500" : "bg-slate-400"
                  )}
                />
                <span>{autoRefreshEnabled ? "LIVE · Every 20m" : "Auto-Refresh Off"}</span>
              </span>
            </div>
            <div className="adm-text-subtle mt-0.5 flex flex-wrap items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" aria-hidden="true" />
                <LiveCountdownText targetMs={nextRefreshAtMs} enabled={autoRefreshEnabled} />
              </span>
              <span>· Last synced: {formatClockTime(lastLiveSyncAt)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleAutoRefresh}
            className="adm-surface-muted inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
            title="Toggle automatic 20-minute live refresh"
          >
            {autoRefreshEnabled ? (
              <Pause className="h-3 w-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            ) : (
              <Play className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            )}
            <span>{autoRefreshEnabled ? "Pause 20m" : "Enable 20m"}</span>
          </button>

          <button
            type="button"
            disabled={isLiveSyncing}
            onClick={onRefreshNow}
            className="adm-surface-muted inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold hover:border-[var(--eq-accent)] disabled:opacity-50"
          >
            <RefreshCw className={cn("h-3 w-3", isLiveSyncing && "animate-spin")} aria-hidden="true" />
            <span>{isLiveSyncing ? "Syncing..." : "Refresh Now"}</span>
          </button>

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
              <span>Sync GA4</span>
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
              <span className="font-mono-num text-lg font-bold">{countryRows.length}</span>
              <span className="adm-text-subtle block text-[10px] font-semibold uppercase tracking-wider">
                {countryRows.length === 1 ? "Country" : "Countries"}
              </span>
            </div>
          </div>

          {countryRows.length === 0 ? (
            <div className="adm-surface-muted adm-text-subtle mt-4 rounded-xl border border-dashed p-6 text-center text-xs">
              No country visitor logs recorded yet. Country data fills automatically as visitors browse equation14.com or when GA4 API is synced.
            </div>
          ) : (
            <>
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
                <TrendingUp
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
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
            <div className="adm-surface-muted adm-text-subtle mt-4 rounded-xl border border-dashed p-6 text-center text-xs">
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
                    <span className="adm-text-subtle font-mono text-[11px]">
                      ({activeDay.dateKey})
                    </span>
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
        <section className="adm-card rounded-2xl border p-5 lg:col-span-4">
          <div className="mb-3">
            <h4 className="flex items-center gap-1.5 text-sm font-bold">
              <Users className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <span>Traffic Sources</span>
            </h4>
            <p className="adm-text-subtle text-[11px]">Search vs Direct vs AI / GEO</p>
          </div>
          <SvgDonutRing
            slices={channelSlices}
            centerValue={totalChannelSessions.toLocaleString()}
            centerLabel="Sessions"
          />
        </section>

        <section className="adm-card rounded-2xl border p-5 lg:col-span-4">
          <div className="mb-3">
            <h4 className="flex items-center gap-1.5 text-sm font-bold">
              <Layers
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>Page SEO Health Graph</span>
            </h4>
            <p className="adm-text-subtle text-[11px]">Score per page (click bar to edit)</p>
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
                  className="group block w-full cursor-pointer text-left"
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

        <section className="adm-card rounded-2xl border p-5 lg:col-span-4">
          <div className="mb-3">
            <h4 className="flex items-center gap-1.5 text-sm font-bold">
              <PieChart
                className="h-4 w-4 text-violet-600 dark:text-violet-400"
                aria-hidden="true"
              />
              <span>Keyword Performance</span>
            </h4>
            <p className="adm-text-subtle text-[11px]">Working vs Weak vs Tracking</p>
          </div>
          <SvgDonutRing
            slices={keywordSlices}
            centerValue={totalKeywords.toLocaleString()}
            centerLabel="Keywords"
          />
        </section>
      </div>

      {/* Row 3: Top Visited Pages & Avg Stay + Devices & Browsers + Top Cities & Peak Hours */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Top Visited Pages & Engagement Stay Time */}
        <section className="adm-card rounded-2xl border p-5 lg:col-span-4">
          <div className="mb-3">
            <h4 className="flex items-center gap-1.5 text-sm font-bold">
              <Eye className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <span>Most Visited Pages &amp; Stay Time</span>
            </h4>
            <p className="adm-text-subtle text-[11px]">Which pages visitors read longest</p>
          </div>

          {topVisitedPages.length === 0 ? (
            <p className="adm-text-subtle py-4 text-xs">No page view data logged yet.</p>
          ) : (
            <div className="space-y-2.5">
              {topVisitedPages.map((p, idx) => {
                const w = Math.max(8, Math.round((p.views / maxPageViews) * 100));
                return (
                  <div key={`${p.path}-${idx}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-mono text-[11px] font-semibold">{p.path}</span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="adm-surface-muted rounded-md border px-1.5 py-0.5 text-[10px] font-semibold">
                          {formatDurationShort(p.avgSec)} avg
                        </span>
                        <span className="font-mono-num font-bold">{p.views.toLocaleString()}</span>
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--eq-surface-muted)]">
                      <div
                        className="h-full rounded-full bg-sky-500"
                        style={{ width: `${w}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Devices & Browsers */}
        <section className="adm-card rounded-2xl border p-5 lg:col-span-4">
          <div className="mb-3">
            <h4 className="flex items-center gap-1.5 text-sm font-bold">
              <MonitorSmartphone
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>Devices &amp; Browsers</span>
            </h4>
            <p className="adm-text-subtle text-[11px]">Mobile vs Desktop audience split</p>
          </div>

          <SvgDonutRing
            slices={deviceSlices}
            centerValue={totalDeviceSessions.toLocaleString()}
            centerLabel="Devices"
          />

          {(sheetsBrowsers?.length ?? 0) > 0 && (
            <div className="mt-4 border-t border-[var(--eq-border)] pt-3">
              <p className="adm-text-subtle mb-2 text-[10.5px] font-bold uppercase tracking-wider">
                Top Browsers
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(sheetsBrowsers ?? []).slice(0, 5).map((b) => (
                  <span
                    key={b.browser}
                    className="adm-surface-muted inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold"
                  >
                    <span>{b.browser}</span>
                    <span className="font-mono-num font-bold text-[var(--eq-accent)]">
                      {b.sessions}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Top Cities & 24-Hour Peak Visiting Hours */}
        <section className="adm-card flex flex-col justify-between rounded-2xl border p-5 lg:col-span-4">
          <div>
            <div className="mb-3">
              <h4 className="flex items-center gap-1.5 text-sm font-bold">
                <MapPin className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>Top Cities &amp; Peak Hours (IST)</span>
              </h4>
              <p className="adm-text-subtle text-[11px]">City reach &amp; active hours of the day</p>
            </div>

            {cityRows.length === 0 ? (
              <p className="adm-text-subtle text-xs">
                City data builds automatically from live traffic &amp; GA4 sync.
              </p>
            ) : (
              <div className="space-y-2">
                {cityRows.slice(0, 4).map((c) => {
                  const w = Math.max(8, Math.round((c.sessions / maxCitySessions) * 100));
                  return (
                    <div key={`${c.city}-${c.country}`} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold">
                          {c.city}
                          {c.country ? (
                            <span className="adm-text-subtle font-normal"> · {c.country}</span>
                          ) : null}
                        </span>
                        <span className="font-mono-num font-bold">{c.sessions}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--eq-surface-muted)]">
                        <div className="h-full rounded-full bg-amber-500" style={{ width: `${w}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 24h Hourly Histogram */}
          {hourlyBars.length > 0 && (
            <div className="mt-4 border-t border-[var(--eq-border)] pt-3">
              <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
                <span className="adm-text-subtle flex items-center gap-1 font-bold uppercase tracking-wider">
                  <Activity className="h-3 w-3" aria-hidden="true" />
                  <span>24h Activity (IST)</span>
                </span>
                <span className="adm-text-subtle font-mono">00h – 23h</span>
              </div>
              <div className="flex h-12 items-end gap-0.5 rounded-lg bg-[var(--eq-surface-muted)]/60 px-1.5 py-1.5">
                {hourlyBars.map((h) => {
                  const pct =
                    h.sessions > 0
                      ? Math.max(18, Math.round((h.sessions / maxHourlySessions) * 100))
                      : 8;
                  return (
                    <div
                      key={h.hour}
                      title={`${h.label} IST: ${h.sessions} sessions`}
                      className={cn(
                        "flex-1 rounded-t-sm transition-all",
                        h.sessions > 0 ? "bg-[var(--eq-accent)]" : "bg-[var(--eq-border)]"
                      )}
                      style={{ height: `${pct}%` }}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Row 4: Search Console Queries & Sitemap Index + AEO / GEO / Trends Readiness */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className="adm-card rounded-2xl border p-5 xl:col-span-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-bold">
                <Search className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>Google Search Console: Top Queries &amp; Sitemap</span>
              </h4>
              <p className="adm-text-subtle text-[11px]">
                {gscInsights
                  ? `${gscInsights.siteUrl} · Last ${gscInsights.days}d Google Search performance`
                  : "Visual impressions vs clicks and Google rank position"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {sitemapSummary.submitted > 0 && (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  Indexed {sitemapSummary.indexed}/{sitemapSummary.submitted} ({sitemapSummary.pct}%)
                </span>
              )}
              {onSyncGsc ? (
                <button
                  type="button"
                  disabled={syncingGsc}
                  onClick={() => onSyncGsc(90)}
                  className="adm-surface-muted inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold hover:border-[var(--eq-accent)] disabled:opacity-50"
                >
                  <RefreshCw className={cn("h-3 w-3", syncingGsc && "animate-spin")} aria-hidden="true" />
                  <span>{syncingGsc ? "Syncing..." : "Sync GSC (90d)"}</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* GSC Summary Strip */}
          {gscInsights && (
            <div className="mb-3 grid grid-cols-4 gap-2">
              <div className="adm-surface-muted rounded-xl border px-2.5 py-2 text-center">
                <span className="adm-text-subtle block text-[10px] font-semibold">Clicks</span>
                <strong className="font-mono-num text-sm text-emerald-700 dark:text-emerald-300">
                  {gscInsights.totals.clicks.toLocaleString()}
                </strong>
              </div>
              <div className="adm-surface-muted rounded-xl border px-2.5 py-2 text-center">
                <span className="adm-text-subtle block text-[10px] font-semibold">Impressions</span>
                <strong className="font-mono-num text-sm">
                  {gscInsights.totals.impressions.toLocaleString()}
                </strong>
              </div>
              <div className="adm-surface-muted rounded-xl border px-2.5 py-2 text-center">
                <span className="adm-text-subtle block text-[10px] font-semibold">Avg Rank</span>
                <strong className="font-mono-num text-sm">
                  {gscInsights.totals.position !== null ? `#${gscInsights.totals.position}` : "—"}
                </strong>
              </div>
              <div className="adm-surface-muted rounded-xl border px-2.5 py-2 text-center">
                <span className="adm-text-subtle block text-[10px] font-semibold">CTR</span>
                <strong className="font-mono-num text-sm">{gscInsights.totals.ctr}%</strong>
              </div>
            </div>
          )}

          {/* Queries OR Top Ranked Pages Fallback */}
          {topSearchQueries.length > 0 ? (
            <div className="space-y-2.5">
              {topSearchQueries.map((q, idx) => {
                const impW = Math.max(8, Math.round((q.impressions / maxQueryImpressions) * 100));
                const clkW =
                  q.impressions > 0 && q.clicks > 0
                    ? Math.max(3, Math.round((q.clicks / maxQueryImpressions) * 100))
                    : 0;
                return (
                  <div key={`${q.keyword}-${q.pagePath}-${idx}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold">{q.keyword}</span>
                      <div className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                        {q.position !== null && (
                          <span className="adm-surface-muted rounded px-1.5 py-0.5 font-bold">
                            #{q.position}
                          </span>
                        )}
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">
                          {q.clicks} clicks
                        </span>
                        <span className="adm-text-subtle">{q.impressions} impr</span>
                      </div>
                    </div>
                    <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--eq-surface-muted)]">
                      <div
                        className="h-full rounded-full bg-sky-500/45"
                        style={{ width: `${impW}%` }}
                      />
                      {clkW > 0 && (
                        <div
                          className="absolute inset-y-0 left-0 rounded-full bg-emerald-500"
                          style={{ width: `${clkW}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : gscRankedPages.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-sky-700 dark:text-sky-300">
                  Ranked Pages in Google Search
                </span>
                <span className="adm-text-subtle">
                  Queries unlock automatically once clicks grow
                </span>
              </div>
              {gscRankedPages.map((p, idx) => {
                const impW = Math.max(8, Math.round((p.impressions / maxGscPageImpr) * 100));
                const clkW =
                  p.impressions > 0 && p.clicks > 0
                    ? Math.max(4, Math.round((p.clicks / maxGscPageImpr) * 100))
                    : 0;
                return (
                  <div key={`${p.pagePath}-${idx}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-mono text-[11px] font-semibold">
                        {p.pagePath}
                      </span>
                      <div className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                        {p.position !== null && (
                          <span className="adm-surface-muted rounded px-1.5 py-0.5 font-bold">
                            #{p.position}
                          </span>
                        )}
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">
                          {p.clicks} clicks
                        </span>
                        <span className="adm-text-subtle">{p.impressions} impr</span>
                      </div>
                    </div>
                    <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--eq-surface-muted)]">
                      <div
                        className="h-full rounded-full bg-sky-500/45"
                        style={{ width: `${impW}%` }}
                      />
                      {clkW > 0 && (
                        <div
                          className="absolute inset-y-0 left-0 rounded-full bg-emerald-500"
                          style={{ width: `${clkW}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="adm-surface-muted adm-text-subtle rounded-xl border border-dashed p-5 text-center text-xs">
              Click <strong>Sync GSC (90d)</strong> above (or upload Search Console CSV in <strong>GA4, GSC &amp; Trends</strong>) to load live query &amp; page rankings.
            </div>
          )}

          {/* Mini Daily Search Impressions Trend + Sitemap Crawl Bar */}
          {(gscDailyBars.length > 0 || sitemapSummary.count > 0) && (
            <div className="mt-4 space-y-3 border-t border-[var(--eq-border)] pt-3">
              {gscDailyBars.length > 0 && (
                <div>
                  <div className="mb-1 flex items-center justify-between text-[10.5px]">
                    <span className="adm-text-subtle font-bold uppercase tracking-wider">
                      Google Search Daily Impressions
                    </span>
                    <span className="adm-text-subtle font-mono">
                      Last {gscDailyBars.length}d
                    </span>
                  </div>
                  <div className="flex h-10 items-end gap-1 rounded-lg bg-[var(--eq-surface-muted)]/60 px-2 py-1">
                    {gscDailyBars.map((d) => {
                      const pct =
                        d.impressions > 0
                          ? Math.max(18, Math.round((d.impressions / maxGscDailyImpr) * 100))
                          : 8;
                      return (
                        <div
                          key={d.dateKey}
                          title={`${d.label}: ${d.impressions} impressions, ${d.clicks} clicks`}
                          className={cn(
                            "flex-1 rounded-t-sm",
                            d.clicks > 0
                              ? "bg-emerald-500"
                              : d.impressions > 0
                                ? "bg-sky-500"
                                : "bg-[var(--eq-border)]"
                          )}
                          style={{ height: `${pct}%` }}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {sitemapSummary.count > 0 && (
                <div className="adm-surface-muted flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs">
                  <div>
                    <p className="font-bold">sitemap.xml Status</p>
                    <p className="adm-text-subtle text-[10.5px]">
                      {sitemapSummary.submitted} URLs submitted · {sitemapSummary.indexed} indexed ·{" "}
                      {sitemapSummary.errors} errors
                      {sitemapSummary.lastDownloaded
                        ? ` · Downloaded ${sitemapSummary.lastDownloaded.slice(0, 10)}`
                        : ""}
                    </p>
                  </div>
                  {onResubmitSitemap ? (
                    <button
                      type="button"
                      disabled={syncingGsc}
                      onClick={onResubmitSitemap}
                      className="adm-surface inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold hover:border-[var(--eq-accent)] disabled:opacity-50"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      <span>Resubmit Sitemap</span>
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="adm-card rounded-2xl border p-5 xl:col-span-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-bold">
                <Bot className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                <span>AEO, GEO AI Bots &amp; Trends Readiness</span>
              </h4>
              <p className="adm-text-subtle text-[11px]">
                Visual readiness score, FAQ schema distribution &amp; live AI/search bot checks
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {onOpenTrends ? (
                <button
                  type="button"
                  onClick={onOpenTrends}
                  className="adm-surface-muted inline-flex h-7 cursor-pointer items-center rounded-lg border px-2.5 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
                >
                  Explore Trends
                </button>
              ) : null}
              {onVerifyEndpoints ? (
                <button
                  type="button"
                  disabled={verifyingEndpoints}
                  onClick={onVerifyEndpoints}
                  className="adm-surface-muted inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold hover:border-[var(--eq-accent)] disabled:opacity-50"
                >
                  <RefreshCw
                    className={cn("h-3 w-3", verifyingEndpoints && "animate-spin")}
                    aria-hidden="true"
                  />
                  <span>{verifyingEndpoints ? "Checking..." : "Check Live Site"}</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Live Endpoint Verification Status Pills */}
          {endpointVerification && (
            <div className="mb-3 flex flex-wrap gap-1.5 text-[10.5px]">
              {[
                {
                  label: `robots.txt (${endpointVerification.checks.robotsTxt.status || "—"})`,
                  ok: endpointVerification.checks.robotsTxt.ok,
                },
                {
                  label: `llms.txt (${Math.round(endpointVerification.checks.llmsTxt.bytes / 100) / 10}KB)`,
                  ok: endpointVerification.checks.llmsTxt.ok,
                },
                {
                  label: `sitemap (${endpointVerification.checks.sitemapXml.urls} URLs)`,
                  ok: endpointVerification.checks.sitemapXml.ok,
                },
                {
                  label: "FAQPage Schema",
                  ok: endpointVerification.checks.faqSchema.ok,
                },
                {
                  label: "Org Schema",
                  ok: endpointVerification.checks.orgSchema.ok,
                },
                {
                  label: "GA4 Tag",
                  ok: endpointVerification.checks.ga4Tag.ok,
                },
              ].map((chk) => (
                <span
                  key={chk.label}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold",
                    chk.ok
                      ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                      : "border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                  )}
                >
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>{chk.label}</span>
                </span>
              ))}
            </div>
          )}

          {/* Graph 1: Combined Readiness Donut + 3 Pillar Bars */}
          <div className="adm-surface-muted rounded-xl border p-3.5">
            <SvgDonutRing
              slices={readinessSlices}
              centerValue={`${readinessScore}%`}
              centerLabel="Readiness"
            />
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--eq-border)] pt-2.5 text-[11px]">
              <div>
                <span className="adm-text-subtle block text-[10px]">GEO AI Crawlers</span>
                <strong className="font-mono-num text-violet-700 dark:text-violet-300">
                  {aeoGeoStats.allowedBots}/{aeoGeoStats.totalBots} ({botAccessPct}%)
                </strong>
              </div>
              <div>
                <span className="adm-text-subtle block text-[10px]">AEO FAQs</span>
                <strong className="font-mono-num text-sky-700 dark:text-sky-300">
                  {totalFaqs} live
                </strong>
              </div>
              <div>
                <span className="adm-text-subtle block text-[10px]">Trends Captured</span>
                <strong className="font-mono-num text-emerald-700 dark:text-emerald-300">
                  {aeoGeoStats.targetedTrends}/{totalTrends} ({trendCoveragePct}%)
                </strong>
              </div>
            </div>
          </div>

          {/* Graph 2 & 3: AEO FAQ Column Chart + Live Bot Crawl Activity Graph */}
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* FAQ Vertical Bar Chart */}
            <div className="adm-surface-muted rounded-xl border p-3">
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="font-bold">AEO FAQs by Page</span>
                <span className="adm-text-subtle font-mono">{totalFaqs} total</span>
              </div>
              <div className="flex h-24 items-end gap-3 px-2 pt-3">
                {faqBars.map((f) => {
                  const pct = Math.max(18, Math.round((f.count / maxFaqBarCount) * 100));
                  return (
                    <div
                      key={f.label}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                    >
                      <span className="font-mono-num text-[11px] font-bold">{f.count}</span>
                      <div className="flex h-14 w-full items-end justify-center">
                        <div
                          className="w-full max-w-[34px] rounded-t-md transition-all"
                          style={{ height: `${pct}%`, backgroundColor: f.color }}
                        />
                      </div>
                      <span className="adm-text-subtle text-[10px] font-semibold">{f.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Bot & Crawler Hits Graph */}
            <div className="adm-surface-muted rounded-xl border p-3">
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="font-bold">Live Bot &amp; Crawler Hits</span>
                <span className="adm-text-subtle font-mono">
                  {botRows.reduce((s, b) => s + b.hits, 0)} hits
                </span>
              </div>
              {botRows.length === 0 ? (
                <p className="adm-text-subtle py-4 text-center text-[11px]">
                  No crawler visits logged yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {botRows.map((b) => {
                    const w = Math.max(10, Math.round((b.hits / maxBotHits) * 100));
                    const barColor =
                      b.category === "ai"
                        ? "#7C3AED"
                        : b.category === "search"
                          ? "#059669"
                          : "#0369A1";
                    return (
                      <div key={b.bot} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="truncate font-semibold">{b.bot}</span>
                          <span className="font-mono-num font-bold">{b.hits}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--eq-border)]">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${w}%`, backgroundColor: barColor }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
