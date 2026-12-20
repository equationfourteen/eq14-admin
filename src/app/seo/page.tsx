"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Bot,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  HelpCircle,
  PauseCircle,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  SearchCheck,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
} from "lucide-react";
import {
  adminActions,
  getApiBaseUrl,
  resolveMediaUrl,
  useAdminState,
  usePermission,
} from "@/lib/adminStore";
import { DEFAULT_LLMS_TXT } from "@/lib/defaults";
import { cn } from "@/lib/utils";
import type {
  MarketTrendSuggestion,
  SeoConfig,
  SeoKeywordEntry,
  SeoKeywordStatus,
} from "@/types/admin";

type WorkspaceTab = "analysis" | "seo" | "rankings" | "aeo" | "geo";
type KeywordFilter = "all" | "performing" | "underperforming" | "paused";
type FaqKey = "home" | "training" | "canvas";

const DEFAULT_TREND_SEEDS = [
  "corporate training india",
  "leadership development workshop",
  "ai skills training corporate",
  "corporate retreat india",
  "executive coaching cxo",
];

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let curr = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        curr += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(curr.trim());
      curr = "";
    } else {
      curr += ch;
    }
  }
  out.push(curr.trim());
  return out;
}

function parseGscCsvText(csvText: string) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (names: string[]) =>
    headers.findIndex((h) => names.some((n) => h.includes(n)));

  const qIdx = findCol(["top queries", "query", "keyword", "search term"]);
  const pIdx = findCol(["top pages", "page", "url", "landing"]);
  const cIdx = findCol(["clicks"]);
  const iIdx = findCol(["impressions"]);
  const ctrIdx = findCol(["ctr"]);
  const posIdx = findCol(["position", "rank"]);

  const keywordCol = qIdx >= 0 ? qIdx : 0;
  const rows: Array<{
    keyword: string;
    pagePath?: string;
    clicks: number;
    impressions: number;
    ctr?: number;
    position?: number | null;
  }> = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const kw = (cols[keywordCol] || "").trim();
    if (!kw) continue;
    const rawCtr = ctrIdx >= 0 ? cols[ctrIdx] || "0" : "0";
    const ctrNum = Number.parseFloat(rawCtr.replace("%", "")) || 0;
    const normalizedCtr = rawCtr.includes("%") ? ctrNum / 100 : ctrNum;
    const posVal = posIdx >= 0 ? Number.parseFloat(cols[posIdx] || "") : Number.NaN;

    rows.push({
      keyword: kw,
      pagePath: pIdx >= 0 ? cols[pIdx] || "/" : "/",
      clicks: cIdx >= 0 ? Math.max(0, Math.round(Number(cols[cIdx] || 0))) : 0,
      impressions: iIdx >= 0 ? Math.max(0, Math.round(Number(cols[iIdx] || 0))) : 0,
      ctr: Number.isFinite(normalizedCtr) ? normalizedCtr : 0,
      position: Number.isFinite(posVal) ? posVal : null,
    });
  }
  return rows;
}

function statusBadgeMeta(status: SeoKeywordStatus) {
  switch (status) {
    case "performing":
      return {
        label: "Performing · Keep",
        cls: "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
      };
    case "underperforming":
      return {
        label: "Low Search · Replace",
        cls: "border-amber-500/35 bg-amber-500/14 text-amber-800 dark:text-amber-300",
      };
    case "paused":
      return {
        label: "Paused",
        cls: "border-[var(--eq-border)] bg-[var(--eq-surface-muted)] adm-text-muted",
      };
    default:
      return {
        label: "Active Tag",
        cls: "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300",
      };
  }
}

export default function SeoAeoGeoPage() {
  const { seoConfig, seoInsights, dbStatus } = useAdminState();
  const canWrite = usePermission("seo:write");

  const [draft, setDraft] = useState<SeoConfig>(seoConfig);
  const [syncedSnapshot, setSyncedSnapshot] = useState<SeoConfig>(seoConfig);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("analysis");
  const [selectedPath, setSelectedPath] = useState<string>("/");
  const [kwFilter, setKwFilter] = useState<KeywordFilter>("all");
  const [newKeywordText, setNewKeywordText] = useState("");
  const [swapTargetKw, setSwapTargetKw] = useState<string | null>(null);
  const [swapReplacement, setSwapReplacement] = useState("");

  const [activeFaqKey, setActiveFaqKey] = useState<FaqKey>("home");
  const [newCrawlerName, setNewCrawlerName] = useState("");

  const [saving, setSaving] = useState(false);
  const [ogUploading, setOgUploading] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    tone: "success" | "error" | "info";
    text: string;
  } | null>(null);

  // Rankings & Trends state
  const [gscSiteUrl, setGscSiteUrl] = useState(
    seoConfig.gscConfig?.siteUrl || "https://equation14.com/"
  );
  const [gscToken, setGscToken] = useState("");
  const [gscDays, setGscDays] = useState(28);
  const [syncingGsc, setSyncingGsc] = useState(false);

  const [trendCountry, setTrendCountry] = useState<"in" | "us" | "gb" | "ae" | "sg">("in");
  const [customSeedInput, setCustomSeedInput] = useState("");
  const [trendTargetPath, setTrendTargetPath] = useState<string>("/");
  const [loadingTrends, setLoadingTrends] = useState(false);
  const [trendsResult, setTrendsResult] = useState<{
    fetchedAt: string;
    suggestions: MarketTrendSuggestion[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (seoConfig !== syncedSnapshot) {
    setSyncedSnapshot(seoConfig);
    setDraft(seoConfig);
    setGscSiteUrl(seoConfig.gscConfig?.siteUrl || "https://equation14.com/");
  }

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(seoConfig),
    [draft, seoConfig]
  );

  const selectedPage =
    draft.pages.find((p) => p.path === selectedPath) ?? draft.pages[0];

  const allStats = useMemo(() => {
    const allKw = draft.pages.flatMap((p) => p.keywords);
    const lowCount = allKw.filter((k) => k.status === "underperforming").length;
    const performingCount = allKw.filter(
      (k) => k.status === "performing" || k.status === "active"
    ).length;
    const allowedBots = draft.geo.aiCrawlers.filter((b) => b.allow).length;
    const totalFaqs =
      draft.aeo.faqs.home.items.length +
      draft.aeo.faqs.training.items.length +
      draft.aeo.faqs.canvas.items.length;
    return {
      routes: draft.pages.length,
      performingCount,
      lowCount,
      rankedQueries: seoInsights?.keywordMetrics.length ?? 0,
      allowedBots,
      totalBots: draft.geo.aiCrawlers.length,
      totalFaqs,
    };
  }, [draft, seoInsights]);

  const keywordAnalysis = useMemo(() => {
    const rows = (seoInsights?.keywordMetrics || []).map((row) => {
      const impressions = Number(row.impressions || 0);
      const clicks = Number(row.clicks || 0);
      const ctr = row.ctr || (impressions > 0 ? clicks / impressions : 0);
      return { ...row, impressions, clicks, ctr };
    });
    const byClicks = [...rows].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);
    const working = rows
      .filter((r) => r.clicks > 0 || r.impressions > 0)
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
      .slice(0, 12);
    const notWorking = rows
      .filter((r) => r.impressions >= 10 && r.clicks === 0)
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 12);
    const notRanking = rows
      .filter((r) => r.impressions === 0 && r.clicks === 0)
      .slice(0, 12);
    const maxClicks = Math.max(...rows.map((r) => r.clicks), 1);
    const maxImpressions = Math.max(...rows.map((r) => r.impressions), 1);
    const tagSummary = draft.pages.map((page) => {
      const keywords = page.keywords || [];
      return {
        path: page.path,
        label: page.label,
        total: keywords.length,
        performing: keywords.filter((k) => k.status === "performing" || k.status === "active").length,
        underperforming: keywords.filter((k) => k.status === "underperforming").length,
        paused: keywords.filter((k) => k.status === "paused").length,
      };
    });
    return { rows, byClicks, working, notWorking, notRanking, maxClicks, maxImpressions, tagSummary };
  }, [seoInsights, draft.pages]);

  const handlePublish = async (nextConfig: SeoConfig = draft) => {
    if (!canWrite) {
      setStatusBanner({ tone: "error", text: "Read-only permission: seo:write required to save." });
      return;
    }
    setSaving(true);
    setStatusBanner(null);
    const result = await adminActions.saveSeoConfig(nextConfig);
    setSaving(false);
    if (!result.ok) {
      setStatusBanner({ tone: "error", text: result.error || "Failed to save SEO config." });
      return;
    }
    setStatusBanner({
      tone: "success",
      text: "Saved to Google Sheets seo_config. Public API (/api/public/content, /llms.txt, /robots.txt, /sitemap.xml) updated live.",
    });
  };

  const updatePage = (path: string, updater: (prev: typeof selectedPage) => typeof selectedPage) => {
    setDraft((prev) => ({
      ...prev,
      pages: prev.pages.map((p) => (p.path === path ? updater(p) : p)),
    }));
  };

  const handleAddKeyword = (targetPath: string, rawKeyword: string, source: SeoKeywordEntry["source"] = "manual") => {
    const clean = rawKeyword.trim();
    if (!clean) return;
    const targetPage = draft.pages.find((p) => p.path === targetPath);
    if (!targetPage) return;
    if (targetPage.keywords.some((k) => k.keyword.toLowerCase() === clean.toLowerCase())) {
      setStatusBanner({ tone: "info", text: `"${clean}" is already assigned to ${targetPage.label}.` });
      return;
    }
    const entry: SeoKeywordEntry = {
      keyword: clean,
      status: "active",
      source,
      impressions: 0,
      clicks: 0,
      position: null,
      ctr: 0,
      updatedAt: new Date().toISOString(),
    };
    updatePage(targetPath, (p) => ({
      ...p,
      keywords: [entry, ...p.keywords],
    }));
    setStatusBanner({ tone: "info", text: `Added "${clean}" to ${targetPage.label}. Click Save & Publish to persist.` });
  };

  const handleReplaceKeyword = (targetPath: string, oldKeyword: string, newKeyword: string) => {
    const cleanNew = newKeyword.trim();
    if (!cleanNew || cleanNew.toLowerCase() === oldKeyword.trim().toLowerCase()) return;
    const nowIso = new Date().toISOString();
    updatePage(targetPath, (p) => ({
      ...p,
      keywords: p.keywords.map((k) =>
        k.keyword === oldKeyword
          ? {
              ...k,
              keyword: cleanNew,
              status: "active",
              source: "trend",
              impressions: 0,
              clicks: 0,
              position: null,
              ctr: 0,
              replacedFrom: oldKeyword,
              updatedAt: nowIso,
            }
          : k
      ),
    }));
    setSwapTargetKw(null);
    setSwapReplacement("");
    setStatusBanner({
      tone: "info",
      text: `Swapped "${oldKeyword}" → "${cleanNew}". Click Save & Publish to push live.`,
    });
  };

  const handleSwapWeakestOnPage = (targetPath: string, newKeyword: string) => {
    const page = draft.pages.find((p) => p.path === targetPath);
    if (!page) return;
    const weak =
      page.keywords.find((k) => k.status === "underperforming") ||
      page.keywords.find((k) => k.status === "paused");
    if (!weak) {
      handleAddKeyword(targetPath, newKeyword, "trend");
      return;
    }
    handleReplaceKeyword(targetPath, weak.keyword, newKeyword);
  };

  const handleFetchTrends = async (seeds: string[]) => {
    setLoadingTrends(true);
    setStatusBanner(null);
    const res = await adminActions.fetchMarketTrends(seeds, trendCountry);
    setLoadingTrends(false);
    if (!res.ok) {
      setStatusBanner({ tone: "error", text: res.error || "Failed to fetch live market trends." });
      return;
    }
    setTrendsResult({
      fetchedAt: res.fetchedAt || new Date().toISOString(),
      suggestions: res.suggestions || [],
    });
  };

  const handleGscApiSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncingGsc(true);
    setStatusBanner(null);
    const res = await adminActions.syncGscApi(gscSiteUrl, gscToken, gscDays);
    setSyncingGsc(false);
    if (!res.ok) {
      setStatusBanner({ tone: "error", text: res.error || "GSC sync failed." });
      return;
    }
    setStatusBanner({
      tone: "success",
      text: `Synced ${res.importedCount ?? 0} real Google Search Console queries and re-scored page keywords.`,
    });
  };

  const handleCsvUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const rows = parseGscCsvText(text);
    if (rows.length === 0) {
      setStatusBanner({
        tone: "error",
        text: "Could not parse GSC rows. Ensure the CSV has columns like Top queries, Clicks, Impressions, CTR, Position.",
      });
      event.target.value = "";
      return;
    }
    setSyncingGsc(true);
    const res = await adminActions.importGscRows(rows, true);
    setSyncingGsc(false);
    event.target.value = "";
    if (!res.ok) {
      setStatusBanner({ tone: "error", text: res.error || "CSV import failed." });
      return;
    }
    setStatusBanner({
      tone: "success",
      text: `Imported ${res.importedCount ?? rows.length} GSC rows from "${file.name}". Performing vs Low-Search tags updated automatically.`,
    });
  };

  const handleOgUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !selectedPage) return;
    setOgUploading(true);
    setStatusBanner(null);
    const res = await adminActions.uploadSiteBuilderMedia(file);
    setOgUploading(false);
    if (!res.ok || !res.mediaUrl) {
      setStatusBanner({ tone: "error", text: res.error || "OG image upload failed." });
      return;
    }
    updatePage(selectedPage.path, (page) => ({ ...page, ogImage: res.mediaUrl as string }));
    setStatusBanner({
      tone: "success",
      text: `Uploaded OG image for ${selectedPage.path}. Save & Publish to apply.`,
    });
  };

  const handleTriggerRebuild = async () => {
    setStatusBanner(null);
    const res = await adminActions.triggerSeoRebuild();
    if (!res.ok) {
      setStatusBanner({ tone: "error", text: res.error || "Static rebuild webhook failed." });
      return;
    }
    setStatusBanner({
      tone: "success",
      text: `Static site rebuild webhook triggered cleanly (HTTP ${res.status}).`,
    });
  };

  const filteredKeywords = useMemo(() => {
    if (!selectedPage) return [];
    if (kwFilter === "all") return selectedPage.keywords;
    return selectedPage.keywords.filter((k) => k.status === kwFilter);
  }, [selectedPage, kwFilter]);

  const apiBase = getApiBaseUrl();

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header Bar */}
      <div className="adm-card relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-2xl border p-5">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{
            backgroundImage:
              "linear-gradient(90deg, var(--eq-accent), var(--eq-secondary), var(--eq-gold))",
          }}
        />
        <div className="flex items-center gap-3">
          <span className="adm-accent-soft inline-flex h-10 w-10 items-center justify-center rounded-xl">
            <SearchCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold">SEO, AEO &amp; GEO Command Center</h2>
            <p className="adm-text-subtle text-xs">
              Control page metadata, swap low-performing keywords with trending market terms, manage Answer Engine FAQs &amp; edit <code className="font-mono">llms.txt</code> ({dbStatus === "connected" ? "Google Sheets Live" : "Standby"}).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isDirty && (
            <span className="rounded-lg border border-amber-500/35 bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              Unsaved changes
            </span>
          )}
          {canWrite && (
            <button
              type="button"
              disabled={saving || !canWrite}
              onClick={() => void handlePublish()}
              className="adm-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
              <span>{saving ? "Publishing..." : "Save & Publish"}</span>
            </button>
          )}
        </div>
      </div>

      {statusBanner && (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold",
            statusBanner.tone === "success"
              ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
              : statusBanner.tone === "error"
                ? "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                : "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300"
          )}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="cursor-pointer underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="adm-card rounded-2xl border p-4">
          <p className="adm-text-subtle text-[11px] font-semibold uppercase">Managed Routes</p>
          <p className="font-mono-num mt-1 text-2xl font-bold">{allStats.routes}</p>
          <p className="adm-text-muted text-[11px]">Static + runtime synced</p>
        </div>
        <div className="adm-card rounded-2xl border p-4">
          <p className="adm-text-subtle text-[11px] font-semibold uppercase">Active / Performing</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {allStats.performingCount}
          </p>
          <p className="adm-text-muted text-[11px]">Protected search tags</p>
        </div>
        <div className="adm-card rounded-2xl border p-4">
          <p className="adm-text-subtle text-[11px] font-semibold uppercase">Low-Search Flags</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
            {allStats.lowCount}
          </p>
          <p className="adm-text-muted text-[11px]">Ready for 1-click swap</p>
        </div>
        <div className="adm-card rounded-2xl border p-4">
          <p className="adm-text-subtle text-[11px] font-semibold uppercase">Verified Queries</p>
          <p className="font-mono-num mt-1 text-2xl font-bold">{allStats.rankedQueries}</p>
          <p className="adm-text-muted text-[11px]">GSC + Search referrers</p>
        </div>
        <div className="adm-card rounded-2xl border p-4">
          <p className="adm-text-subtle text-[11px] font-semibold uppercase">AEO FAQs / AI Bots</p>
          <p className="font-mono-num mt-1 text-2xl font-bold">
            {allStats.totalFaqs} <span className="adm-text-muted text-sm">/ {allStats.allowedBots}</span>
          </p>
          <p className="adm-text-muted text-[11px]">JSON-LD + robots.txt</p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="adm-card flex flex-wrap gap-1.5 rounded-2xl border p-2">
        {[
          { id: "analysis" as const, label: "Analysis", icon: SearchCheck },
          { id: "seo" as const, label: "SEO Pages & Keywords", icon: Tag },
          { id: "rankings" as const, label: "Rankings & Market Trends", icon: TrendingUp },
          { id: "aeo" as const, label: "AEO (FAQ & Schema)", icon: HelpCircle },
          { id: "geo" as const, label: "GEO (llms.txt & AI Bots)", icon: Bot },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors",
                active
                  ? "adm-pill-active"
                  : "adm-text-muted hover:bg-[var(--eq-surface-muted)]"
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 0: ANALYSIS */}
      {activeTab === "analysis" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="adm-card rounded-2xl border p-5">
              <p className="adm-text-muted text-xs font-medium">Tracked keywords</p>
              <p className="font-mono-num mt-2 text-3xl font-semibold">{keywordAnalysis.rows.length}</p>
              <p className="adm-text-subtle mt-1 text-xs">From Search Console sync and captured search queries</p>
            </div>
            <div className="adm-card rounded-2xl border p-5">
              <p className="adm-text-muted text-xs font-medium">Working keywords</p>
              <p className="font-mono-num mt-2 text-3xl font-semibold text-emerald-700 dark:text-emerald-300">{keywordAnalysis.working.length}</p>
              <p className="adm-text-subtle mt-1 text-xs">Getting impressions or clicks</p>
            </div>
            <div className="adm-card rounded-2xl border p-5">
              <p className="adm-text-muted text-xs font-medium">Need attention</p>
              <p className="font-mono-num mt-2 text-3xl font-semibold text-amber-700 dark:text-amber-300">{keywordAnalysis.notWorking.length}</p>
              <p className="adm-text-subtle mt-1 text-xs">High impressions but no clicks</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <section className="adm-card rounded-2xl border p-5 sm:p-6 xl:col-span-7">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold tracking-tight">Most searched keywords</h3>
                  <p className="adm-text-subtle mt-0.5 text-xs">Top queries by clicks and impressions</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("rankings")}
                  className="adm-text-subtle text-xs font-medium hover:text-[var(--eq-accent)]"
                >
                  Open rankings
                </button>
              </div>

              {keywordAnalysis.byClicks.length === 0 ? (
                <p className="adm-surface-muted adm-text-subtle mt-4 rounded-xl border border-dashed px-4 py-8 text-sm">
                  No keyword data yet. Sync Google Search Console or import a GSC CSV in Rankings & Market Trends.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {keywordAnalysis.byClicks.slice(0, 10).map((row) => (
                    <div key={row.id} className="grid grid-cols-12 items-center gap-3">
                      <div className="col-span-12 min-w-0 sm:col-span-5">
                        <p className="truncate text-sm font-medium">{row.keyword}</p>
                        <p className="adm-text-subtle truncate text-[11px]">{row.pagePath} · {row.source}</p>
                      </div>
                      <div className="col-span-8 sm:col-span-5">
                        <div className="adm-surface-muted h-2 w-full overflow-hidden rounded-full">
                          <div className="h-full rounded-full bg-[#0369A1]" style={{ width: `${Math.max((row.clicks / keywordAnalysis.maxClicks) * 100, row.impressions > 0 ? 6 : 0)}%` }} />
                        </div>
                      </div>
                      <div className="col-span-4 text-right sm:col-span-2">
                        <p className="font-mono-num text-xs font-semibold">{row.clicks} clicks</p>
                        <p className="adm-text-subtle font-mono-num text-[11px]">{row.impressions} impr</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="adm-card rounded-2xl border p-5 sm:p-6 xl:col-span-5">
              <h3 className="text-sm font-semibold tracking-tight">Keyword status</h3>
              <p className="adm-text-subtle mt-0.5 text-xs">What to keep, fix, or replace</p>

              <div className="mt-4 space-y-4">
                <div>
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Working</p>
                  <div className="mt-2 space-y-1.5">
                    {keywordAnalysis.working.length === 0 ? (
                      <p className="adm-text-subtle text-xs">No working keywords yet.</p>
                    ) : (
                      keywordAnalysis.working.slice(0, 5).map((row) => (
                        <div key={row.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate">{row.keyword}</span>
                          <span className="font-mono-num adm-text-muted shrink-0">{row.clicks}c / {row.impressions}i</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="border-t border-[var(--eq-border)] pt-4">
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-300">Not working (seen, no clicks)</p>
                  <div className="mt-2 space-y-1.5">
                    {keywordAnalysis.notWorking.length === 0 ? (
                      <p className="adm-text-subtle text-xs">No underperforming search queries found.</p>
                    ) : (
                      keywordAnalysis.notWorking.slice(0, 5).map((row) => (
                        <div key={row.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate">{row.keyword}</span>
                          <span className="font-mono-num adm-text-muted shrink-0">{row.impressions} impr</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="border-t border-[var(--eq-border)] pt-4">
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">No data yet</p>
                  <p className="adm-text-subtle mt-1 text-xs">
                    {keywordAnalysis.notRanking.length} tracked keywords have no impressions/clicks recorded.
                  </p>
                </div>
              </div>
            </section>
          </div>

          <section className="adm-card rounded-2xl border p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold tracking-tight">SEO / AEO / GEO tag health</h3>
                <p className="adm-text-subtle mt-0.5 text-xs">How your configured tags are performing by page</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("seo")}
                className="adm-text-subtle text-xs font-medium hover:text-[var(--eq-accent)]"
              >
                Manage tags
              </button>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-[var(--eq-border)] text-xs font-medium">
                  <tr className="adm-text-muted">
                    <th className="px-3 py-2 font-medium">Page</th>
                    <th className="px-3 py-2 font-medium">Tags</th>
                    <th className="px-3 py-2 font-medium">Working</th>
                    <th className="px-3 py-2 font-medium">Needs replacement</th>
                    <th className="px-3 py-2 font-medium">Paused</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--eq-border)]">
                  {keywordAnalysis.tagSummary.map((row) => (
                    <tr key={row.path} className="hover:bg-slate-500/5">
                      <td className="px-3 py-2">
                        <p className="font-medium">{row.label}</p>
                        <p className="adm-text-subtle font-mono text-[11px]">{row.path}</p>
                      </td>
                      <td className="font-mono-num px-3 py-2">{row.total}</td>
                      <td className="font-mono-num px-3 py-2 text-emerald-700 dark:text-emerald-300">{row.performing}</td>
                      <td className="font-mono-num px-3 py-2 text-amber-700 dark:text-amber-300">{row.underperforming}</td>
                      <td className="font-mono-num px-3 py-2 adm-text-muted">{row.paused}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="adm-surface-muted mt-4 rounded-xl border px-4 py-3 text-xs adm-text-muted">
              SEO tags = page keywords. AEO = FAQ/schema coverage ({allStats.totalFaqs} FAQs). GEO = AI crawler/LLM visibility ({allStats.allowedBots}/{allStats.totalBots} bots allowed).
            </div>
          </section>
        </div>
      )}

      {/* TAB 1: SEO PAGES & KEYWORD LIFECYCLE */}
      {activeTab === "seo" && selectedPage && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Page Selector */}
          <div className="adm-card space-y-2 rounded-2xl border p-4 lg:col-span-4">
            <p className="adm-text-subtle px-1 text-[11px] font-bold tracking-wider uppercase">
              Public Routes
            </p>
            <div className="space-y-1.5">
              {draft.pages.map((page) => {
                const weak = page.keywords.filter((k) => k.status === "underperforming").length;
                const active = page.path === selectedPage.path;
                return (
                  <button
                    key={page.path}
                    type="button"
                    onClick={() => {
                      setSelectedPath(page.path);
                      setSwapTargetKw(null);
                    }}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors",
                      active
                        ? "border-[var(--eq-accent)] bg-[var(--eq-surface-muted)]"
                        : "border-transparent hover:bg-[var(--eq-surface-muted)]"
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{page.label}</p>
                      <p className="adm-text-muted truncate font-mono text-[11px]">
                        {page.path}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {weak > 0 && (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          {weak} low
                        </span>
                      )}
                      <span className="adm-surface-muted rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold">
                        {page.keywords.length} tags
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Page Metadata + Keyword Table */}
          <div className="space-y-5 lg:col-span-8">
            {/* Google SERP Preview */}
            <section className="adm-card rounded-2xl border p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="adm-text-subtle text-[11px] font-bold tracking-wider uppercase">
                  Live Google Search Snippet Preview
                </p>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold",
                    selectedPage.indexable
                      ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                  )}
                >
                  {selectedPage.indexable ? "Indexable" : "noindex"} · {selectedPage.follow ? "follow" : "nofollow"}
                </span>
              </div>
              <div className="adm-surface-muted mt-3 rounded-xl border p-4">
                <p className="truncate text-xs text-emerald-700 dark:text-emerald-400">
                  https://equation14.com{selectedPage.path}
                </p>
                <p className="mt-0.5 text-base font-semibold text-blue-700 dark:text-sky-400">
                  {selectedPage.title.includes("EQ14")
                    ? selectedPage.title
                    : `${selectedPage.title} | EQ14`}
                </p>
                <p className="adm-text-muted mt-1 line-clamp-2 text-xs leading-relaxed">
                  {selectedPage.description}
                </p>
              </div>
            </section>

            {/* Page Metadata Fields */}
            {canWrite && <section className="adm-card space-y-4 rounded-2xl border p-5">
              <h3 className="text-sm font-bold tracking-wider uppercase">
                Page Meta, OpenGraph &amp; Sitemap Settings ({selectedPage.path})
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="seo-title" className="adm-text-subtle text-xs font-semibold uppercase">
                      SEO Title
                    </label>
                    <span className="adm-text-muted font-mono text-[11px]">
                      {selectedPage.title.length}/60 chars
                    </span>
                  </div>
                  <input
                    id="seo-title"
                    type="text"
                    value={selectedPage.title}
                    onChange={(e) =>
                      updatePage(selectedPage.path, (p) => ({ ...p, title: e.target.value }))
                    }
                    className="adm-surface-muted mt-1.5 h-10 w-full rounded-xl border px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="seo-og-img" className="adm-text-subtle text-xs font-semibold uppercase">
                    OG / Twitter Image
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      id="seo-og-img"
                      type="text"
                      value={selectedPage.ogImage}
                      onChange={(e) =>
                        updatePage(selectedPage.path, (p) => ({ ...p, ogImage: e.target.value }))
                      }
                      className="adm-surface-muted h-10 min-w-0 flex-1 rounded-xl border px-3 font-mono text-xs"
                    />
                    <label className="adm-surface-muted flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap">
                      {ogUploading ? "Uploading…" : "Upload"}
                      <input
                        type="file"
                        hidden
                        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                        disabled={!canWrite || ogUploading}
                        onChange={(e) => void handleOgUpload(e)}
                      />
                    </label>
                  </div>
                  {selectedPage.ogImage && (
                    <img
                      src={resolveMediaUrl(selectedPage.ogImage)}
                      alt="OpenGraph preview"
                      className="adm-surface-muted mt-2 h-20 w-full rounded-xl border object-cover"
                    />
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="seo-desc" className="adm-text-subtle text-xs font-semibold uppercase">
                    Meta Description
                  </label>
                  <span className="adm-text-muted font-mono text-[11px]">
                    {selectedPage.description.length} chars (target 120–165)
                  </span>
                </div>
                <textarea
                  id="seo-desc"
                  rows={3}
                  value={selectedPage.description}
                  onChange={(e) =>
                    updatePage(selectedPage.path, (p) => ({ ...p, description: e.target.value }))
                  }
                  className="adm-surface-muted mt-1.5 w-full rounded-xl border p-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="seo-og-title" className="adm-text-subtle text-xs font-semibold uppercase">
                    OpenGraph Social Title
                  </label>
                  <input
                    id="seo-og-title"
                    type="text"
                    value={selectedPage.ogTitle}
                    onChange={(e) =>
                      updatePage(selectedPage.path, (p) => ({ ...p, ogTitle: e.target.value }))
                    }
                    className="adm-surface-muted mt-1.5 h-10 w-full rounded-xl border px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="seo-og-desc" className="adm-text-subtle text-xs font-semibold uppercase">
                    OpenGraph Social Description
                  </label>
                  <input
                    id="seo-og-desc"
                    type="text"
                    value={selectedPage.ogDescription}
                    onChange={(e) =>
                      updatePage(selectedPage.path, (p) => ({ ...p, ogDescription: e.target.value }))
                    }
                    className="adm-surface-muted mt-1.5 h-10 w-full rounded-xl border px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label className="adm-surface-muted flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={selectedPage.indexable}
                    onChange={(e) =>
                      updatePage(selectedPage.path, (p) => ({ ...p, indexable: e.target.checked }))
                    }
                  />
                  <span>Robots: Index</span>
                </label>
                <label className="adm-surface-muted flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={selectedPage.follow}
                    onChange={(e) =>
                      updatePage(selectedPage.path, (p) => ({ ...p, follow: e.target.checked }))
                    }
                  />
                  <span>Robots: Follow</span>
                </label>
                <div>
                  <select
                    aria-label="Sitemap priority"
                    value={selectedPage.priority}
                    onChange={(e) =>
                      updatePage(selectedPage.path, (p) => ({
                        ...p,
                        priority: Number(e.target.value),
                      }))
                    }
                    className="adm-surface-muted h-10 w-full rounded-xl border px-3 text-xs font-semibold"
                  >
                    {[1.0, 0.9, 0.8, 0.7, 0.5, 0.3].map((val) => (
                      <option key={val} value={val}>
                        Priority {val.toFixed(1)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <select
                    aria-label="Change frequency"
                    value={selectedPage.changeFrequency}
                    onChange={(e) =>
                      updatePage(selectedPage.path, (p) => ({
                        ...p,
                        changeFrequency: e.target.value as typeof p.changeFrequency,
                      }))
                    }
                    className="adm-surface-muted h-10 w-full rounded-xl border px-3 text-xs font-semibold"
                  >
                    {["daily", "weekly", "monthly", "yearly"].map((freq) => (
                      <option key={freq} value={freq}>
                        Change: {freq}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>}

            {/* Keyword / Tag Manager */}
            <section className="adm-card space-y-4 rounded-2xl border p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold tracking-wider uppercase">
                    Keywords &amp; Search Tags — Keep Performing / Replace Low Search
                  </h3>
                  <p className="adm-text-subtle text-xs">
                    Tags marked <strong>Performing</strong> stay protected; tags flagged <strong>Low Search</strong> can be replaced with one click.
                  </p>
                </div>
                {canWrite && <button
                  type="button"
                  onClick={() => {
                    setTrendTargetPath(selectedPage.path);
                    setActiveTab("rankings");
                    if (!trendsResult) void handleFetchTrends(DEFAULT_TREND_SEEDS);
                  }}
                  className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold hover:border-[var(--eq-accent)]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--eq-accent)]" aria-hidden="true" />
                  <span>Find Trending Replacements</span>
                </button>}
              </div>

              {/* Filter & Add Keyword Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["all", "All"],
                      ["performing", "Performing (Keep)"],
                      ["underperforming", "Low Search (Replace)"],
                      ["paused", "Paused"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setKwFilter(val)}
                      className={cn(
                        "cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold",
                        kwFilter === val
                          ? "adm-pill-active"
                          : "adm-surface-muted adm-text-muted border"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {canWrite && <div className="flex flex-1 items-center gap-2 sm:max-w-xs">
                  <input
                    type="text"
                    placeholder="Add keyword tag..."
                    value={newKeywordText}
                    onChange={(e) => setNewKeywordText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddKeyword(selectedPage.path, newKeywordText);
                        setNewKeywordText("");
                      }
                    }}
                    className="adm-surface-muted h-9 flex-1 rounded-xl border px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      handleAddKeyword(selectedPage.path, newKeywordText);
                      setNewKeywordText("");
                    }}
                    className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl px-3 text-xs font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </button>
                </div>}
              </div>

              {/* Keyword Rows */}
              <div className="space-y-2">
                {filteredKeywords.length === 0 ? (
                  <p className="adm-surface-muted adm-text-muted rounded-xl border p-4 text-center text-xs">
                    No keywords match this filter on {selectedPage.label}.
                  </p>
                ) : (
                  filteredKeywords.map((kw) => {
                    const meta = statusBadgeMeta(kw.status);
                    const isSwapping = swapTargetKw === kw.keyword;
                    return (
                      <div
                        key={kw.keyword}
                        className="adm-surface-muted space-y-2 rounded-xl border p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold">{kw.keyword}</span>
                              <span className={cn("rounded-full border px-2 py-0.5 text-[10.5px] font-bold", meta.cls)}>
                                {meta.label}
                              </span>
                              <span className="adm-text-muted rounded-md border border-[var(--eq-border)] px-1.5 py-0.5 font-mono text-[10px] uppercase">
                                {kw.source}
                              </span>
                            </div>
                            <div className="adm-text-muted mt-1 flex flex-wrap gap-4 font-mono text-[11px]">
                              <span>Impr: {kw.impressions}</span>
                              <span>Clicks: {kw.clicks}</span>
                              <span>Pos: {kw.position !== null ? `#${kw.position}` : "—"}</span>
                              {kw.replacedFrom && (
                                <span className="text-sky-600 dark:text-sky-400">
                                  Replaced: “{kw.replacedFrom}”
                                </span>
                              )}
                            </div>
                          </div>

                          {canWrite && <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              aria-label={`Status for ${kw.keyword}`}
                              value={kw.status}
                              onChange={(e) => {
                                const nextSt = e.target.value as SeoKeywordStatus;
                                updatePage(selectedPage.path, (p) => ({
                                  ...p,
                                  keywords: p.keywords.map((item) =>
                                    item.keyword === kw.keyword ? { ...item, status: nextSt } : item
                                  ),
                                }));
                              }}
                              className="adm-card h-8 rounded-lg border px-2 text-[11px] font-semibold"
                            >
                              <option value="active">Active</option>
                              <option value="performing">Keep (Performing)</option>
                              <option value="underperforming">Flag Low Search</option>
                              <option value="paused">Paused</option>
                            </select>

                            <button
                              type="button"
                              onClick={() => {
                                setSwapTargetKw(isSwapping ? null : kw.keyword);
                                setSwapReplacement("");
                              }}
                              className="adm-card inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
                            >
                              <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                              <span>Replace</span>
                            </button>

                            <button
                              type="button"
                              aria-label={`Delete ${kw.keyword}`}
                              onClick={() =>
                                updatePage(selectedPage.path, (p) => ({
                                  ...p,
                                  keywords: p.keywords.filter((item) => item.keyword !== kw.keyword),
                                }))
                              }
                              className="adm-card inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border text-rose-600 hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>}
                        </div>

                        {canWrite && isSwapping && (
                          <div className="adm-card flex flex-wrap items-center gap-2 rounded-xl border p-2.5">
                            <input
                              type="text"
                              placeholder={`Replace "${kw.keyword}" with...`}
                              value={swapReplacement}
                              onChange={(e) => setSwapReplacement(e.target.value)}
                              className="adm-surface-muted h-8 min-w-[200px] flex-1 rounded-lg border px-2.5 text-xs"
                            />
                            {trendsResult && trendsResult.suggestions.length > 0 && (
                              <select
                                aria-label="Pick trending keyword"
                                value=""
                                onChange={(e) => {
                                  if (e.target.value) setSwapReplacement(e.target.value);
                                }}
                                className="adm-surface-muted h-8 max-w-[220px] rounded-lg border px-2 text-xs"
                              >
                                <option value="">Pick trending suggestion...</option>
                                {trendsResult.suggestions
                                  .filter((s) => !s.alreadyTargeted)
                                  .slice(0, 15)
                                  .map((s) => (
                                    <option key={s.keyword} value={s.keyword}>
                                      {s.keyword}
                                    </option>
                                  ))}
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                handleReplaceKeyword(selectedPage.path, kw.keyword, swapReplacement)
                              }
                              className="adm-btn-primary h-8 cursor-pointer rounded-lg px-3 text-xs font-semibold"
                            >
                              Confirm Swap
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: RANKINGS & LIVE MARKET TRENDS */}
      {activeTab === "rankings" && (
        <div className="space-y-5">
          {/* Top Row: GSC Sync + First-Party Telemetry */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* GSC Sync & CSV Import */}
            <section className="adm-card space-y-4 rounded-2xl border p-5 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold tracking-wider uppercase">
                    Google Search Console Rankings
                  </h3>
                  <p className="adm-text-subtle text-xs">
                    Pull real Google rank positions, clicks &amp; impressions via OAuth API or GSC CSV export.
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold",
                    draft.gscConfig?.connected
                      ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                      : "border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300"
                  )}
                >
                  {draft.gscConfig?.connected ? "GSC Synced" : "Awaiting GSC Sync"}
                </span>
              </div>

              {canWrite && <form onSubmit={handleGscApiSync} className="space-y-3">
                <div>
                  <label htmlFor="gsc-site-url" className="adm-text-subtle text-[11px] font-semibold uppercase">
                    Verified Property URL
                  </label>
                  <input
                    id="gsc-site-url"
                    type="url"
                    value={gscSiteUrl}
                    onChange={(e) => setGscSiteUrl(e.target.value)}
                    className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label htmlFor="gsc-token" className="adm-text-subtle text-[11px] font-semibold uppercase">
                      GSC OAuth Access Token
                    </label>
                    <input
                      id="gsc-token"
                      type="password"
                      placeholder="Paste Bearer token (or use GSC_ACCESS_TOKEN)"
                      value={gscToken}
                      onChange={(e) => setGscToken(e.target.value)}
                      className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="gsc-days" className="adm-text-subtle text-[11px] font-semibold uppercase">
                      Window
                    </label>
                    <select
                      id="gsc-days"
                      value={gscDays}
                      onChange={(e) => setGscDays(Number(e.target.value))}
                      className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-2 text-xs font-semibold"
                    >
                      <option value={7}>Last 7d</option>
                      <option value={28}>Last 28d</option>
                      <option value={90}>Last 90d</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={syncingGsc}
                    className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold disabled:opacity-50"
                  >
                    <RefreshCw className={cn("h-3.5 w-3.5", syncingGsc && "animate-spin")} aria-hidden="true" />
                    <span>{syncingGsc ? "Syncing..." : "Sync GSC API"}</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => void handleCsvUpload(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold hover:border-[var(--eq-accent)]"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Upload GSC CSV</span>
                  </button>
                </div>
              </form>}

              <div className="adm-surface-muted rounded-xl border p-3 text-[11px] leading-relaxed">
                <strong>No fake ranks:</strong> Rankings only populate from real Google Search Console exports/API syncs or live visitor search/UTM telemetry saved in Google Sheets. Zero placeholder numbers are ever fabricated.
              </div>
            </section>

            {/* First-Party Search & AI Referrer Telemetry */}
            <section className="adm-card space-y-4 rounded-2xl border p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold tracking-wider uppercase">
                    Live Search, AI (GEO) &amp; Page Traffic Telemetry
                  </h3>
                  <p className="adm-text-subtle text-xs">
                    Aggregated directly from {seoInsights?.totalTrackedSessions ?? 0} real tracked sessions in Google Sheets.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void adminActions.fetchSeoInsights()}
                  className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Refresh Insights</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="adm-surface-muted rounded-xl border p-3.5">
                  <p className="adm-text-subtle text-[11px] font-bold uppercase">
                    Traffic &amp; AI Referral Channels
                  </p>
                  <div className="mt-2.5 space-y-1.5">
                    {(seoInsights?.referrerBreakdown ?? []).length === 0 ? (
                      <p className="adm-text-muted text-xs">No tracked referrer sessions yet.</p>
                    ) : (
                      (seoInsights?.referrerBreakdown ?? []).slice(0, 6).map((row) => (
                        <div key={row.channel} className="flex items-center justify-between text-xs">
                          <span className="font-medium">{row.channel}</span>
                          <span className="font-mono">
                            {row.sessions} visits · {row.leads} leads
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="adm-surface-muted rounded-xl border p-3.5">
                  <p className="adm-text-subtle text-[11px] font-bold uppercase">
                    Top Landing Pages &amp; Engagement
                  </p>
                  <div className="mt-2.5 space-y-1.5">
                    {(seoInsights?.pagePerformance ?? []).length === 0 ? (
                      <p className="adm-text-muted text-xs">No page views recorded yet.</p>
                    ) : (
                      (seoInsights?.pagePerformance ?? []).slice(0, 6).map((row) => (
                        <div key={row.pagePath} className="flex items-center justify-between text-xs">
                          <span className="truncate font-mono">{row.pagePath}</span>
                          <span className="shrink-0 font-mono">
                            {row.views}v · {row.avgTimeSeconds}s · {row.leads}L
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Ranked & Captured Keywords Table */}
              <div>
                <p className="adm-text-subtle mb-2 text-[11px] font-bold uppercase">
                  Keywords Driving Rankings &amp; Landings ({seoInsights?.keywordMetrics.length ?? 0})
                </p>
                <div className="max-h-56 overflow-auto rounded-xl border border-[var(--eq-border)]">
                  <table className="w-full text-left text-xs">
                    <thead className="adm-surface-muted sticky top-0 border-b border-[var(--eq-border)] text-[10.5px] uppercase">
                      <tr>
                        <th className="px-3 py-2">Keyword / Query</th>
                        <th className="px-3 py-2">Page</th>
                        <th className="px-3 py-2">Pos</th>
                        <th className="px-3 py-2">Impr</th>
                        <th className="px-3 py-2">Clicks</th>
                        <th className="px-3 py-2">Source</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--eq-border)]">
                      {(seoInsights?.keywordMetrics ?? []).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="adm-text-muted px-3 py-5 text-center">
                            Sync Google Search Console or receive UTM/search visits to inspect keyword rankings here.
                          </td>
                        </tr>
                      ) : (
                        (seoInsights?.keywordMetrics ?? []).map((row) => (
                          <tr key={row.id}>
                            <td className="px-3 py-2 font-semibold">{row.keyword}</td>
                            <td className="px-3 py-2 font-mono text-[11px]">{row.pagePath}</td>
                            <td className="px-3 py-2 font-mono">
                              {row.position !== null ? `#${row.position}` : "—"}
                            </td>
                            <td className="px-3 py-2 font-mono">{row.impressions}</td>
                            <td className="px-3 py-2 font-mono font-bold">{row.clicks}</td>
                            <td className="px-3 py-2 uppercase">{row.source}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>

          {/* Live Market Trending Keyword Discovery */}
          <section className="adm-card space-y-4 rounded-2xl border p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold tracking-wider uppercase">
                  Live Market Trending Keywords Discovery
                </h3>
                <p className="adm-text-subtle text-xs">
                  Fetches real live search queries from Google Suggest right now — highlights market gaps missing from your pages so you can add or swap immediately.
                </p>
              </div>
              {canWrite && <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Target page for adding trending keywords"
                  value={trendTargetPath}
                  onChange={(e) => setTrendTargetPath(e.target.value)}
                  className="adm-surface-muted h-9 rounded-xl border px-3 text-xs font-semibold"
                >
                  {draft.pages.map((p) => (
                    <option key={p.path} value={p.path}>
                      Target: {p.label} ({p.path})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Market country"
                  value={trendCountry}
                  onChange={(e) => setTrendCountry(e.target.value as typeof trendCountry)}
                  className="adm-surface-muted h-9 rounded-xl border px-3 text-xs font-semibold"
                >
                  <option value="in">India (IN)</option>
                  <option value="us">Global / US</option>
                  <option value="gb">UK</option>
                  <option value="ae">UAE</option>
                  <option value="sg">Singapore</option>
                </select>
                <button
                  type="button"
                  disabled={loadingTrends}
                  onClick={() => void handleFetchTrends(DEFAULT_TREND_SEEDS)}
                  className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--eq-gold)]" aria-hidden="true" />
                  <span>{loadingTrends ? "Scanning Market..." : "Scan All EQ14 Niches"}</span>
                </button>
              </div>}
            </div>

            {/* Custom Seed Search + Quick Seeds */}
            {canWrite && <div className="flex flex-wrap items-center gap-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (customSeedInput.trim().length >= 2) {
                    void handleFetchTrends([customSeedInput.trim()]);
                  }
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  placeholder="Search live topic (e.g. corporate ai workshop)..."
                  value={customSeedInput}
                  onChange={(e) => setCustomSeedInput(e.target.value)}
                  className="adm-surface-muted h-9 w-64 rounded-xl border px-3 text-xs"
                />
                <button
                  type="submit"
                  disabled={loadingTrends || customSeedInput.trim().length < 2}
                  className="adm-surface-muted h-9 cursor-pointer rounded-xl border px-3 text-xs font-semibold hover:border-[var(--eq-accent)] disabled:opacity-50"
                >
                  Discover
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5">
                {DEFAULT_TREND_SEEDS.map((seed) => (
                  <button
                    key={seed}
                    type="button"
                    disabled={loadingTrends}
                    onClick={() => void handleFetchTrends([seed])}
                    className="adm-surface-muted cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium hover:border-[var(--eq-accent)]"
                  >
                    + {seed}
                  </button>
                ))}
              </div>
            </div>}

            {trendsResult && (
              <div className="space-y-2">
                <p className="adm-text-muted text-[11px]">
                  Showing {trendsResult.suggestions.length} live market queries fetched{" "}
                  {new Date(trendsResult.fetchedAt).toLocaleTimeString("en-IN")}.
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {trendsResult.suggestions.map((item) => (
                    <div
                      key={item.keyword}
                      className="adm-surface-muted flex flex-col justify-between gap-2.5 rounded-xl border p-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold">{item.keyword}</p>
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
                              item.alreadyTargeted
                                ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                            )}
                          >
                            {item.alreadyTargeted ? "Targeted" : "New Gap"}
                          </span>
                        </div>
                        <p className="adm-text-muted mt-1 text-[10.5px]">
                          Seed: {item.seed} · #{item.rankOrder}
                        </p>
                      </div>

                      {canWrite && <div className="flex flex-wrap gap-1.5">
                        {!item.alreadyTargeted && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAddKeyword(trendTargetPath, item.keyword, "trend")
                            }
                            className="adm-card inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            <span>Add Tag</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleSwapWeakestOnPage(trendTargetPath, item.keyword)
                          }
                          className="adm-card inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
                        >
                          <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                          <span>Swap Low-Search</span>
                        </button>
                      </div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: AEO (FAQ & SCHEMA) */}
      {activeTab === "aeo" && (
        <div className="space-y-5">
          {/* Organization Schema & NAP */}
          {canWrite && <section className="adm-card space-y-4 rounded-2xl border p-5">
            <div>
              <h3 className="text-sm font-bold tracking-wider uppercase">
                Organization Schema &amp; NAP Entity Consistency
              </h3>
              <p className="adm-text-subtle text-xs">
                Powers <code className="font-mono">@type: Organization</code> + <code className="font-mono">ContactPoint</code> JSON-LD across all pages.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                ["Name", "name"],
                ["Legal Name", "legalName"],
                ["Slogan", "slogan"],
                ["Contact Email", "email"],
                ["Telephone", "phone"],
                ["Street Address", "streetAddress"],
                ["City", "addressLocality"],
                ["Country Code", "addressCountry"],
                ["Area Served", "areaServed"],
              ].map(([label, field]) => {
                const key = field as keyof SeoConfig["aeo"]["organization"];
                return (
                  <div key={field}>
                    <label className="adm-text-subtle text-[11px] font-semibold uppercase">
                      {label}
                    </label>
                    <input
                      type="text"
                      value={draft.aeo.organization[key]}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          aeo: {
                            ...prev.aeo,
                            organization: {
                              ...prev.aeo.organization,
                              [key]: e.target.value,
                            },
                          },
                        }))
                      }
                      className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs"
                    />
                  </div>
                );
              })}
            </div>

            <div>
              <label className="adm-text-subtle text-[11px] font-semibold uppercase">
                Entity Description
              </label>
              <textarea
                rows={2}
                value={draft.aeo.organization.description}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    aeo: {
                      ...prev.aeo,
                      organization: {
                        ...prev.aeo.organization,
                        description: e.target.value,
                      },
                    },
                  }))
                }
                className="adm-surface-muted mt-1 w-full rounded-xl border p-3 text-xs"
              />
            </div>
          </section>}

          {/* AEO FAQPage Editor */}
          {canWrite && <section className="adm-card space-y-4 rounded-2xl border p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold tracking-wider uppercase">
                  Answer Engine FAQ Blocks (<code className="font-mono">FAQPage</code> JSON-LD + Visible <code className="font-mono">&lt;details&gt;</code>)
                </h3>
                <p className="adm-text-subtle text-xs">
                  Questions saved here automatically update both the visible FAQ accordions and structured JSON-LD for Google AI Overviews, Perplexity &amp; ChatGPT Search.
                </p>
              </div>
              <div className="flex gap-1.5">
                {(
                  [
                    ["home", "Home (/)"],
                    ["training", "Corporate Training"],
                    ["canvas", "Corporate Canvas"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveFaqKey(key)}
                    className={cn(
                      "cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold",
                      activeFaqKey === key
                        ? "adm-pill-active"
                        : "adm-surface-muted adm-text-muted border"
                    )}
                  >
                    {label} ({draft.aeo.faqs[key].items.length})
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const col = draft.aeo.faqs[activeFaqKey];
              const updateCol = (updater: (c: typeof col) => typeof col) => {
                setDraft((prev) => ({
                  ...prev,
                  aeo: {
                    ...prev.aeo,
                    faqs: {
                      ...prev.aeo.faqs,
                      [activeFaqKey]: updater(prev.aeo.faqs[activeFaqKey]),
                    },
                  },
                }));
              };

              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="adm-text-subtle text-[11px] font-semibold uppercase">
                        Section Heading
                      </label>
                      <input
                        type="text"
                        value={col.heading}
                        onChange={(e) =>
                          updateCol((c) => ({ ...c, heading: e.target.value }))
                        }
                        className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="adm-text-subtle text-[11px] font-semibold uppercase">
                        Section Subheading
                      </label>
                      <input
                        type="text"
                        value={col.subheading}
                        onChange={(e) =>
                          updateCol((c) => ({ ...c, subheading: e.target.value }))
                        }
                        className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    {col.items.map((faq, idx) => (
                      <div
                        key={idx}
                        className="adm-surface-muted space-y-2.5 rounded-xl border p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold">
                            Q{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCol((c) => ({
                                ...c,
                                items: c.items.filter((_, i) => i !== idx),
                              }))
                            }
                            className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </div>
                        <input
                          type="text"
                          value={faq.question}
                          onChange={(e) =>
                            updateCol((c) => ({
                              ...c,
                              items: c.items.map((item, i) =>
                                i === idx ? { ...item, question: e.target.value } : item
                              ),
                            }))
                          }
                          className="adm-card h-9 w-full rounded-lg border px-3 text-xs font-semibold"
                        />
                        <textarea
                          rows={3}
                          value={faq.answer}
                          onChange={(e) =>
                            updateCol((c) => ({
                              ...c,
                              items: c.items.map((item, i) =>
                                i === idx ? { ...item, answer: e.target.value } : item
                              ),
                            }))
                          }
                          className="adm-card w-full rounded-lg border p-2.5 text-xs"
                        />
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateCol((c) => ({
                        ...c,
                        items: [
                          ...c.items,
                          {
                            question: "New question about EQ14?",
                            answer: "Clear factual answer directly aligned with EQ14 pages.",
                          },
                        ],
                      }))
                    }
                    className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold hover:border-[var(--eq-accent)]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add FAQ Question</span>
                  </button>
                </div>
              );
            })()}
          </section>}
        </div>
      )}

      {/* TAB 4: GEO (llms.txt, AI CRAWLERS & DEPLOY SYNC) */}
      {activeTab === "geo" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* llms.txt Editor */}
          <section className="adm-card space-y-4 rounded-2xl border p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold tracking-wider uppercase">
                  <code className="font-mono">/llms.txt</code> (Generative Engine Optimization)
                </h3>
                <p className="adm-text-subtle text-xs">
                  Markdown brief read by ChatGPT, Perplexity, Claude &amp; Gemini crawlers.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(draft.geo.llmsTxt);
                    setStatusBanner({ tone: "info", text: "Copied llms.txt content to clipboard." });
                  }}
                  className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([draft.geo.llmsTxt], {
                      type: "text/plain;charset=utf-8",
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "llms.txt";
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  <span>Download</span>
                </button>
                {canWrite && <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      geo: { ...prev.geo, llmsTxt: DEFAULT_LLMS_TXT },
                    }))
                  }
                  className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold"
                >
                  Reset Default
                </button>}
              </div>
            </div>

            {canWrite && <textarea
              rows={18}
              value={draft.geo.llmsTxt}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  geo: { ...prev.geo, llmsTxt: e.target.value },
                }))
              }
              className="adm-surface-muted w-full rounded-xl border p-3.5 font-mono text-xs leading-relaxed"
            />}
          </section>

          {/* AI Bots & Static Rebuild Hook */}
          <div className="space-y-5 lg:col-span-5">
            <section className="adm-card space-y-3 rounded-2xl border p-5">
              <h3 className="text-sm font-bold tracking-wider uppercase">
                AI Crawler Controls (<code className="font-mono">/robots.txt</code>)
              </h3>
              <p className="adm-text-subtle text-xs">
                Toggle which AI search &amp; LLM bots can cite and index your website.
              </p>

              <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {draft.geo.aiCrawlers.map((bot) => (
                  <div
                    key={bot.userAgent}
                    className="adm-surface-muted flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
                  >
                    <span className="font-mono text-xs font-semibold">{bot.userAgent}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            geo: {
                              ...prev.geo,
                              aiCrawlers: prev.geo.aiCrawlers.map((b) =>
                                b.userAgent === bot.userAgent ? { ...b, allow: !b.allow } : b
                              ),
                            },
                          }))
                        }
                        className={cn(
                          "inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold",
                          bot.allow
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        )}
                      >
                        {bot.allow ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            <span>Allow</span>
                          </>
                        ) : (
                          <>
                            <PauseCircle className="h-3 w-3" aria-hidden="true" />
                            <span>Disallow</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Add custom crawler (e.g. YouBot)"
                  value={newCrawlerName}
                  onChange={(e) => setNewCrawlerName(e.target.value)}
                  className="adm-surface-muted h-9 flex-1 rounded-xl border px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const name = newCrawlerName.trim();
                    if (!name) return;
                    if (draft.geo.aiCrawlers.some((b) => b.userAgent.toLowerCase() === name.toLowerCase())) {
                      return;
                    }
                    setDraft((prev) => ({
                      ...prev,
                      geo: {
                        ...prev.geo,
                        aiCrawlers: [...prev.geo.aiCrawlers, { userAgent: name, allow: true }],
                      },
                    }));
                    setNewCrawlerName("");
                  }}
                  className="adm-btn-primary h-9 cursor-pointer rounded-xl px-3 text-xs font-semibold"
                >
                  Add Bot
                </button>
              </div>
            </section>

            <section className="adm-card space-y-3 rounded-2xl border p-5">
              <div className="flex items-center gap-2">
                <Rocket className="h-4 w-4 text-[var(--eq-accent)]" aria-hidden="true" />
                <h3 className="text-sm font-bold tracking-wider uppercase">
                  Live Endpoints &amp; Static Rebuild Sync
                </h3>
              </div>
              <p className="adm-text-subtle text-xs leading-relaxed">
                Runtime visitors sync from Google Sheets immediately. To bake updated meta tags &amp; <code className="font-mono">llms.txt</code> directly into static HTML (<code className="font-mono">out/</code>), connect a Netlify/CI Build Hook or run <code className="font-mono">npm run build</code>.
              </p>

              <div className="space-y-1.5 text-xs">
                {[
                  ["Live llms.txt API", `${apiBase}/api/public/llms.txt`],
                  ["Live robots.txt API", `${apiBase}/api/public/robots.txt`],
                  ["Live sitemap.xml API", `${apiBase}/api/public/sitemap.xml`],
                ].map(([label, url]) => (
                  <a
                    key={label}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="adm-surface-muted flex items-center justify-between rounded-xl border px-3 py-2 font-mono text-[11px] hover:border-[var(--eq-accent)]"
                  >
                    <span>{label}</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  </a>
                ))}
              </div>

              <div>
                <label htmlFor="rebuild-hook" className="adm-text-subtle text-[11px] font-semibold uppercase">
                  Static Deploy Build Hook URL (Optional HTTPS)
                </label>
                <input
                  id="rebuild-hook"
                  type="url"
                  placeholder="https://api.netlify.com/build_hooks/..."
                  value={draft.geo.rebuildWebhookUrl}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      geo: { ...prev.geo, rebuildWebhookUrl: e.target.value },
                    }))
                  }
                  className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 font-mono text-xs"
                />
              </div>

              <button
                type="button"
                disabled={!draft.geo.rebuildWebhookUrl}
                onClick={() => void handleTriggerRebuild()}
                className="adm-surface-muted inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border text-xs font-semibold hover:border-[var(--eq-accent)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileCode2 className="h-4 w-4" aria-hidden="true" />
                <span>Trigger Static Frontend Rebuild</span>
              </button>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
