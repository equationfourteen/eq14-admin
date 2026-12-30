"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DriveMediaPickerModal } from "@/components/media/DriveMediaPickerModal";
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Flame,
  Globe,
  HelpCircle,
  PauseCircle,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Search,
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
import { downloadExcelWorkbook, type ExcelWorksheetSpec } from "@/lib/excelExport";
import { cn } from "@/lib/utils";
import { SeoVisualCharts } from "@/components/seo/SeoVisualCharts";
import type {
  MarketTrendSuggestion,
  SeoConfig,
  SeoEndpointVerification,
  SeoKeywordEntry,
  SeoKeywordStatus,
  SeoPageConfig,
} from "@/types/admin";

type WorkspaceTab = "analysis" | "seo" | "rankings" | "aeo" | "geo";
type KeywordFilter = "all" | "performing" | "underperforming" | "paused";
type MonitorVerdictFilter = "all" | "working" | "weak" | "tracking" | "paused";
type TrendsViewFilter = "all" | "new" | "targeted";
type FaqKey = "home" | "training" | "canvas";

const PUBLIC_SITE_ORIGIN = "https://www.equation14.com";
const AUTO_REFRESH_INTERVAL_MS = 20 * 60 * 1000;
const SEO_PENDING_DRAFT_KEY = "eq14_seo_pending_draft_v1";
const SEO_ACTIVE_TAB_KEY = "eq14_seo_active_tab_v1";
const SEO_SELECTED_PATH_KEY = "eq14_seo_selected_path_v1";

function readPendingDraftBackup(): SeoConfig | null {
  try {
    const raw = window.localStorage.getItem(SEO_PENDING_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { draft?: SeoConfig };
    if (parsed?.draft && Array.isArray(parsed.draft.pages) && parsed.draft.pages.length > 0) {
      return parsed.draft;
    }
    return null;
  } catch {
    return null;
  }
}

function writePendingDraftBackup(config: SeoConfig): void {
  try {
    window.localStorage.setItem(
      SEO_PENDING_DRAFT_KEY,
      JSON.stringify({ savedAt: Date.now(), draft: config })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function clearPendingDraftBackup(): void {
  try {
    window.localStorage.removeItem(SEO_PENDING_DRAFT_KEY);
  } catch {
    // Ignore storage errors
  }
}

const DEFAULT_TREND_SEEDS = [
  "corporate training india",
  "leadership development program",
  "ai training corporate india",
  "executive coaching india",
  "corporate event management india",
  "corporate retreat india",
  "employee engagement workshop",
];

function normalizePathKey(raw: string): string {
  const s = String(raw || "/").trim().split("?")[0].split("#")[0];
  if (!s || s === "/") return "/";
  const withLead = s.startsWith("/") ? s : `/${s}`;
  return withLead.endsWith("/") ? withLead : `${withLead}/`;
}

function formatDurationLabel(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds || 0));
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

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
        label: "Working · Keep",
        cls: "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
      };
    case "underperforming":
      return {
        label: "Weak · Replace",
        cls: "border-amber-500/35 bg-amber-500/14 text-amber-800 dark:text-amber-300",
      };
    case "paused":
      return {
        label: "Paused",
        cls: "border-[var(--eq-border)] bg-[var(--eq-surface-muted)] adm-text-muted",
      };
    default:
      return {
        label: "Active",
        cls: "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300",
      };
  }
}

type TagVerdict = "working" | "weak" | "tracking" | "paused";

interface UnifiedTagMonitorRow {
  id: string;
  keyword: string;
  pagePath: string;
  pageLabel: string;
  source: string;
  status: SeoKeywordStatus;
  impressions: number;
  clicks: number;
  ctr: number;
  position: number | null;
  pageViews: number;
  verdict: TagVerdict;
  reason: string;
  configuredOnPage: boolean;
  inTitle: boolean;
  inDesc: boolean;
  matchesTrend: boolean;
  visitorHits: number;
}

function verdictBadgeMeta(verdict: TagVerdict) {
  switch (verdict) {
    case "working":
      return {
        label: "Working",
        cls: "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
      };
    case "weak":
      return {
        label: "Not Working / Weak",
        cls: "border-amber-500/35 bg-amber-500/14 text-amber-800 dark:text-amber-300",
      };
    case "paused":
      return {
        label: "Paused",
        cls: "border-[var(--eq-border)] bg-[var(--eq-surface-muted)] adm-text-muted",
      };
    default:
      return {
        label: "Tracking (Awaiting Clicks)",
        cls: "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300",
      };
  }
}

function computePageAudit(page: SeoPageConfig, faqCount: number) {
  const titleLen = page.title.trim().length;
  const descLen = page.description.trim().length;
  const activeKw = page.keywords.filter((k) => k.status !== "paused");
  const titleOk = titleLen >= 25 && titleLen <= 65;
  const descOk = descLen >= 100 && descLen <= 170;
  const ogOk = Boolean(page.ogImage?.trim());
  const keywordsOk = activeKw.length >= 3;
  const indexOk = Boolean(page.indexable);

  let score = 0;
  if (titleOk) score += 25;
  else if (titleLen > 0) score += 10;
  if (descOk) score += 25;
  else if (descLen > 40) score += 10;
  if (ogOk) score += 15;
  if (keywordsOk) score += 20;
  else if (activeKw.length > 0) score += 10;
  if (indexOk) score += 15;

  const issues: string[] = [];
  if (!titleOk) issues.push(titleLen < 25 ? "Title too short (<25)" : "Title too long (>65)");
  if (!descOk) issues.push(descLen < 100 ? "Description short (<100)" : "Description long (>170)");
  if (!ogOk) issues.push("Missing OG image");
  if (!keywordsOk) issues.push("Add 3+ active tags");
  if (!indexOk) issues.push("Hidden from Google (noindex)");

  return {
    titleLen,
    descLen,
    titleOk,
    descOk,
    ogOk,
    keywordsOk,
    indexOk,
    faqCount,
    score,
    issues,
  };
}

const PAGE_IDEA_SEEDS: Record<string, string[]> = {
  "/": [
    "corporate learning and development company india",
    "ai readiness workshop for leaders",
    "enterprise capability building",
  ],
  "/corporate-training/": [
    "corporate ai training workshops india",
    "cxo executive leadership coaching",
    "workforce upskilling programs",
  ],
  "/corporate-canvas/": [
    "corporate offsite retreats india",
    "annual leadership summit planners",
    "experiential team building events",
  ],
  "/docs/": [
    "corporate training case studies",
    "ai transformation guide for hr",
    "fayol management principles in business",
  ],
  "/contact/": [
    "corporate training proposal request",
    "book leadership workshop indore india",
  ],
};

function buildPageGrowthPlan(
  page: SeoPageConfig,
  primaryViews: number,
  avgSec: number,
  faqCount: number,
  audit: ReturnType<typeof computePageAudit>,
  weakTags: number,
  untargetedTrends: MarketTrendSuggestion[]
) {
  const norm = normalizePathKey(page.path);
  const existingSet = new Set(
    page.keywords.map((k) => k.keyword.trim().toLowerCase())
  );

  const visibilityTier: "High" | "Moderate" | "Low" =
    primaryViews >= 100 ? "High" : primaryViews >= 20 ? "Moderate" : "Low";

  // Match trending ideas relevant to this page's topic
  const topicKeywords =
    norm === "/corporate-training/"
      ? ["training", "workshop", "leadership", "coaching", "ai", "skill", "cxo"]
      : norm === "/corporate-canvas/"
        ? ["retreat", "event", "offsite", "canvas", "conference", "team"]
        : norm === "/docs/"
          ? ["ai", "leadership", "training", "corporate", "workshop"]
          : norm === "/contact/"
            ? ["india", "company", "workshop", "training"]
            : ["corporate", "training", "ai", "leadership", "india"];

  const matchedTrends = untargetedTrends
    .filter(
      (t) =>
        !existingSet.has(t.keyword.trim().toLowerCase()) &&
        topicKeywords.some((tk) => t.keyword.toLowerCase().includes(tk))
    )
    .map((t) => t.keyword);

  const fallbackIdeas = (PAGE_IDEA_SEEDS[norm] || []).filter(
    (idea) => !existingSet.has(idea.toLowerCase())
  );
  const suggestedKeywords = [...new Set([...matchedTrends, ...fallbackIdeas])].slice(0, 2);

  const recommendations: string[] = [];

  if (!audit.titleOk) {
    recommendations.push(
      audit.titleLen < 25
        ? "Expand SEO title (add location/outcome hook up to 55 chars)"
        : "Shorten SEO title under 60 chars so Google doesn't cut it off"
    );
  }
  if (!audit.descOk) {
    recommendations.push(
      audit.descLen < 100
        ? "Write a richer 130-char meta description with clear CTA"
        : "Trim meta description to 120–160 chars for higher click rate"
    );
  }
  if (!audit.ogOk) {
    recommendations.push("Upload custom WhatsApp/LinkedIn share banner");
  }
  if (weakTags > 0) {
    recommendations.push(`Swap ${weakTags} weak tag(s) with trending searches`);
  }

  if (visibilityTier === "Low") {
    if (norm === "/docs/") {
      recommendations.push("Publish 2–3 searchable guides/articles to pull organic Google traffic");
    } else if (norm === "/contact/") {
      recommendations.push("Add booking/consultation keywords + city/service terms (Indore & India)");
    } else if (norm === "/privacy/" || norm === "/cookies/") {
      recommendations.push("Legal utility page — low search volume is normal; keep clean & indexed");
    } else {
      recommendations.push("Low visibility: add 2–3 high-intent trending keywords & internal links from Home");
    }
  } else if (visibilityTier === "Moderate") {
    recommendations.push(
      faqCount < 3 && (norm === "/" || norm === "/corporate-training/" || norm === "/corporate-canvas/")
        ? "Add 3+ Question FAQs in AEO tab to capture Google & ChatGPT answers"
        : "Add comparison/outcome keywords ('ROI', 'workshop India') to double impressions"
    );
  } else if (recommendations.length === 0) {
    if (avgSec > 0 && avgSec < 30) {
      recommendations.push("High traffic but short stay (<30s) — sharpen above-the-fold CTA & links");
    } else if (faqCount > 0) {
      recommendations.push(`Strong visibility · keep refreshing FAQs (${faqCount}) & trending tags`);
    } else {
      recommendations.push("Strong visibility · add schema-ready trending keywords to capture more clicks");
    }
  }

  return {
    visibilityTier,
    recommendations: recommendations.slice(0, 2),
    suggestedKeywords,
  };
}

export default function SeoAeoGeoPage() {
  const { seoConfig, seoInsights, dbStatus } = useAdminState();
  const canWrite = usePermission("seo:write");

  const [draft, setDraft] = useState<SeoConfig>(seoConfig);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("analysis");
  const [selectedPath, setSelectedPath] = useState<string>("/");
  const [kwFilter, setKwFilter] = useState<KeywordFilter>("all");
  const [newKeywordText, setNewKeywordText] = useState("");
  const [swapTargetKw, setSwapTargetKw] = useState<string | null>(null);
  const [swapReplacement, setSwapReplacement] = useState("");

  // A-Z Tag Monitor Filters
  const [monitorVerdictFilter, setMonitorVerdictFilter] = useState<MonitorVerdictFilter>("all");
  const [monitorPageFilter, setMonitorPageFilter] = useState<string>("all");
  const [monitorSearch, setMonitorSearch] = useState("");

  const [activeFaqKey, setActiveFaqKey] = useState<FaqKey>("home");
  const [newCrawlerName, setNewCrawlerName] = useState("");
  const [showAdvancedHook, setShowAdvancedHook] = useState(false);
  const [excelMenuOpen, setExcelMenuOpen] = useState(false);
  const excelMenuRef = useRef<HTMLDivElement>(null);

  const [saving, setSaving] = useState(false);
  const [ogUploading, setOgUploading] = useState(false);
  const [ogDrivePickerOpen, setOgDrivePickerOpen] = useState(false);
  const ogInputRef = useRef<HTMLInputElement>(null);
  const [refreshingInsights, setRefreshingInsights] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    tone: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const [gscSiteUrl, setGscSiteUrl] = useState(
    seoConfig.gscConfig?.siteUrl || "sc-domain:equation14.com"
  );
  const [gscToken, setGscToken] = useState("");
  const [gscDays, setGscDays] = useState(90);
  const [syncingGsc, setSyncingGsc] = useState(false);

  const [ga4PropertyId, setGa4PropertyId] = useState(
    seoConfig.ga4Config?.propertyId || ""
  );
  const [ga4Token, setGa4Token] = useState("");
  const [ga4Days, setGa4Days] = useState(28);
  const [syncingGa4, setSyncingGa4] = useState(false);

  const [trendCountry, setTrendCountry] = useState<"in" | "us" | "gb" | "ae" | "sg">("in");
  const [trendsViewFilter, setTrendsViewFilter] = useState<TrendsViewFilter>("all");
  const [customSeedInput, setCustomSeedInput] = useState("");
  const [trendTargetPath, setTrendTargetPath] = useState<string>("/");
  const [loadingTrends, setLoadingTrends] = useState(false);
  const [savingTrendKey, setSavingTrendKey] = useState<string | null>(null);
  const [trendFeedback, setTrendFeedback] = useState<{
    tone: "success" | "info" | "error";
    text: string;
  } | null>(null);
  const [trendsResult, setTrendsResult] = useState<{
    fetchedAt: string;
    suggestions: MarketTrendSuggestion[];
  } | null>(null);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [nextRefreshAtMs, setNextRefreshAtMs] = useState<number>(0);
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState<string>("");
  const [isLiveSyncing, setIsLiveSyncing] = useState(false);
  const [inlineReplaceRowId, setInlineReplaceRowId] = useState<string | null>(null);
  const [inlineReplaceText, setInlineReplaceText] = useState("");
  const [endpointVerification, setEndpointVerification] = useState<SeoEndpointVerification | null>(null);
  const [verifyingEndpoints, setVerifyingEndpoints] = useState(false);
  const [pageTrafficSource, setPageTrafficSource] = useState<"auto" | "ga4" | "sheets">("auto");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef<SeoConfig>(draft);
  const seoConfigRef = useRef<SeoConfig>(seoConfig);
  const seoInsightsRef = useRef(seoInsights);
  const liveSyncInFlightRef = useRef(false);
  const nextRefreshAtRef = useRef<number>(0);
  const ga4StateRef = useRef({ propertyId: "", token: "", days: 28 });
  const gscStateRef = useRef({ siteUrl: "", token: "", days: 28 });
  const trendCountryRef = useRef<"in" | "us" | "gb" | "ae" | "sg">("in");
  const saveQueueRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const autoSaveTimerRef = useRef<number | null>(null);
  const persistSeoRef = useRef<
    | ((
        nextConfig: SeoConfig,
        options?: { successBanner?: string; quickKey?: string; trendSuccessText?: string }
      ) => Promise<boolean>)
    | null
  >(null);
  const hasHydratedWorkspaceRef = useRef(false);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(seoConfig),
    [draft, seoConfig]
  );
  const isDirtyRef = useRef(isDirty);

  useEffect(() => {
    draftRef.current = draft;
    isDirtyRef.current = isDirty;
  }, [draft, isDirty]);

  useEffect(() => {
    seoConfigRef.current = seoConfig;
    seoInsightsRef.current = seoInsights;
  }, [seoConfig, seoInsights]);

  useEffect(() => {
    ga4StateRef.current = { propertyId: ga4PropertyId, token: ga4Token, days: ga4Days };
    gscStateRef.current = { siteUrl: gscSiteUrl, token: gscToken, days: gscDays };
    trendCountryRef.current = trendCountry;
  }, [ga4PropertyId, ga4Token, ga4Days, gscSiteUrl, gscToken, gscDays, trendCountry]);

  const runLiveAutoSync = useCallback(
    async (manual = false) => {
      if (liveSyncInFlightRef.current) return;
      liveSyncInFlightRef.current = true;
      setIsLiveSyncing(true);
      try {
        if (!isDirtyRef.current) {
          await adminActions.refresh(true);
        }

        const activeGa4Id = (
          ga4StateRef.current.propertyId ||
          seoInsightsRef.current?.integrationHealth?.ga4PropertyId ||
          draftRef.current.ga4Config?.propertyId ||
          ""
        ).trim();
        const ga4IsActive = Boolean(
          draftRef.current.ga4Config?.connected || seoInsightsRef.current?.ga4Insights
        );
        if (canWrite && ga4IsActive && /^\d{5,20}$/.test(activeGa4Id)) {
          await adminActions.syncGa4Api(
            activeGa4Id,
            draftRef.current.ga4Config?.measurementId || "G-3V20G0TXMF",
            ga4StateRef.current.token,
            ga4StateRef.current.days
          );
        }

        const activeGscUrl = (
          gscStateRef.current.siteUrl ||
          seoInsightsRef.current?.integrationHealth?.gscSiteUrl ||
          draftRef.current.gscConfig?.siteUrl ||
          ""
        ).trim();
        const gscIsActive = Boolean(
          draftRef.current.gscConfig?.connected || seoInsightsRef.current?.gscInsights
        );
        if (
          canWrite &&
          gscIsActive &&
          (/^https?:\/\//i.test(activeGscUrl) || /^sc-domain:/i.test(activeGscUrl))
        ) {
          await adminActions.syncGscApi(
            activeGscUrl,
            gscStateRef.current.token,
            gscStateRef.current.days
          );
        }

        const trendsRes = await adminActions.fetchMarketTrends(
          DEFAULT_TREND_SEEDS,
          trendCountryRef.current
        );
        if (trendsRes.ok) {
          setTrendsResult({
            fetchedAt: trendsRes.fetchedAt || new Date().toISOString(),
            suggestions: trendsRes.suggestions || [],
          });
        }

        await adminActions.fetchSeoInsights();
        const now = Date.now();
        nextRefreshAtRef.current = now + AUTO_REFRESH_INTERVAL_MS;
        setNextRefreshAtMs(nextRefreshAtRef.current);
        setLastLiveSyncAt(new Date(now).toISOString());
        if (manual) {
          setStatusBanner({
            tone: "success",
            text: "Live SEO graphs, visitor countries, and trending keywords refreshed.",
          });
        }
      } finally {
        setIsLiveSyncing(false);
        liveSyncInFlightRef.current = false;
      }
    },
    [canWrite]
  );

  useEffect(() => {
    if (!autoRefreshEnabled) return;
    const initDueTimer = window.setTimeout(() => {
      if (nextRefreshAtRef.current <= 0) {
        nextRefreshAtRef.current = Date.now() + AUTO_REFRESH_INTERVAL_MS;
        setNextRefreshAtMs(nextRefreshAtRef.current);
      }
    }, 0);

    const intervalId = window.setInterval(() => {
      void runLiveAutoSync(false);
    }, AUTO_REFRESH_INTERVAL_MS);

    const handleVisibility = () => {
      if (
        document.visibilityState === "visible" &&
        nextRefreshAtRef.current > 0 &&
        Date.now() >= nextRefreshAtRef.current
      ) {
        void runLiveAutoSync(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearTimeout(initDueTimer);
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [autoRefreshEnabled, runLiveAutoSync]);

  const persistSeoSerialized = useCallback(
    (
      nextConfig: SeoConfig,
      options?: {
        successBanner?: string;
        quickKey?: string;
        trendSuccessText?: string;
      }
    ): Promise<boolean> => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      writePendingDraftBackup(nextConfig);

      const run = saveQueueRef.current.then(async () => {
        if (!canWrite) return false;
        setSaving(true);
        if (options?.quickKey) setSavingTrendKey(options.quickKey);
        const result = await adminActions.saveSeoConfig(nextConfig);
        setSaving(false);
        if (options?.quickKey) setSavingTrendKey(null);

        if (!result.ok) {
          const errMsg = result.error || "Failed to save SEO settings.";
          setStatusBanner({
            tone: "error",
            text: `Changes kept safely in browser draft, but Google Sheets save failed: ${errMsg}`,
          });
          if (options?.trendSuccessText) {
            setTrendFeedback({
              tone: "error",
              text: `Updated in draft, but publish failed: ${errMsg}`,
            });
          }
          if (/fetch|network|unreachable|502|503|504/i.test(errMsg)) {
            if (autoSaveTimerRef.current !== null) {
              window.clearTimeout(autoSaveTimerRef.current);
            }
            autoSaveTimerRef.current = window.setTimeout(() => {
              if (JSON.stringify(draftRef.current) === JSON.stringify(nextConfig)) {
                void persistSeoRef.current?.(draftRef.current, {
                  successBanner: options?.successBanner || "Retried and published live to Google Sheets.",
                  trendSuccessText: options?.trendSuccessText,
                });
              }
            }, 8000);
          }
          return false;
        }

        const savedCfg = result.seoConfig ?? nextConfig;
        // Clear backup and replace draft only if user hasn't made newer edits while saving.
        if (JSON.stringify(draftRef.current) === JSON.stringify(nextConfig)) {
          clearPendingDraftBackup();
          setDraft(savedCfg);
        }
        if (options?.successBanner) {
          setStatusBanner({ tone: "success", text: options.successBanner });
        }
        if (options?.trendSuccessText) {
          setTrendFeedback({ tone: "success", text: options.trendSuccessText });
        }
        void adminActions.fetchSeoInsights();
        return true;
      });

      saveQueueRef.current = run.catch(() => false);
      return run;
    },
    [canWrite]
  );

  useEffect(() => {
    persistSeoRef.current = persistSeoSerialized;
  }, [persistSeoSerialized]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (excelMenuRef.current && !excelMenuRef.current.contains(e.target as Node)) {
        setExcelMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    let active = true;

    // Restore tab & selected page after client hydration without causing SSR mismatch.
    const restoreUiTimer = window.setTimeout(() => {
      if (!active) return;
      try {
        const savedTab = window.sessionStorage.getItem(SEO_ACTIVE_TAB_KEY);
        if (
          savedTab === "analysis" ||
          savedTab === "seo" ||
          savedTab === "rankings" ||
          savedTab === "aeo" ||
          savedTab === "geo"
        ) {
          setActiveTab(savedTab);
        }
        const savedPath = window.sessionStorage.getItem(SEO_SELECTED_PATH_KEY);
        if (savedPath) {
          setSelectedPath(savedPath);
        }
      } catch {
        // Ignore storage errors
      }
    }, 0);

    async function loadWorkspace() {
      const pendingBackup = readPendingDraftBackup();
      await adminActions.refresh(true);
      await adminActions.fetchSeoInsights();

      if (active) {
        const latestServer = seoConfigRef.current;
        hasHydratedWorkspaceRef.current = true;
        if (
          pendingBackup &&
          JSON.stringify(pendingBackup) !== JSON.stringify(latestServer)
        ) {
          const restored: SeoConfig = {
            ...pendingBackup,
            ga4Config: latestServer.ga4Config ?? pendingBackup.ga4Config,
            gscConfig: latestServer.gscConfig ?? pendingBackup.gscConfig,
          };
          setDraft(restored);
          if (canWrite) {
            void persistSeoSerialized(restored, {
              successBanner: "Restored your latest edits and synced them live to Google Sheets.",
            });
          }
        } else {
          clearPendingDraftBackup();
          setDraft(latestServer);
        }
      }

      const trendsRes = await adminActions.fetchMarketTrends(DEFAULT_TREND_SEEDS, "in");
      if (active && trendsRes.ok) {
        setTrendsResult({
          fetchedAt: trendsRes.fetchedAt || new Date().toISOString(),
          suggestions: trendsRes.suggestions || [],
        });
      }
      void adminActions.verifySeoEndpoints().then((vRes) => {
        if (active && vRes.ok && vRes.data) {
          setEndpointVerification(vRes.data);
        }
      });
      if (active) {
        const now = Date.now();
        nextRefreshAtRef.current = now + AUTO_REFRESH_INTERVAL_MS;
        setNextRefreshAtMs(nextRefreshAtRef.current);
        setLastLiveSyncAt(new Date(now).toISOString());

        const ga4 = seoInsightsRef.current?.ga4Insights;
        const gsc = seoInsightsRef.current?.gscInsights;
        const ga4AgeMs = ga4?.fetchedAt ? now - Date.parse(ga4.fetchedAt) : Infinity;
        const gscAgeMs = gsc?.fetchedAt ? now - Date.parse(gsc.fetchedAt) : Infinity;
        const needsFreshAnalytics =
          !ga4 ||
          !Array.isArray(ga4.countries) ||
          !Number.isFinite(ga4AgeMs) ||
          ga4AgeMs > 15 * 60 * 1000 ||
          !gsc ||
          !Number.isFinite(gscAgeMs) ||
          gscAgeMs > 15 * 60 * 1000;
        if (needsFreshAnalytics && canWrite) {
          void runLiveAutoSync(false);
        }
      }
    }
    void loadWorkspace();
    return () => {
      active = false;
      window.clearTimeout(restoreUiTimer);
    };
  }, [canWrite, persistSeoSerialized, runLiveAutoSync]);

  // Persist activeTab and selectedPath per browser tab so F5 keeps user on the same screen.
  useEffect(() => {
    try {
      window.sessionStorage.setItem(SEO_ACTIVE_TAB_KEY, activeTab);
      window.sessionStorage.setItem(SEO_SELECTED_PATH_KEY, selectedPath);
    } catch {
      // Ignore storage errors
    }
  }, [activeTab, selectedPath]);

  // Sync backend updates (e.g. GA4/GSC sync) into draft without wiping active edits.
  useEffect(() => {
    const syncTimer = window.setTimeout(() => {
      setGscSiteUrl((prev) => {
        const nextUrl =
          seoConfig.gscConfig?.siteUrl || seoInsights?.integrationHealth?.gscSiteUrl || "";
        if (
          nextUrl &&
          (!prev ||
            prev === `${PUBLIC_SITE_ORIGIN}/` ||
            prev === "https://equation14.com/" ||
            prev === "equation14.com")
        ) {
          return nextUrl;
        }
        return seoConfig.gscConfig?.siteUrl || prev || "sc-domain:equation14.com";
      });
      setGa4PropertyId((prev) => {
        const nextId =
          seoConfig.ga4Config?.propertyId || seoInsights?.integrationHealth?.ga4PropertyId || "";
        return nextId || prev;
      });

      if (!hasHydratedWorkspaceRef.current) return;
      if (!isDirtyRef.current) {
        setDraft(seoConfig);
      } else {
        setDraft((prev) => ({
          ...prev,
          ga4Config: seoConfig.ga4Config ?? prev.ga4Config,
          gscConfig: seoConfig.gscConfig ?? prev.gscConfig,
        }));
      }
    }, 0);
    return () => window.clearTimeout(syncTimer);
  }, [seoConfig, seoInsights]);

  // Automatically back up and debounced-save any draft change across all 5 tabs.
  useEffect(() => {
    if (!hasHydratedWorkspaceRef.current || !canWrite) return;
    if (!isDirty) {
      clearPendingDraftBackup();
      return;
    }
    writePendingDraftBackup(draft);
    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      void persistSeoSerialized(draftRef.current);
    }, 1200);
    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [draft, isDirty, canWrite, persistSeoSerialized]);

  const selectedPage =
    draft.pages.find((p) => p.path === selectedPath) ?? draft.pages[0];

  // Merge GA4 + Google Sheets traffic per normalized route
  const trafficByPath = useMemo(() => {
    const map = new Map<
      string,
      { ga4Views: number; ga4Users: number; ga4AvgSec: number; sheetsViews: number; sheetsAvgSec: number; leads: number }
    >();
    for (const row of seoInsights?.pagePerformance ?? []) {
      const key = normalizePathKey(row.pagePath);
      const prev = map.get(key) || {
        ga4Views: 0,
        ga4Users: 0,
        ga4AvgSec: 0,
        sheetsViews: 0,
        sheetsAvgSec: 0,
        leads: 0,
      };
      prev.sheetsViews += Number(row.views || 0);
      prev.sheetsAvgSec = Number(row.avgTimeSeconds || 0);
      prev.leads += Number(row.leads || 0);
      map.set(key, prev);
    }
    for (const row of seoInsights?.ga4Insights?.topPages ?? []) {
      const key = normalizePathKey(row.pagePath);
      const prev = map.get(key) || {
        ga4Views: 0,
        ga4Users: 0,
        ga4AvgSec: 0,
        sheetsViews: 0,
        sheetsAvgSec: 0,
        leads: 0,
      };
      prev.ga4Views += Number(row.pageViews || 0);
      prev.ga4Users += Number(row.activeUsers || 0);
      prev.ga4AvgSec = Number(row.avgDurationSec || 0);
      map.set(key, prev);
    }
    return map;
  }, [seoInsights]);

  // Comprehensive Page-by-Page Audit Matrix
  const pageAudits = useMemo(() => {
    const untargetedTrends = (trendsResult?.suggestions ?? []).filter(
      (s) => !s.alreadyTargeted
    );
    return draft.pages.map((page) => {
      const norm = normalizePathKey(page.path);
      let faqCount = 0;
      if (norm === "/") faqCount = draft.aeo.faqs.home.items.length;
      else if (norm === "/corporate-training/") faqCount = draft.aeo.faqs.training.items.length;
      else if (norm === "/corporate-canvas/") faqCount = draft.aeo.faqs.canvas.items.length;

      const audit = computePageAudit(page, faqCount);
      const traffic = trafficByPath.get(norm) || {
        ga4Views: 0,
        ga4Users: 0,
        ga4AvgSec: 0,
        sheetsViews: 0,
        sheetsAvgSec: 0,
        leads: 0,
      };
      const workingTags = page.keywords.filter(
        (k) => k.status === "performing" || (k.clicks || 0) > 0
      ).length;
      const weakTags = page.keywords.filter(
        (k) => k.status === "underperforming" || ((k.impressions || 0) >= 10 && (k.clicks || 0) === 0)
      ).length;
      const pausedTags = page.keywords.filter((k) => k.status === "paused").length;
      const activeTags = page.keywords.filter((k) => k.status === "active").length;
      const primaryViews = traffic.ga4Views > 0 ? traffic.ga4Views : traffic.sheetsViews;
      const primaryAvgSec = traffic.ga4Views > 0 ? traffic.ga4AvgSec : traffic.sheetsAvgSec;
      const growthPlan = buildPageGrowthPlan(
        page,
        primaryViews,
        primaryAvgSec,
        faqCount,
        audit,
        weakTags,
        untargetedTrends
      );

      return {
        page,
        ...audit,
        traffic,
        primaryViews,
        primaryAvgSec,
        workingTags,
        weakTags,
        pausedTags,
        activeTags,
        growthPlan,
      };
    });
  }, [draft.pages, draft.aeo.faqs, trafficByPath, trendsResult?.suggestions]);

  const draftPages = draft.pages;
  const seoKeywordMetrics = seoInsights?.keywordMetrics;
  const seoCapturedQueries = seoInsights?.capturedQueries;
  const trendSuggestions = trendsResult?.suggestions;

  // Unified A-Z Tag & Keyword Monitor across every configured tag + GSC metric + captured visitor query + live market demand
  const tagMonitorRows = useMemo<UnifiedTagMonitorRow[]>(() => {
    type KeywordMetricItem = NonNullable<typeof seoKeywordMetrics>[number];
    const metricLookup = new Map<string, KeywordMetricItem>();
    const metricByKeyword = new Map<string, KeywordMetricItem>();
    for (const m of seoKeywordMetrics ?? []) {
      const kwLower = m.keyword.trim().toLowerCase();
      if (!kwLower) continue;
      const k = `${normalizePathKey(m.pagePath)}::${kwLower}`;
      metricLookup.set(k, m);
      const prev = metricByKeyword.get(kwLower);
      if (!prev || Number(m.clicks || 0) > Number(prev.clicks || 0) || Number(m.impressions || 0) > Number(prev.impressions || 0)) {
        metricByKeyword.set(kwLower, m);
      }
    }

    const visitorHitsByKeyword = new Map<string, { hits: number; leads: number }>();
    for (const cq of seoCapturedQueries ?? []) {
      const qLower = cq.query.trim().toLowerCase();
      if (!qLower) continue;
      const prev = visitorHitsByKeyword.get(qLower) || { hits: 0, leads: 0 };
      prev.hits += Number(cq.hits || 0);
      prev.leads += Number(cq.leads || 0);
      visitorHitsByKeyword.set(qLower, prev);
    }

    const trendStrings = (trendSuggestions ?? []).map((t) => t.keyword.trim().toLowerCase());

    const pageLabelMap = new Map<string, string>();
    for (const p of draftPages) {
      pageLabelMap.set(normalizePathKey(p.path), p.label);
    }

    const rows: UnifiedTagMonitorRow[] = [];
    const seenKeys = new Set<string>();

    for (const page of draftPages) {
      const normPath = normalizePathKey(page.path);
      const traffic = trafficByPath.get(normPath);
      const pageViews = traffic ? (traffic.ga4Views > 0 ? traffic.ga4Views : traffic.sheetsViews) : 0;
      const titleLower = page.title.toLowerCase();
      const descLower = page.description.toLowerCase();

      for (const kw of page.keywords) {
        const kwLower = kw.keyword.trim().toLowerCase();
        const key = `${normPath}::${kwLower}`;
        seenKeys.add(key);

        const liveMetric = metricLookup.get(key) ?? metricByKeyword.get(kwLower);
        const impressions = Number(liveMetric?.impressions ?? kw.impressions ?? 0);
        const clicks = Number(liveMetric?.clicks ?? kw.clicks ?? 0);
        const ctr = liveMetric?.ctr ?? kw.ctr ?? (impressions > 0 ? clicks / impressions : 0);
        const position = liveMetric?.position ?? kw.position ?? null;

        let visitorHits = 0;
        for (const [qLower, stats] of visitorHitsByKeyword.entries()) {
          if (qLower === kwLower || qLower.includes(kwLower) || kwLower.includes(qLower)) {
            visitorHits += stats.hits;
          }
        }

        const inTitle = titleLower.includes(kwLower);
        const inDesc = descLower.includes(kwLower);
        const matchesTrend = trendStrings.some(
          (t) => t === kwLower || t.includes(kwLower) || kwLower.includes(t)
        );

        let verdict: TagVerdict = "tracking";
        let reason = "";
        if (kw.status === "paused") {
          verdict = "paused";
          reason = "Paused by admin — activate or replace with a rising topic.";
        } else if (
          kw.status === "underperforming" ||
          (impressions >= 10 && clicks === 0) ||
          (position !== null && position > 35 && clicks === 0) ||
          (kw.status === "active" && !inTitle && !inDesc && clicks === 0 && visitorHits === 0 && !matchesTrend)
        ) {
          verdict = "weak";
          if (impressions >= 10 && clicks === 0) {
            reason = `${impressions} Google impressions but 0 clicks — rewrite Title/Meta or swap this tag.`;
          } else if (position !== null && position > 35) {
            reason = `Low Google rank (#${position}) with 0 clicks — replace with higher-demand keyword.`;
          } else if (kw.status === "underperforming") {
            reason = "Flagged as weak — swap with a trending keyword or strengthen Title/Meta.";
          } else {
            reason = "Meta-only tag with 0 Title/Desc match & no live trend demand — add to Title/Meta or swap.";
          }
        } else if (
          kw.status === "performing" ||
          clicks > 0 ||
          visitorHits > 0 ||
          (impressions >= 15 && position !== null && position <= 20) ||
          ((inTitle || inDesc) && (matchesTrend || pageViews > 0))
        ) {
          verdict = "working";
          if (clicks > 0) {
            reason = `Driving ${clicks} Google clicks (${impressions} impr${position !== null ? `, avg #${position}` : ""}).`;
          } else if (visitorHits > 0) {
            reason = `Bringing ${visitorHits} direct search/UTM visits to ${page.label}.`;
          } else if (inTitle && matchesTrend) {
            reason = `Placed in Google Title + matches live trending demand (${pageViews} page views).`;
          } else if (inTitle || inDesc) {
            reason = `Active in page ${inTitle ? "Title" : "Meta Desc"} with ${pageViews} live page views.`;
          } else {
            reason = `Marked working on ${page.label} (${pageViews} page views).`;
          }
        } else {
          verdict = "tracking";
          reason =
            matchesTrend
              ? `Matches live Google trend on ${page.label} — add to Title/Description to rank faster.`
              : `Active in ${inTitle ? "Title" : inDesc ? "Desc" : "Meta"} on ${page.label} — monitoring clicks.`;
        }

        rows.push({
          id: key,
          keyword: kw.keyword,
          pagePath: page.path,
          pageLabel: page.label,
          source: kw.source || "manual",
          status: kw.status,
          impressions,
          clicks,
          ctr,
          position,
          pageViews,
          verdict,
          reason,
          configuredOnPage: true,
          inTitle,
          inDesc,
          matchesTrend,
          visitorHits,
        });
      }
    }

    for (const m of seoKeywordMetrics ?? []) {
      const normPath = normalizePathKey(m.pagePath);
      const kwLower = m.keyword.trim().toLowerCase();
      const key = `${normPath}::${kwLower}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const clicks = Number(m.clicks || 0);
      const impressions = Number(m.impressions || 0);
      const verdict: TagVerdict =
        clicks > 0 ? "working" : impressions >= 10 ? "weak" : "tracking";
      const pageLabel = pageLabelMap.get(normPath) || normPath;
      const traffic = trafficByPath.get(normPath);
      const pageViews = traffic ? (traffic.ga4Views > 0 ? traffic.ga4Views : traffic.sheetsViews) : 0;
      const matchesTrend = trendStrings.some(
        (t) => t === kwLower || t.includes(kwLower) || kwLower.includes(t)
      );

      rows.push({
        id: `metric-${m.id}`,
        keyword: m.keyword,
        pagePath: normPath,
        pageLabel,
        source: m.source || "gsc",
        status: clicks > 0 ? "performing" : impressions >= 10 ? "underperforming" : "active",
        impressions,
        clicks,
        ctr: Number(m.ctr || 0),
        position: m.position,
        pageViews,
        verdict,
        reason:
          clicks > 0
            ? `Discovered via Search Console (${clicks} clicks, ${impressions} impr) — click Track on Page to adopt.`
            : `Seen in Search Console (${impressions} impr, 0 clicks).`,
        configuredOnPage: false,
        inTitle: false,
        inDesc: false,
        matchesTrend,
        visitorHits: 0,
      });
    }

    const order: Record<TagVerdict, number> = {
      working: 0,
      weak: 1,
      tracking: 2,
      paused: 3,
    };
    return rows.sort(
      (a, b) =>
        order[a.verdict] - order[b.verdict] ||
        b.clicks - a.clicks ||
        b.visitorHits - a.visitorHits ||
        b.impressions - a.impressions ||
        b.pageViews - a.pageViews
    );
  }, [draftPages, seoKeywordMetrics, seoCapturedQueries, trafficByPath, trendSuggestions]);

  const filteredMonitorRows = useMemo(() => {
    const q = monitorSearch.trim().toLowerCase();
    return tagMonitorRows.filter((row) => {
      if (monitorVerdictFilter !== "all" && row.verdict !== monitorVerdictFilter) return false;
      if (monitorPageFilter !== "all" && normalizePathKey(row.pagePath) !== normalizePathKey(monitorPageFilter)) {
        return false;
      }
      if (
        q &&
        !row.keyword.toLowerCase().includes(q) &&
        !row.pageLabel.toLowerCase().includes(q) &&
        !row.pagePath.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [tagMonitorRows, monitorVerdictFilter, monitorPageFilter, monitorSearch]);

  const allStats = useMemo(() => {
    const workingCount = tagMonitorRows.filter((r) => r.verdict === "working").length;
    const weakCount = tagMonitorRows.filter((r) => r.verdict === "weak").length;
    const trackingCount = tagMonitorRows.filter((r) => r.verdict === "tracking").length;
    const pausedCount = tagMonitorRows.filter((r) => r.verdict === "paused").length;
    const allowedBots = draft.geo.aiCrawlers.filter((b) => b.allow).length;
    const totalFaqs =
      draft.aeo.faqs.home.items.length +
      draft.aeo.faqs.training.items.length +
      draft.aeo.faqs.canvas.items.length;

    const avgPageScore =
      pageAudits.length > 0
        ? pageAudits.reduce((sum, p) => sum + p.score, 0) / pageAudits.length
        : 0;
    const ga4Connected = Boolean(draft.ga4Config?.connected || seoInsights?.ga4Insights);
    const gscConnected = Boolean(draft.gscConfig?.connected || seoInsights?.gscInsights);
    const hasLlms = draft.geo.llmsTxt.trim().length > 50;

    // 80% on-page audit + 20% AEO/GEO/Analytics wiring
    const readinessBonus =
      (ga4Connected ? 5 : 0) +
      (gscConnected ? 5 : 0) +
      (totalFaqs >= 5 ? 5 : 2) +
      (allowedBots > 0 && hasLlms ? 5 : 0);
    const overallScore = Math.min(100, Math.round(avgPageScore * 0.8 + readinessBonus));

    const activeKeywordSet = new Set<string>();
    for (const p of draft.pages) {
      for (const kw of p.keywords) {
        if (kw.status !== "paused") {
          activeKeywordSet.add(kw.keyword.trim().toLowerCase());
        }
      }
    }
    const newTrendCount =
      trendsResult?.suggestions.filter(
        (s) => !activeKeywordSet.has(s.keyword.trim().toLowerCase())
      ).length ?? 0;

    return {
      routes: draft.pages.length,
      workingCount,
      weakCount,
      trackingCount,
      pausedCount,
      totalTags: tagMonitorRows.length,
      allowedBots,
      totalBots: draft.geo.aiCrawlers.length,
      totalFaqs,
      trackedSessions: seoInsights?.totalTrackedSessions ?? 0,
      rankedQueries: seoInsights?.keywordMetrics.length ?? 0,
      overallScore,
      ga4Connected,
      gscConnected,
      newTrendCount,
      totalTrendCount: trendsResult?.suggestions.length ?? 0,
    };
  }, [tagMonitorRows, draft, pageAudits, seoInsights, trendsResult]);

  const handlePublish = async (nextConfig: SeoConfig = draftRef.current) => {
    if (!canWrite) {
      setStatusBanner({ tone: "error", text: "Read-only permission: seo:write required to save." });
      return;
    }
    setStatusBanner(null);
    await persistSeoSerialized(nextConfig, {
      successBanner:
        "Saved to Google Sheets. Website metadata, FAQs, sitemap.xml, robots.txt, and llms.txt are updated live.",
    });
  };

  const handleDiscard = () => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    clearPendingDraftBackup();
    setDraft(seoConfig);
    setSwapTargetKw(null);
    setStatusBanner({ tone: "info", text: "Discarded unsaved edits and restored latest saved settings." });
  };

  const handleRefreshAll = async () => {
    setRefreshingInsights(true);
    setStatusBanner(null);
    if (canWrite && isDirtyRef.current) {
      await persistSeoSerialized(draftRef.current);
    }
    await adminActions.refresh(true);
    const res = await adminActions.fetchSeoInsights();
    setRefreshingInsights(false);
    if (!res.ok) {
      setStatusBanner({ tone: "error", text: res.error || "Could not refresh live insights." });
      return;
    }
    setStatusBanner({ tone: "success", text: "Synced latest SEO settings & visitor insights from Google Sheets." });
  };

  const handleSyncAllAZ = async () => {
    setSyncingAll(true);
    setStatusBanner(null);
    const notes: string[] = [];

    if (canWrite && isDirtyRef.current) {
      const savedPending = await persistSeoSerialized(draftRef.current);
      notes.push(savedPending ? "pending edits saved" : "local draft preserved");
    }

    await adminActions.refresh(true);

    const activeGa4Id = (
      ga4PropertyId ||
      seoInsights?.integrationHealth?.ga4PropertyId ||
      draft.ga4Config?.propertyId ||
      ""
    ).trim();
    if (canWrite && /^\d{5,20}$/.test(activeGa4Id)) {
      const gaRes = await adminActions.syncGa4Api(
        activeGa4Id,
        draft.ga4Config?.measurementId || "G-3V20G0TXMF",
        ga4Token,
        ga4Days
      );
      notes.push(gaRes.ok ? "GA4 live" : `GA4 skipped (${gaRes.error || "auth"})`);
    }

    const activeGscUrl = (
      gscSiteUrl ||
      seoInsights?.integrationHealth?.gscSiteUrl ||
      draft.gscConfig?.siteUrl ||
      ""
    ).trim();
    if (canWrite && (/^https?:\/\//i.test(activeGscUrl) || /^sc-domain:/i.test(activeGscUrl))) {
      const gscRes = await adminActions.syncGscApi(activeGscUrl, gscToken, gscDays);
      notes.push(
        gscRes.ok
          ? `GSC synced (${gscRes.importedCount ?? 0} queries)`
          : `GSC skipped (${gscRes.error || "auth"})`
      );
    }

    const trendsRes = await adminActions.fetchMarketTrends(DEFAULT_TREND_SEEDS, trendCountry);
    if (trendsRes.ok) {
      setTrendsResult({
        fetchedAt: trendsRes.fetchedAt || new Date().toISOString(),
        suggestions: trendsRes.suggestions || [],
      });
      notes.push(`${trendsRes.suggestions?.length ?? 0} trending ideas`);
    }

    await adminActions.fetchSeoInsights();
    setSyncingAll(false);
    setStatusBanner({
      tone: "success",
      text: `A-Z Sync finished: ${notes.join(" · ") || "Sheets & Insights refreshed"}.`,
    });
  };

  const updatePage = (
    path: string,
    updater: (prev: typeof selectedPage) => typeof selectedPage,
    immediateMessage?: string
  ) => {
    const targetNorm = normalizePathKey(path);
    const base = draftRef.current;
    const nextConfig: SeoConfig = {
      ...base,
      pages: base.pages.map((p) => (normalizePathKey(p.path) === targetNorm ? updater(p) : p)),
    };
    setDraft(nextConfig);
    if (immediateMessage && canWrite) {
      void persistSeoSerialized(nextConfig, { successBanner: immediateMessage });
    }
  };

  const persistQuickSeoConfig = async (
    nextConfig: SeoConfig,
    actionKey: string,
    optimisticMessage: string
  ) => {
    setDraft(nextConfig);
    setTrendFeedback({ tone: "info", text: `${optimisticMessage} Saving to Google Sheets...` });
    setStatusBanner({ tone: "info", text: `${optimisticMessage} Saving...` });
    if (!canWrite) return;
    await persistSeoSerialized(nextConfig, {
      quickKey: actionKey,
      successBanner: `${optimisticMessage} Saved live to Google Sheets.`,
      trendSuccessText: `${optimisticMessage} Saved live to Google Sheets.`,
    });
  };

  const handleAddKeyword = (
    targetPath: string,
    rawKeyword: string,
    source: SeoKeywordEntry["source"] = "manual",
    autoSave = true
  ) => {
    const clean = rawKeyword.trim();
    if (!clean) return;
    const base = draftRef.current;
    const targetNorm = normalizePathKey(targetPath);
    const targetPage = base.pages.find((p) => normalizePathKey(p.path) === targetNorm);
    if (!targetPage) {
      setTrendFeedback({ tone: "error", text: `Target page (${targetPath}) was not found.` });
      return;
    }
    if (targetPage.keywords.some((k) => k.keyword.trim().toLowerCase() === clean.toLowerCase())) {
      const msg = `"${clean}" is already targeted on ${targetPage.label}.`;
      setTrendFeedback({ tone: "info", text: msg });
      setStatusBanner({ tone: "info", text: msg });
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
    const nextConfig: SeoConfig = {
      ...base,
      pages: base.pages.map((p) =>
        normalizePathKey(p.path) === targetNorm
          ? { ...p, keywords: [entry, ...p.keywords] }
          : p
      ),
    };
    if (autoSave) {
      void persistQuickSeoConfig(
        nextConfig,
        clean,
        `Added "${clean}" to ${targetPage.label}.`
      );
      return;
    }
    setDraft(nextConfig);
    setStatusBanner({
      tone: "success",
      text: `Added "${clean}" to ${targetPage.label}. Auto-saving...`,
    });
  };

  const handleReplaceKeyword = (
    targetPath: string,
    oldKeyword: string,
    replacementKeyword: string,
    autoSave = true
  ) => {
    const clean = replacementKeyword.trim();
    if (!clean) return;
    const base = draftRef.current;
    const targetNorm = normalizePathKey(targetPath);
    const targetPage = base.pages.find((p) => normalizePathKey(p.path) === targetNorm);
    if (!targetPage) return;

    const cleanLower = clean.toLowerCase();
    const oldLower = oldKeyword.trim().toLowerCase();
    const nextKeywords = targetPage.keywords
      .filter((k) => k.keyword.trim().toLowerCase() === oldLower || k.keyword.trim().toLowerCase() !== cleanLower)
      .map((k) =>
        k.keyword.trim().toLowerCase() === oldLower
          ? {
              keyword: clean,
              status: "active" as const,
              source: "trend" as const,
              impressions: 0,
              clicks: 0,
              position: null,
              ctr: 0,
              updatedAt: new Date().toISOString(),
            }
          : k
      );

    const nextConfig: SeoConfig = {
      ...base,
      pages: base.pages.map((p) =>
        normalizePathKey(p.path) === targetNorm ? { ...p, keywords: nextKeywords } : p
      ),
    };

    setSwapTargetKw(null);
    setSwapReplacement("");

    const msg = `Replaced "${oldKeyword}" with "${clean}" on ${targetPage.label}.`;
    if (autoSave) {
      void persistQuickSeoConfig(nextConfig, clean, msg);
      return;
    }
    setDraft(nextConfig);
    setStatusBanner({
      tone: "success",
      text: `${msg} Auto-saving...`,
    });
  };

  const handleSetKeywordStatus = (
    targetPath: string,
    keywordText: string,
    nextStatus: SeoKeywordStatus
  ) => {
    const base = draftRef.current;
    const targetNorm = normalizePathKey(targetPath);
    const kwLower = keywordText.trim().toLowerCase();
    const targetPage = base.pages.find((p) => normalizePathKey(p.path) === targetNorm);
    if (!targetPage) return;

    const nextConfig: SeoConfig = {
      ...base,
      pages: base.pages.map((p) =>
        normalizePathKey(p.path) === targetNorm
          ? {
              ...p,
              keywords: p.keywords.map((item) =>
                item.keyword.trim().toLowerCase() === kwLower
                  ? { ...item, status: nextStatus, updatedAt: new Date().toISOString() }
                  : item
              ),
            }
          : p
      ),
    };
    const label =
      nextStatus === "performing"
        ? "Working"
        : nextStatus === "underperforming"
          ? "Weak"
          : nextStatus === "paused"
            ? "Paused"
            : "Active";
    void persistQuickSeoConfig(
      nextConfig,
      keywordText,
      `Marked "${keywordText}" as ${label} on ${targetPage.label}.`
    );
  };

  const handleAutoEvaluateAllTags = () => {
    const verdictByKey = new Map<string, TagVerdict>();
    for (const r of tagMonitorRows) {
      if (r.configuredOnPage) {
        verdictByKey.set(`${normalizePathKey(r.pagePath)}::${r.keyword.trim().toLowerCase()}`, r.verdict);
      }
    }
    const base = draftRef.current;
    let workingSaved = 0;
    let weakSaved = 0;
    let trackingSaved = 0;

    const nextPages = base.pages.map((page) => {
      const norm = normalizePathKey(page.path);
      return {
        ...page,
        keywords: page.keywords.map((kw) => {
          if (kw.status === "paused") return kw;
          const v = verdictByKey.get(`${norm}::${kw.keyword.trim().toLowerCase()}`) ?? "tracking";
          const nextStatus: SeoKeywordStatus =
            v === "working" ? "performing" : v === "weak" ? "underperforming" : "active";
          if (nextStatus === "performing") workingSaved += 1;
          else if (nextStatus === "underperforming") weakSaved += 1;
          else trackingSaved += 1;
          return { ...kw, status: nextStatus, updatedAt: new Date().toISOString() };
        }),
      };
    });

    const nextConfig: SeoConfig = { ...base, pages: nextPages };
    setDraft(nextConfig);
    const summary = `Tag Audit saved live: ${workingSaved} Working, ${weakSaved} Weak, ${trackingSaved} Tracking.`;
    if (canWrite) {
      void persistSeoSerialized(nextConfig, { successBanner: summary });
    } else {
      setStatusBanner({ tone: "info", text: summary });
    }
  };

  const handleBulkReplaceWeakWithTrends = async () => {
    if (!canWrite) return;
    let poolList = trendsResult?.suggestions ?? [];
    if (poolList.length === 0) {
      const fetched = await adminActions.fetchMarketTrends(DEFAULT_TREND_SEEDS, trendCountry);
      if (fetched.ok && fetched.suggestions) {
        poolList = fetched.suggestions;
        setTrendsResult({
          fetchedAt: fetched.fetchedAt || new Date().toISOString(),
          suggestions: poolList,
        });
      }
    }
    if (poolList.length === 0) {
      setStatusBanner({ tone: "error", text: "No trending keywords loaded yet — try refreshing trends." });
      return;
    }

    const weakKeysByPage = new Map<string, Set<string>>();
    for (const r of tagMonitorRows) {
      if (r.configuredOnPage && r.verdict === "weak") {
        const norm = normalizePathKey(r.pagePath);
        const set = weakKeysByPage.get(norm) || new Set<string>();
        set.add(r.keyword.trim().toLowerCase());
        weakKeysByPage.set(norm, set);
      }
    }

    const base = draftRef.current;
    let replacedCount = 0;
    const nowIso = new Date().toISOString();

    const nextPages = base.pages.map((page) => {
      const norm = normalizePathKey(page.path);
      const isPolicyPage = norm === "/privacy/" || norm === "/cookies/";
      if (isPolicyPage) return page;
      const weakSet = weakKeysByPage.get(norm) || new Set<string>();
      if (weakSet.size === 0) return page;

      const keptSet = new Set(
        page.keywords
          .filter((k) => !weakSet.has(k.keyword.trim().toLowerCase()) && k.status !== "underperforming")
          .map((k) => k.keyword.trim().toLowerCase())
      );

      const candidates = poolList
        .map((s) => s.keyword.trim())
        .filter((kw) => kw && !keptSet.has(kw.toLowerCase()));
      let cursor = 0;

      const nextKeywords: SeoKeywordEntry[] = [];
      for (const kw of page.keywords) {
        const kwLower = kw.keyword.trim().toLowerCase();
        const isWeak = weakSet.has(kwLower) || kw.status === "underperforming";
        if (!isWeak) {
          nextKeywords.push(kw);
          continue;
        }
        while (cursor < candidates.length && keptSet.has(candidates[cursor].toLowerCase())) {
          cursor += 1;
        }
        const replacement = candidates[cursor];
        if (!replacement) {
          // If no unused trend remains for this slot, keep or drop duplicates cleanly
          continue;
        }
        cursor += 1;
        keptSet.add(replacement.toLowerCase());
        replacedCount += 1;
        nextKeywords.push({
          keyword: replacement,
          status: "active",
          source: "trend",
          impressions: 0,
          clicks: 0,
          position: null,
          ctr: 0,
          updatedAt: nowIso,
        });
      }

      return { ...page, keywords: nextKeywords };
    });

    if (replacedCount === 0) {
      setStatusBanner({ tone: "info", text: "No replaceable weak keywords found on active pages." });
      return;
    }

    const nextConfig: SeoConfig = { ...base, pages: nextPages };
    setDraft(nextConfig);
    await persistSeoSerialized(nextConfig, {
      successBanner: `Replaced ${replacedCount} weak tags with live trending keywords & saved to Google Sheets.`,
    });
  };

  const handleSwapWeakestOnPage = (targetPath: string, newKeyword: string) => {
    const clean = newKeyword.trim();
    if (!clean) return;
    const targetNorm = normalizePathKey(targetPath);
    const page = draftRef.current.pages.find((p) => normalizePathKey(p.path) === targetNorm);
    if (!page) return;
    const weakMonitor = tagMonitorRows.find(
      (r) => r.configuredOnPage && normalizePathKey(r.pagePath) === targetNorm && r.verdict === "weak"
    );
    const weak =
      page.keywords.find((k) => k.status === "underperforming") ||
      (weakMonitor
        ? page.keywords.find(
            (k) => k.keyword.trim().toLowerCase() === weakMonitor.keyword.trim().toLowerCase()
          )
        : undefined) ||
      page.keywords.find((k) => k.status === "paused");
    if (!weak) {
      const alreadyOnPage = page.keywords.some(
        (k) => k.keyword.trim().toLowerCase() === clean.toLowerCase()
      );
      if (alreadyOnPage) {
        const msg = `${page.label} has no weak/paused keywords left, and "${clean}" is already active there.`;
        setTrendFeedback({ tone: "info", text: msg });
        setStatusBanner({ tone: "info", text: msg });
        return;
      }
      handleAddKeyword(targetPath, clean, "trend", true);
      return;
    }
    handleReplaceKeyword(targetPath, weak.keyword, clean, true);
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

  const handleSyncGscRange = async (daysOverride?: number) => {
    const daysToUse = daysOverride ?? gscDays;
    if (daysOverride && daysOverride !== gscDays) {
      setGscDays(daysOverride);
    }
    setSyncingGsc(true);
    setStatusBanner(null);
    const activeUrl = (
      gscSiteUrl ||
      seoInsights?.integrationHealth?.gscSiteUrl ||
      draft.gscConfig?.siteUrl ||
      "sc-domain:equation14.com"
    ).trim();
    const res = await adminActions.syncGscApi(activeUrl, gscToken, daysToUse);
    setSyncingGsc(false);
    if (!res.ok) {
      setStatusBanner({ tone: "error", text: res.error || "GSC sync failed." });
      return;
    }
    setStatusBanner({
      tone: "success",
      text: `Synced ${res.importedCount ?? 0} Search Console queries (${daysToUse}d) & updated sitemap status.`,
    });
  };

  const handleResubmitSitemap = async () => {
    if (!canWrite) return;
    setSyncingGsc(true);
    setStatusBanner(null);
    const activeUrl = (
      gscSiteUrl ||
      seoInsights?.integrationHealth?.gscSiteUrl ||
      draft.gscConfig?.siteUrl ||
      "sc-domain:equation14.com"
    ).trim();
    const res = await adminActions.resubmitGscSitemap(
      activeUrl,
      `${PUBLIC_SITE_ORIGIN}/sitemap.xml`
    );
    setSyncingGsc(false);
    if (!res.ok) {
      setStatusBanner({ tone: "error", text: res.error || "Could not resubmit sitemap." });
      return;
    }
    setStatusBanner({
      tone: "success",
      text: "Resubmitted https://www.equation14.com/sitemap.xml to Google Search Console.",
    });
  };

  const handleVerifyLiveEndpoints = async () => {
    setVerifyingEndpoints(true);
    const res = await adminActions.verifySeoEndpoints();
    setVerifyingEndpoints(false);
    if (res.ok && res.data) {
      setEndpointVerification(res.data);
      setStatusBanner({
        tone: "success",
        text: `Live check complete (${res.data.siteOrigin}): robots.txt, llms.txt, sitemap & schemas verified.`,
      });
    } else {
      setStatusBanner({
        tone: "error",
        text: res.error || "Could not verify live website endpoints.",
      });
    }
  };

  const handleGscApiSync = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleSyncGscRange(gscDays);
  };

  const handleGa4ApiSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPropId = ga4PropertyId.trim();
    if (!/^\d{5,20}$/.test(cleanPropId)) {
      setStatusBanner({
        tone: "error",
        text: "Enter your numeric GA4 Property ID (e.g. 571020055 from GA4 Admin -> Property details).",
      });
      return;
    }
    setSyncingGa4(true);
    setStatusBanner(null);
    const res = await adminActions.syncGa4Api(
      cleanPropId,
      draft.ga4Config?.measurementId || "G-3V20G0TXMF",
      ga4Token,
      ga4Days
    );
    setSyncingGa4(false);
    if (!res.ok) {
      setStatusBanner({ tone: "error", text: res.error || "GA4 Data API sync failed." });
      return;
    }
    setStatusBanner({
      tone: "success",
      text: "Synced live visitors, pageviews, engagement rate, and traffic channels from Google Analytics 4.",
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
        text: "Could not read CSV rows. Export 'Queries' from Search Console (columns: Top queries, Clicks, Impressions, CTR, Position).",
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
      text: `Imported ${res.importedCount ?? rows.length} Search Console rows from "${file.name}".`,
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
      setStatusBanner({ tone: "error", text: res.error || "Image upload failed." });
      return;
    }
    const nextUrl = res.mediaUrl as string;
    updatePage(
      selectedPage.path,
      (page) => ({ ...page, ogImage: nextUrl }),
      `Uploaded and saved social preview image for ${selectedPage.path}.`
    );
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

  const selectedPageAudit = useMemo(
    () => pageAudits.find((a) => a.page.path === selectedPage?.path),
    [pageAudits, selectedPage]
  );

  const targetedPagesByKeyword = useMemo(() => {
    const map = new Map<
      string,
      Array<{ pagePath: string; pageLabel: string; status: SeoKeywordStatus }>
    >();
    for (const p of draft.pages) {
      for (const kw of p.keywords) {
        if (kw.status === "paused") continue;
        const norm = kw.keyword.trim().toLowerCase();
        const existing = map.get(norm) || [];
        existing.push({ pagePath: p.path, pageLabel: p.label, status: kw.status });
        map.set(norm, existing);
      }
    }
    return map;
  }, [draft.pages]);

  const selectedTrendPage = useMemo(
    () =>
      draft.pages.find(
        (p) => normalizePathKey(p.path) === normalizePathKey(trendTargetPath)
      ) ?? draft.pages[0],
    [draft.pages, trendTargetPath]
  );

  const selectedTrendPageWeakCount = useMemo(
    () =>
      selectedTrendPage
        ? selectedTrendPage.keywords.filter(
            (k) => k.status === "underperforming" || k.status === "paused"
          ).length
        : 0,
    [selectedTrendPage]
  );

  const enrichedTrendSuggestions = useMemo(() => {
    const targetNorm = normalizePathKey(trendTargetPath);
    return (trendsResult?.suggestions ?? []).map((item) => {
      const matches = targetedPagesByKeyword.get(item.keyword.trim().toLowerCase()) || [];
      const onTargetPage = matches.some(
        (m) => normalizePathKey(m.pagePath) === targetNorm
      );
      return {
        ...item,
        matchedPages: matches,
        onTargetPage,
        isTargetedAnywhere: matches.length > 0,
      };
    });
  }, [trendsResult, targetedPagesByKeyword, trendTargetPath]);

  const visibleTrendSuggestions = useMemo(() => {
    if (trendsViewFilter === "new") {
      return enrichedTrendSuggestions.filter((s) => !s.isTargetedAnywhere);
    }
    if (trendsViewFilter === "targeted") {
      return enrichedTrendSuggestions.filter((s) => s.isTargetedAnywhere);
    }
    return enrichedTrendSuggestions;
  }, [enrichedTrendSuggestions, trendsViewFilter]);

  const apiBase = getApiBaseUrl();
  const titleLen = selectedPage?.title.length ?? 0;
  const descLen = selectedPage?.description.length ?? 0;
  const ga4Totals = seoInsights?.ga4Insights?.totals;

  const handleExportExcel = (scope: "all" | WorkspaceTab) => {
    const dateStamp = new Date().toISOString().slice(0, 10);

    const executiveSummarySheet: ExcelWorksheetSpec = {
      name: "1. Executive Summary",
      headers: ["Metric", "Value", "Details"],
      rows: [
        ["Generated At", new Date().toLocaleString("en-IN"), "EQ14 Admin SEO/AEO/GEO Report"],
        ["Overall SEO Health Score", `${allStats.overallScore}%`, "On-page audit + AEO + GEO + GA4/GSC"],
        ["Website Routes Monitored", allStats.routes, "Published pages in sitemap"],
        ["Total Tags & Keywords", allStats.totalTags, `${allStats.workingCount} working · ${allStats.weakCount} weak · ${allStats.trackingCount} tracking · ${allStats.pausedCount} paused`],
        ["GA4 Active Users (28d)", ga4Totals?.activeUsers ?? 0, ga4Totals ? `Property ${seoInsights?.ga4Insights?.propertyId}` : "Not synced yet"],
        ["GA4 Sessions (28d)", ga4Totals?.sessions ?? 0, `Measurement ID ${draft.ga4Config?.measurementId || "G-3V20G0TXMF"}`],
        ["GA4 Page Views (28d)", ga4Totals?.pageViews ?? 0, `${ga4Totals?.engagementRate ?? 0}% engagement · ${formatDurationLabel(ga4Totals?.avgSessionDurationSec ?? 0)} avg duration`],
        ["Google Sheets Sessions", allStats.trackedSessions, `Provider: ${seoInsights?.integrationHealth?.databaseProvider || "google-sheets"}`],
        ["GSC Synced Property", draft.gscConfig?.siteUrl || seoInsights?.integrationHealth?.gscSiteUrl || "", draft.gscConfig?.connected ? `Last synced ${draft.gscConfig.lastSyncedAt}` : "Not synced yet"],
        ["GSC Ranking Queries", allStats.rankedQueries, "Rows synced from Search Console"],
        ["Live Trending Suggestions", allStats.totalTrendCount, `${allStats.newTrendCount} new untapped trends (${trendCountry.toUpperCase()})`],
        ["AEO FAQs Configured", allStats.totalFaqs, `Home (${draft.aeo.faqs.home.items.length}) · Training (${draft.aeo.faqs.training.items.length}) · Canvas (${draft.aeo.faqs.canvas.items.length})`],
        ["GEO AI Bots Allowed", `${allStats.allowedBots} / ${allStats.totalBots}`, "Controlled via /robots.txt & /llms.txt"],
        ["Service Account Email", seoInsights?.integrationHealth?.serviceAccountEmail || "", seoInsights?.integrationHealth?.spreadsheetId || ""],
      ],
    };

    const pageAuditSheet: ExcelWorksheetSpec = {
      name: "Page SEO Audit",
      headers: [
        "Page Label",
        "URL Path",
        "SEO Score (%)",
        "Visibility Tier",
        "Live Views",
        "Avg Stay (sec)",
        "Title OK",
        "Title Length",
        "Desc OK",
        "Desc Length",
        "OG Image OK",
        "Indexable",
        "Active Tags",
        "Weak Tags",
        "FAQs",
        "What New to Add (Recommendations)",
        "Suggested Keywords to Add",
      ],
      rows: pageAudits.map((row) => [
        row.page.label,
        row.page.path,
        row.score,
        row.growthPlan.visibilityTier,
        row.primaryViews,
        row.primaryAvgSec,
        row.titleOk,
        row.titleLen,
        row.descOk,
        row.descLen,
        row.ogOk,
        row.indexOk,
        row.workingTags + row.activeTags,
        row.weakTags,
        row.faqCount,
        row.growthPlan.recommendations.join(" | "),
        row.growthPlan.suggestedKeywords.join(", "),
      ]),
    };

    const tagsVerdictSheet: ExcelWorksheetSpec = {
      name: "Tags & Verdicts",
      headers: [
        "Keyword / Tag",
        "Target Page",
        "URL Path",
        "Source",
        "Admin Status",
        "Verdict",
        "Impressions",
        "Clicks",
        "CTR (%)",
        "Avg Position",
        "Page Views",
        "Configured on Page",
        "Insight & Reason",
      ],
      rows: tagMonitorRows.map((r) => [
        r.keyword,
        r.pageLabel,
        r.pagePath,
        r.source,
        r.status,
        verdictBadgeMeta(r.verdict).label,
        r.impressions,
        r.clicks,
        Number((r.ctr * 100).toFixed(2)),
        r.position ?? "",
        r.pageViews,
        r.configuredOnPage,
        r.reason,
      ]),
    };

    const pagesMetadataSheet: ExcelWorksheetSpec = {
      name: "Pages Metadata",
      headers: [
        "Page Label",
        "URL Path",
        "SEO Title",
        "Title Chars",
        "Meta Description",
        "Desc Chars",
        "OG Title",
        "OG Description",
        "OG Image URL",
        "Indexable",
        "Follow Links",
        "Priority",
        "Change Frequency",
        "SEO Score (%)",
      ],
      rows: pageAudits.map(({ page, score, titleLen: tLen, descLen: dLen }) => [
        page.label,
        page.path,
        page.title,
        tLen,
        page.description,
        dLen,
        page.ogTitle,
        page.ogDescription,
        page.ogImage,
        page.indexable,
        page.follow,
        page.priority,
        page.changeFrequency,
        score,
      ]),
    };

    const pageKeywordsMatrixSheet: ExcelWorksheetSpec = {
      name: "Page Keywords Detail",
      headers: [
        "Page Label",
        "URL Path",
        "Keyword / Tag",
        "Status",
        "Source",
        "In SEO Title",
        "In Meta Desc",
        "Impressions",
        "Clicks",
        "Position",
        "Updated At",
      ],
      rows: draft.pages.flatMap((page) =>
        page.keywords.map((kw) => {
          const kwLower = kw.keyword.trim().toLowerCase();
          return [
            page.label,
            page.path,
            kw.keyword,
            kw.status,
            kw.source,
            page.title.toLowerCase().includes(kwLower),
            page.description.toLowerCase().includes(kwLower),
            kw.impressions,
            kw.clicks,
            kw.position ?? "",
            kw.updatedAt || "",
          ];
        })
      ),
    };

    const ga4ChannelsSheet: ExcelWorksheetSpec = {
      name: "GA4 Summary & Channels",
      headers: ["Category", "Label", "Sessions / Metric", "Users / Value", "Extra Notes"],
      rows: [
        ["GA4 Config", "Measurement ID", draft.ga4Config?.measurementId || "G-3V20G0TXMF", "", `Property ID: ${seoInsights?.ga4Insights?.propertyId || ga4PropertyId || "Not set"}`],
        ["GA4 Totals (28d)", "Active Users", seoInsights?.ga4Insights?.totals.activeUsers ?? 0, "", "Live GA4 Data API"],
        ["GA4 Totals (28d)", "Sessions", seoInsights?.ga4Insights?.totals.sessions ?? 0, "", ""],
        ["GA4 Totals (28d)", "Page Views", seoInsights?.ga4Insights?.totals.pageViews ?? 0, "", ""],
        ["GA4 Totals (28d)", "Engagement Rate (%)", seoInsights?.ga4Insights?.totals.engagementRate ?? 0, "", ""],
        ["GA4 Totals (28d)", "Avg Session Duration (sec)", seoInsights?.ga4Insights?.totals.avgSessionDurationSec ?? 0, "", formatDurationLabel(seoInsights?.ga4Insights?.totals.avgSessionDurationSec ?? 0)],
        ...(seoInsights?.ga4Insights?.channels ?? []).map((c) => [
          "GA4 Acquisition Channel",
          c.channel,
          c.sessions,
          c.activeUsers,
          "sessions / active users",
        ]),
        ...(seoInsights?.referrerBreakdown ?? []).map((r) => [
          "Sheets Referrer Channel",
          r.channel,
          r.sessions,
          r.leads,
          "sessions / leads",
        ]),
      ],
    };

    const ga4TopPagesSheet: ExcelWorksheetSpec = {
      name: "GA4 & Sheets Top Pages",
      headers: ["Page Path", "GA4 Page Views", "GA4 Active Users", "GA4 Avg Time (sec)", "Sheets Views", "Sheets Avg Time (sec)", "Leads"],
      rows: (() => {
        const paths = new Set<string>();
        trafficByPath.forEach((_, p) => paths.add(p));
        return Array.from(paths).map((p) => {
          const t = trafficByPath.get(p);
          return [
            p,
            t?.ga4Views ?? 0,
            t?.ga4Users ?? 0,
            t?.ga4AvgSec ?? 0,
            t?.sheetsViews ?? 0,
            t?.sheetsAvgSec ?? 0,
            t?.leads ?? 0,
          ];
        });
      })(),
    };

    const gscQueriesSheet: ExcelWorksheetSpec = {
      name: "Search Console & Sitemaps",
      headers: ["Section", "Item / Query", "Page / Details", "Position / Indexed", "Impressions / Submitted", "Clicks / Errors", "CTR (%)"],
      rows: [
        ...(seoInsights?.gscInsights
          ? [
              [
                "GSC 28d Totals",
                seoInsights.gscInsights.siteUrl,
                `Synced ${seoInsights.gscInsights.fetchedAt}`,
                seoInsights.gscInsights.totals.position ?? "",
                seoInsights.gscInsights.totals.impressions,
                seoInsights.gscInsights.totals.clicks,
                seoInsights.gscInsights.totals.ctr,
              ],
              ...seoInsights.gscInsights.sitemaps.map((sm) => [
                "Sitemap Indexing",
                sm.path,
                `Last downloaded ${sm.lastDownloaded ? sm.lastDownloaded.slice(0, 10) : "—"}`,
                `${sm.indexed} indexed`,
                `${sm.submitted} submitted`,
                `${sm.errors} errors / ${sm.warnings} warn`,
                "",
              ]),
              ...seoInsights.gscInsights.topPages.map((p) => [
                "GSC Page",
                p.pagePath,
                "Search Console page impressions",
                p.position ?? "",
                p.impressions,
                p.clicks,
                p.ctr,
              ]),
            ]
          : []),
        ...(seoInsights?.keywordMetrics ?? []).map((r) => [
          "GSC Query",
          r.keyword,
          r.pagePath,
          r.position ?? "",
          r.impressions,
          r.clicks,
          Number((r.ctr * 100).toFixed(2)),
        ]),
      ],
    };

    const trendsSheet: ExcelWorksheetSpec = {
      name: "Trending Keywords",
      headers: ["Trending Query", "Seed Topic", "Rank Order", "Country", "Already Targeted?", "Targeted Pages", "Source"],
      rows: enrichedTrendSuggestions.map((t) => [
        t.keyword,
        t.seed,
        t.rankOrder,
        trendCountry.toUpperCase(),
        t.isTargetedAnywhere,
        t.matchedPages.map((m) => m.pageLabel).join(", "),
        t.source,
      ]),
    };

    const countryVisitorsSheet: ExcelWorksheetSpec = {
      name: "Visitor Countries",
      headers: ["Source", "Country", "Top City / Users", "Sessions", "Leads / Page Views"],
      rows: [
        ...(seoInsights?.ga4Insights?.countries ?? []).map((c) => [
          "GA4 Live",
          c.country,
          `${c.activeUsers} active users`,
          c.sessions,
          c.pageViews,
        ]),
        ...(seoInsights?.countryBreakdown ?? []).map((c) => [
          "Website Visitor Logs",
          c.country,
          c.topCity || "—",
          c.sessions,
          c.leads,
        ]),
      ],
    };

    const aeoBrandSheet: ExcelWorksheetSpec = {
      name: "AEO Brand Profile",
      headers: ["Field", "Value"],
      rows: [
        ["Brand Name", draft.aeo.organization.name],
        ["Legal Name", draft.aeo.organization.legalName],
        ["Slogan / Tagline", draft.aeo.organization.slogan],
        ["About Summary", draft.aeo.organization.description],
        ["Email", draft.aeo.organization.email],
        ["Phone", draft.aeo.organization.phone],
        ["Street Address", draft.aeo.organization.streetAddress],
        ["City", draft.aeo.organization.addressLocality],
        ["Country", draft.aeo.organization.addressCountry],
        ["Service Area", draft.aeo.organization.areaServed],
      ],
    };

    const aeoFaqsSheet: ExcelWorksheetSpec = {
      name: "AEO Page FAQs",
      headers: ["Section", "Page Path", "FAQ Heading", "Question #", "Question", "Answer"],
      rows: (["home", "training", "canvas"] as const).flatMap((key) => {
        const col = draft.aeo.faqs[key];
        return col.items.map((item, idx) => [
          key.toUpperCase(),
          col.path,
          col.heading,
          idx + 1,
          item.question,
          item.answer,
        ]);
      }),
    };

    const geoBotsSheet: ExcelWorksheetSpec = {
      name: "GEO AI Bots & Endpoints",
      headers: ["Type", "Bot / Endpoint", "Permission / URL"],
      rows: [
        ...draft.geo.aiCrawlers.map((b) => ["AI Crawler", b.userAgent, b.allow ? "Allowed" : "Blocked"]),
        ["Public Endpoint", "Website Sitemap", `${PUBLIC_SITE_ORIGIN}/sitemap.xml`],
        ["Public Endpoint", "Website Robots.txt", `${PUBLIC_SITE_ORIGIN}/robots.txt`],
        ["Public Endpoint", "Website llms.txt", `${PUBLIC_SITE_ORIGIN}/llms.txt`],
        ["Backend Endpoint", "Live SEO JSON Export", `${apiBase}/api/public/seo-export`],
        ["Deploy Hook", "Rebuild Webhook URL", draft.geo.rebuildWebhookUrl || "Not configured"],
      ],
    };

    const geoLlmsSheet: ExcelWorksheetSpec = {
      name: "GEO llms.txt Content",
      headers: ["Line #", "llms.txt Content"],
      rows: draft.geo.llmsTxt.split(/\r?\n/).map((line, i) => [i + 1, line]),
    };

    const integrationHealthSheet: ExcelWorksheetSpec = {
      name: "Integration Health",
      headers: ["Key", "Value"],
      rows: [
        ["Database Provider", seoInsights?.integrationHealth?.databaseProvider || dbStatus],
        ["Google Spreadsheet ID", seoInsights?.integrationHealth?.spreadsheetId || ""],
        ["Service Account Email", seoInsights?.integrationHealth?.serviceAccountEmail || ""],
        ["Google Error", seoInsights?.integrationHealth?.googleError || "None"],
        ["GSC Property URL", seoInsights?.integrationHealth?.gscSiteUrl || gscSiteUrl],
        ["GA4 Measurement ID", seoInsights?.integrationHealth?.ga4MeasurementId || "G-3V20G0TXMF"],
        ["GA4 Property ID", seoInsights?.integrationHealth?.ga4PropertyId || ga4PropertyId],
      ],
    };

    const bundleMap: Record<"all" | WorkspaceTab, { file: string; label: string; sheets: ExcelWorksheetSpec[] }> = {
      all: {
        file: `eq14-complete-seo-aeo-geo-report-${dateStamp}.xlsx`,
        label: "Complete SEO, AEO & GEO Excel Report",
        sheets: [
          executiveSummarySheet,
          countryVisitorsSheet,
          pageAuditSheet,
          tagsVerdictSheet,
          ga4ChannelsSheet,
          ga4TopPagesSheet,
          gscQueriesSheet,
          trendsSheet,
          aeoBrandSheet,
          aeoFaqsSheet,
          geoBotsSheet,
        ],
      },
      analysis: {
        file: `eq14-az-monitor-report-${dateStamp}.xlsx`,
        label: "A–Z Monitor Excel Report",
        sheets: [executiveSummarySheet, countryVisitorsSheet, pageAuditSheet, tagsVerdictSheet, integrationHealthSheet],
      },
      seo: {
        file: `eq14-pages-keywords-report-${dateStamp}.xlsx`,
        label: "Pages & Keywords Excel Report",
        sheets: [pagesMetadataSheet, pageKeywordsMatrixSheet, pageAuditSheet],
      },
      rankings: {
        file: `eq14-ga4-gsc-trends-report-${dateStamp}.xlsx`,
        label: "GA4, GSC & Trends Excel Report",
        sheets: [countryVisitorsSheet, ga4ChannelsSheet, ga4TopPagesSheet, gscQueriesSheet, trendsSheet],
      },
      aeo: {
        file: `eq14-aeo-brand-faqs-report-${dateStamp}.xlsx`,
        label: "AEO (FAQs & Brand) Excel Report",
        sheets: [aeoBrandSheet, aeoFaqsSheet],
      },
      geo: {
        file: `eq14-geo-ai-bots-llms-report-${dateStamp}.xlsx`,
        label: "GEO (AI Bots & llms.txt) Excel Report",
        sheets: [geoBotsSheet, geoLlmsSheet],
      },
    };

    const chosen = bundleMap[scope];
    downloadExcelWorkbook(chosen.file, chosen.sheets);
    setExcelMenuOpen(false);
    setStatusBanner({
      tone: "success",
      text: `Downloaded ${chosen.label} (${chosen.file}) with ${chosen.sheets.length} Excel worksheet(s).`,
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-12">
      {/* Header Bar */}
      <div className="adm-card relative flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px] rounded-t-2xl"
          style={{
            backgroundImage:
              "linear-gradient(90deg, var(--eq-accent), var(--eq-secondary), var(--eq-gold))",
          }}
        />
        <div className="flex items-start gap-3.5 sm:items-center">
          <span className="adm-accent-soft inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
            <SearchCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight">SEO, AEO &amp; GEO Monitor</h2>
              <span
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                  dbStatus === "connected"
                    ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                    : "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                )}
              >
                {dbStatus === "connected" ? "Sheets Live" : "Connecting..."}
              </span>
              {allStats.ga4Connected && (
                <span className="rounded-full border border-sky-500/30 bg-sky-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  GA4 Active
                </span>
              )}
              {allStats.gscConnected && (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  GSC Synced
                </span>
              )}
            </div>
            <p className="adm-text-subtle mt-1 text-xs leading-relaxed sm:text-sm">
              Complete A–Z monitor for page health, keyword performance (working vs weak), live Google trends, GA4 traffic, FAQs, and AI bots.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div ref={excelMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setExcelMenuOpen((v) => !v)}
              aria-expanded={excelMenuOpen}
              className="adm-surface-muted inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold hover:border-[var(--eq-accent)]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Excel Reports</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
            </button>

            {excelMenuOpen && (
              <div className="adm-card absolute left-0 z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border p-2 shadow-xl">
                <button
                  type="button"
                  onClick={() => handleExportExcel("all")}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl bg-emerald-500/12 px-3 py-2.5 text-left text-xs font-bold text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-200"
                >
                  <span className="flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Complete SEO, AEO &amp; GEO Report</span>
                  </span>
                  <span className="font-mono text-[10px]">.xlsx</span>
                </button>

                <div className="my-1.5 border-t border-[var(--eq-border)]" />
                <p className="adm-text-muted px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider">
                  Section-Wise Reports
                </p>

                {(
                  [
                    ["analysis", "A–Z Monitor (Audit & Tags)"],
                    ["seo", "Pages & Keywords"],
                    ["rankings", "GA4, GSC & Trends"],
                    ["aeo", "AEO (FAQs & Brand)"],
                    ["geo", "GEO (AI Bots & llms.txt)"],
                  ] as const
                ).map(([scope, label]) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => handleExportExcel(scope)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium hover:bg-[var(--eq-surface-muted)]"
                  >
                    <span>{label}</span>
                    <Download className="h-3 w-3 opacity-65" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={syncingAll || refreshingInsights}
            onClick={() => void handleSyncAllAZ()}
            className="adm-surface-muted inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold hover:border-[var(--eq-accent)] disabled:opacity-60"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", syncingAll && "animate-spin")} aria-hidden="true" />
            <span>{syncingAll ? "Syncing A–Z..." : "Sync All Live"}</span>
          </button>

          {canWrite && isDirty && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDiscard}
              className="adm-surface-muted inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold hover:border-rose-400"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Discard</span>
            </button>
          )}

          {canWrite && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handlePublish()}
              className="adm-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
              <span>{saving ? "Publishing..." : isDirty ? "Save & Publish *" : "Save & Publish"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Auto-Save / Pending Changes Indicator */}
      {isDirty && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/12 px-4 py-3 text-xs font-semibold text-amber-800 dark:text-amber-300">
          <span>
            {saving
              ? "Saving changes live to Google Sheets..."
              : "Changes backed up locally — auto-saving to Google Sheets (or click Save Now)."}
          </span>
          {canWrite && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handlePublish()}
              className="adm-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{saving ? "Saving..." : "Save Now"}</span>
            </button>
          )}
        </div>
      )}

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

      {/* Executive 5-Card Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="adm-card rounded-2xl border p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="adm-text-subtle text-xs font-medium">SEO Score</p>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-bold",
                allStats.overallScore >= 85
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : allStats.overallScore >= 65
                    ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                    : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
              )}
            >
              {allStats.overallScore >= 85 ? "Strong" : allStats.overallScore >= 65 ? "Good" : "Fix Needed"}
            </span>
          </div>
          <p className="font-mono-num mt-1 text-2xl font-bold">{allStats.overallScore}%</p>
          <div className="adm-surface-muted mt-2 h-1.5 w-full overflow-hidden rounded-full">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${allStats.overallScore}%` }}
            />
          </div>
        </div>

        <div className="adm-card rounded-2xl border p-4">
          <p className="adm-text-subtle text-xs font-medium">Live Traffic (GA4 · 28d)</p>
          <p className="font-mono-num mt-1 text-2xl font-bold">
            {ga4Totals ? ga4Totals.pageViews.toLocaleString() : allStats.trackedSessions}
          </p>
          <p className="adm-text-muted mt-0.5 text-[11px]">
            {ga4Totals
              ? `${ga4Totals.activeUsers} users · ${ga4Totals.engagementRate}% engaged`
              : `${allStats.trackedSessions} Sheets sessions`}
          </p>
        </div>

        <div className="adm-card rounded-2xl border p-4">
          <p className="adm-text-subtle text-xs font-medium">Tags &amp; Keywords</p>
          <p className="font-mono-num mt-1 text-2xl font-bold">
            <span className="text-emerald-600 dark:text-emerald-400">
              {allStats.workingCount + allStats.trackingCount}
            </span>
            <span className="adm-text-muted mx-1 text-base font-normal">/</span>
            <span className="text-lg">{allStats.totalTags}</span>
            <span className="ml-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Active
            </span>
          </p>
          <p className="adm-text-muted mt-0.5 text-[11px]">
            {allStats.workingCount} GSC clicks · {allStats.trackingCount} tracking
            {allStats.weakCount > 0 ? ` · ${allStats.weakCount} weak` : ""}
            {allStats.pausedCount > 0 ? ` · ${allStats.pausedCount} paused` : ""}
          </p>
        </div>

        <div className="adm-card rounded-2xl border p-4">
          <p className="adm-text-subtle text-xs font-medium">Trending Market</p>
          <p className="font-mono-num mt-1 text-2xl font-bold">
            {allStats.totalTrendCount === 0 ? (
              <>
                0<span className="adm-text-muted ml-1 text-xs font-normal">loaded</span>
              </>
            ) : allStats.newTrendCount > 0 ? (
              <>
                {allStats.newTrendCount}
                <span className="adm-text-muted ml-1 text-xs font-normal">new</span>
              </>
            ) : (
              <>
                {allStats.totalTrendCount}
                <span className="ml-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  targeted
                </span>
              </>
            )}
          </p>
          <p className="adm-text-muted mt-0.5 text-[11px]">
            {allStats.totalTrendCount === 0
              ? "Click Sync All Live to scan"
              : allStats.newTrendCount > 0
                ? `${allStats.totalTrendCount} live Google trends loaded`
                : `All ${allStats.totalTrendCount} trends already added`}
          </p>
        </div>

        <div className="adm-card col-span-2 rounded-2xl border p-4 lg:col-span-1">
          <p className="adm-text-subtle text-xs font-medium">AEO &amp; AI Bots</p>
          <p className="font-mono-num mt-1 text-2xl font-bold">
            {allStats.totalFaqs}
            <span className="adm-text-muted ml-1.5 text-sm font-normal">
              FAQs · {allStats.allowedBots}/{allStats.totalBots} bots
            </span>
          </p>
          <p className="adm-text-muted mt-0.5 text-[11px]">Schema + robots.txt + llms.txt</p>
        </div>
      </div>

      {/* Clear Navigation Tabs + Quick Section Excel */}
      <div className="adm-card flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "analysis" as const, label: "A–Z Monitor", icon: BarChart3 },
            { id: "seo" as const, label: "Pages & Keywords", icon: Tag },
            { id: "rankings" as const, label: "GA4, GSC & Trends", icon: TrendingUp },
            { id: "aeo" as const, label: "AEO (FAQs & Brand)", icon: HelpCircle },
            { id: "geo" as const, label: "GEO (AI Bots & llms.txt)", icon: Bot },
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

        <button
          type="button"
          onClick={() => handleExportExcel(activeTab)}
          className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold hover:border-[var(--eq-accent)]"
          title="Download Excel (.xlsx) report for the currently open section"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>
            {activeTab === "analysis"
              ? "Export A–Z Excel"
              : activeTab === "seo"
                ? "Export Pages Excel"
                : activeTab === "rankings"
                  ? "Export Analytics Excel"
                  : activeTab === "aeo"
                    ? "Export AEO Excel"
                    : "Export GEO Excel"}
          </span>
        </button>
      </div>

      {/* TAB 0: A-Z MONITOR */}
      {activeTab === "analysis" && (
        <div className="space-y-5">
          {/* Visual Graphs & Country Visitor Analytics */}
          <SeoVisualCharts
            seoInsights={seoInsights}
            ga4Insights={seoInsights?.ga4Insights}
            pageAudits={pageAudits.map((row) => ({
              path: row.page.path,
              label: row.page.label,
              score: row.score,
              views: row.primaryViews,
              visibilityLabel: row.growthPlan.visibilityTier,
            }))}
            keywordCounts={{
              working: allStats.workingCount,
              tracking: allStats.trackingCount,
              weak: allStats.weakCount,
              paused: allStats.pausedCount,
            }}
            aeoGeoStats={{
              homeFaqs: draft.aeo.faqs.home.items.length,
              trainingFaqs: draft.aeo.faqs.training.items.length,
              canvasFaqs: draft.aeo.faqs.canvas.items.length,
              allowedBots: allStats.allowedBots,
              totalBots: allStats.totalBots,
              targetedTrends: Math.max(0, allStats.totalTrendCount - allStats.newTrendCount),
              newTrends: allStats.newTrendCount,
            }}
            autoRefreshEnabled={autoRefreshEnabled}
            nextRefreshAtMs={nextRefreshAtMs}
            lastLiveSyncAt={lastLiveSyncAt}
            isLiveSyncing={isLiveSyncing}
            syncingGsc={syncingGsc}
            endpointVerification={endpointVerification}
            verifyingEndpoints={verifyingEndpoints}
            onVerifyEndpoints={() => void handleVerifyLiveEndpoints()}
            onToggleAutoRefresh={() =>
              setAutoRefreshEnabled((prev) => {
                const next = !prev;
                if (next) {
                  const due = Date.now() + AUTO_REFRESH_INTERVAL_MS;
                  nextRefreshAtRef.current = due;
                  setNextRefreshAtMs(due);
                }
                return next;
              })
            }
            onRefreshNow={() => void runLiveAutoSync(true)}
            onSyncGa4={() => setActiveTab("rankings")}
            onSyncGsc={(days) => void handleSyncGscRange(days)}
            onResubmitSitemap={() => void handleResubmitSitemap()}
            onOpenTrends={() => setActiveTab("rankings")}
            onSelectPage={(path) => {
              setSelectedPath(path);
              setActiveTab("seo");
            }}
          />

          {/* Section A: Connections & Live Endpoints */}
          <section className="adm-card rounded-2xl border p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">Live Connections &amp; Integration Status</h3>
                <p className="adm-text-subtle mt-0.5 text-xs">
                  Google Analytics, Search Console, Google Sheets database, and live SEO files.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRefreshAll()}
                disabled={refreshingInsights}
                className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:border-[var(--eq-accent)]"
              >
                <RefreshCw className={cn("h-3 w-3", refreshingInsights && "animate-spin")} aria-hidden="true" />
                <span>Refresh Status</span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              {/* GA4 Card */}
              <div className="adm-surface-muted flex flex-col justify-between rounded-xl border p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">Google Analytics 4</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                        allStats.ga4Connected
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                      )}
                    >
                      {allStats.ga4Connected ? "Connected" : "Needs Sync"}
                    </span>
                  </div>
                  <p className="adm-text-subtle mt-1.5 text-xs leading-relaxed">
                    {seoInsights?.ga4Insights ? (
                      <>
                        Property <code className="font-mono font-semibold">{seoInsights.ga4Insights.propertyId}</code> ·{" "}
                        <strong className="text-[var(--eq-fg)]">{seoInsights.ga4Insights.totals.pageViews.toLocaleString()}</strong> views,{" "}
                        <strong className="text-[var(--eq-fg)]">{seoInsights.ga4Insights.totals.activeUsers}</strong> users.
                      </>
                    ) : (
                      <>
                        Stream <code className="font-mono font-semibold">{draft.ga4Config?.measurementId || "G-3V20G0TXMF"}</code> active. Run sync for live metrics.
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("rankings")}
                  className="mt-3 w-fit cursor-pointer text-xs font-semibold text-[var(--eq-accent)] hover:underline"
                >
                  Open GA4 Report →
                </button>
              </div>

              {/* GSC Card */}
              <div className="adm-surface-muted flex flex-col justify-between rounded-xl border p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">Search Console</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                        allStats.gscConnected
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                      )}
                    >
                      {allStats.gscConnected ? "Connected" : "Not Synced"}
                    </span>
                  </div>
                  <p className="adm-text-subtle mt-1.5 text-xs leading-relaxed">
                    {seoInsights?.gscInsights ? (
                      <>
                        <code className="font-mono">{seoInsights.gscInsights.siteUrl}</code> ·{" "}
                        <strong className="text-[var(--eq-fg)]">{seoInsights.gscInsights.totals.impressions}</strong> impr,{" "}
                        <strong className="text-[var(--eq-fg)]">{seoInsights.gscInsights.totals.clicks}</strong> clicks
                        {seoInsights.gscInsights.totals.position !== null
                          ? ` · #${seoInsights.gscInsights.totals.position}`
                          : ""}
                        {seoInsights.gscInsights.sitemaps[0]
                          ? ` · Sitemap: ${seoInsights.gscInsights.sitemaps[0].indexed}/${seoInsights.gscInsights.sitemaps[0].submitted} indexed`
                          : ""}
                      </>
                    ) : draft.gscConfig?.connected ? (
                      <>
                        Property <code className="font-mono">{draft.gscConfig.siteUrl}</code> ·{" "}
                        {allStats.rankedQueries} tracked queries.
                      </>
                    ) : (
                      "Sync GSC API or upload Search Console CSV to track impressions, clicks & Google positions."
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("rankings")}
                  className="mt-3 w-fit cursor-pointer text-xs font-semibold text-[var(--eq-accent)] hover:underline"
                >
                  Open Search Console →
                </button>
              </div>

              {/* Google Sheets & Service Account */}
              <div className="adm-surface-muted flex flex-col justify-between rounded-xl border p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">Sheets &amp; Service Account</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                        seoInsights?.integrationHealth?.databaseProvider === "google-sheets"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      )}
                    >
                      {seoInsights?.integrationHealth?.databaseProvider === "google-sheets"
                        ? "Live"
                        : "Offline"}
                    </span>
                  </div>
                  <p className="adm-text-subtle mt-1.5 truncate text-xs" title={seoInsights?.integrationHealth?.serviceAccountEmail || ""}>
                    {seoInsights?.integrationHealth?.serviceAccountEmail || "Connecting service account..."}
                  </p>
                  {seoInsights?.integrationHealth?.googleError && (
                    <p className="mt-1 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                      {seoInsights.integrationHealth.googleError}
                    </p>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold">
                  {seoInsights?.integrationHealth?.serviceAccountEmail && (
                    <button
                      type="button"
                      onClick={() => {
                        const email = seoInsights.integrationHealth?.serviceAccountEmail;
                        if (!email) return;
                        void navigator.clipboard.writeText(email);
                        setStatusBanner({ tone: "success", text: `Copied Service Account: ${email}` });
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 text-[var(--eq-accent)] hover:underline"
                    >
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copy SA</span>
                    </button>
                  )}
                  {seoInsights?.integrationHealth?.spreadsheetId && (
                    <a
                      href={`https://docs.google.com/spreadsheets/d/${seoInsights.integrationHealth.spreadsheetId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 adm-text-subtle hover:underline"
                    >
                      <span>Sheet</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              {/* Public SEO Endpoints */}
              <div className="adm-surface-muted flex flex-col justify-between rounded-xl border p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">Public SEO Endpoints</span>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                      Live
                    </span>
                  </div>
                  <p className="adm-text-subtle mt-1.5 text-xs leading-relaxed">
                    Auto-updated for Googlebot, ChatGPT, Claude &amp; Perplexity on publish.
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2.5 text-xs font-semibold text-[var(--eq-accent)]">
                  <a href={`${PUBLIC_SITE_ORIGIN}/sitemap.xml`} target="_blank" rel="noreferrer" className="hover:underline">
                    sitemap.xml
                  </a>
                  <a href={`${PUBLIC_SITE_ORIGIN}/robots.txt`} target="_blank" rel="noreferrer" className="hover:underline">
                    robots.txt
                  </a>
                  <a href={`${PUBLIC_SITE_ORIGIN}/llms.txt`} target="_blank" rel="noreferrer" className="hover:underline">
                    llms.txt
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Section B: Complete A-Z Keyword & Tag Performance Board */}
          <section className="adm-card space-y-4 rounded-2xl border p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold">Tag &amp; Keyword Performance Monitor (Working vs Weak)</h3>
                <p className="adm-text-subtle mt-0.5 text-xs">
                  Har page ke sabhi keywords aur Search Console queries ka live status — dekhein kaun sa tag traffic la raha hai aur kise trending keyword se replace karna chahiye.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setMonitorVerdictFilter("working")}
                  className="cursor-pointer rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  {allStats.workingCount} Working
                </button>
                <button
                  type="button"
                  onClick={() => setMonitorVerdictFilter("weak")}
                  className="cursor-pointer rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                >
                  {allStats.weakCount} Weak
                </button>
                <button
                  type="button"
                  onClick={() => setMonitorVerdictFilter("tracking")}
                  className="cursor-pointer rounded-full border border-sky-500/30 bg-sky-500/12 px-2.5 py-1 font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
                >
                  {allStats.trackingCount} Tracking
                </button>
                {canWrite && (
                  <>
                    {allStats.weakCount > 0 && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleBulkReplaceWeakWithTrends()}
                        className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/25 disabled:opacity-50 dark:text-amber-300"
                        title="Replace all Weak tags on main pages with unused live trending keywords"
                      >
                        <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                        <span>Replace Weak with Trends ({allStats.weakCount})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleAutoEvaluateAllTags}
                      className="adm-btn-primary inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold disabled:opacity-50"
                      title="Evaluate all tags using live traffic, Title/Meta presence, GSC & Trends and save statuses to Google Sheets"
                    >
                      <Sparkles className="h-3 w-3 text-[var(--eq-gold)]" aria-hidden="true" />
                      <span>Evaluate &amp; Save All</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["all", `All (${tagMonitorRows.length})`],
                    ["working", `Working (${allStats.workingCount})`],
                    ["weak", `Not Working (${allStats.weakCount})`],
                    ["tracking", `Tracking (${allStats.trackingCount})`],
                    ["paused", `Paused (${allStats.pausedCount})`],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setMonitorVerdictFilter(val)}
                    className={cn(
                      "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold",
                      monitorVerdictFilter === val
                        ? "adm-pill-active"
                        : "adm-surface-muted adm-text-muted border"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter tags by page"
                  value={monitorPageFilter}
                  onChange={(e) => setMonitorPageFilter(e.target.value)}
                  className="adm-surface-muted h-9 rounded-xl border px-3 text-xs font-semibold"
                >
                  <option value="all">All Pages</option>
                  {draft.pages.map((p) => (
                    <option key={p.path} value={p.path}>
                      {p.label}
                    </option>
                  ))}
                </select>

                <div className="relative">
                  <Search className="adm-text-muted pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5" aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Filter tag or page..."
                    value={monitorSearch}
                    onChange={(e) => setMonitorSearch(e.target.value)}
                    className="adm-surface-muted h-9 w-48 rounded-xl border pr-3 pl-8 text-xs"
                  />
                </div>
              </div>
            </div>

            {canWrite && (
              <p className="adm-surface-muted adm-text-subtle rounded-xl border px-3.5 py-2 text-[11.5px]">
                <strong>Weak tag replace karne ka tarika:</strong> Kisi bhi weak row me <strong>Swap Trend</strong> (1-click auto trending swap) ya <strong>Replace</strong> (apna keyword type karein ya trend chip choose karein) dabaiye — change turant live save ho jayega.
              </p>
            )}

            <div className="max-h-96 overflow-auto rounded-xl border border-[var(--eq-border)]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="adm-surface-muted sticky top-0 z-10 border-b border-[var(--eq-border)] text-[11px] font-semibold">
                  <tr>
                    <th className="px-3.5 py-2.5">Keyword / Tag</th>
                    <th className="px-3.5 py-2.5">Page &amp; Traffic</th>
                    <th className="px-3.5 py-2.5 text-right">Impr</th>
                    <th className="px-3.5 py-2.5 text-right">Clicks</th>
                    <th className="px-3.5 py-2.5 text-right">Pos</th>
                    <th className="px-3.5 py-2.5">Verdict &amp; Insight</th>
                    {canWrite && <th className="px-3.5 py-2.5 text-right">Quick Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--eq-border)]">
                  {filteredMonitorRows.length === 0 ? (
                    <tr>
                      <td colSpan={canWrite ? 7 : 6} className="adm-text-muted px-4 py-8 text-center">
                        No tags match this filter. Try switching to All or add trending keywords below.
                      </td>
                    </tr>
                  ) : (
                    filteredMonitorRows.map((row, rowIdx) => {
                      const badge = verdictBadgeMeta(row.verdict);
                      const targetPageObj = draft.pages.find(
                        (p) => normalizePathKey(p.path) === normalizePathKey(row.pagePath)
                      );
                      const pageKwSet = new Set(
                        (targetPageObj?.keywords ?? []).map((k) => k.keyword.trim().toLowerCase())
                      );
                      const untargetedGlobal = (trendsResult?.suggestions ?? []).filter(
                        (s) => !s.alreadyTargeted
                      );
                      const pageTrendPool =
                        untargetedGlobal.length > 0
                          ? untargetedGlobal
                          : (trendsResult?.suggestions ?? []).filter(
                              (s) => !pageKwSet.has(s.keyword.trim().toLowerCase())
                            );
                      const nextTrendIdea =
                        pageTrendPool.length > 0
                          ? pageTrendPool.at(rowIdx % pageTrendPool.length) ?? pageTrendPool[0]
                          : undefined;
                      const isInlineReplacing = inlineReplaceRowId === row.id;
                      return (
                        <React.Fragment key={row.id}>
                          <tr className="hover:bg-slate-500/5">
                          <td className="px-3.5 py-3 align-top">
                            <p className="font-semibold text-[var(--eq-fg)]">{row.keyword}</p>
                            <p className="adm-text-muted mt-0.5 text-[10.5px] uppercase">
                              {row.source} {row.configuredOnPage ? "" : "· GSC Discovery"}
                            </p>
                          </td>
                          <td className="px-3.5 py-3 align-top">
                            <button
                              type="button"
                              onClick={() => {
                                const matchingPage = draft.pages.find(
                                  (p) => normalizePathKey(p.path) === normalizePathKey(row.pagePath)
                                );
                                if (matchingPage) {
                                  setSelectedPath(matchingPage.path);
                                  setActiveTab("seo");
                                }
                              }}
                              className="cursor-pointer text-left font-medium hover:text-[var(--eq-accent)] hover:underline"
                            >
                              {row.pageLabel}
                            </button>
                            <p className="adm-text-muted font-mono text-[10.5px]">
                              {row.pageViews.toLocaleString()} views
                            </p>
                          </td>
                          <td className="font-mono-num px-3.5 py-3 text-right align-top">
                            {row.impressions.toLocaleString()}
                          </td>
                          <td className="font-mono-num px-3.5 py-3 text-right align-top font-bold">
                            {row.clicks.toLocaleString()}
                          </td>
                          <td className="font-mono-num px-3.5 py-3 text-right align-top">
                            {row.position !== null ? `#${row.position}` : "—"}
                          </td>
                          <td className="px-3.5 py-3 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  "inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-bold",
                                  badge.cls
                                )}
                              >
                                {badge.label}
                              </span>
                              {row.configuredOnPage && row.inTitle && (
                                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  In Title ✓
                                </span>
                              )}
                              {row.configuredOnPage && row.inDesc && (
                                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  In Desc ✓
                                </span>
                              )}
                              {row.configuredOnPage && row.matchesTrend && (
                                <span className="rounded-full bg-violet-500/12 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                                  Trending ✓
                                </span>
                              )}
                              {row.visitorHits > 0 && (
                                <span className="rounded-full bg-sky-500/12 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                                  {row.visitorHits} Visits
                                </span>
                              )}
                              {row.configuredOnPage && !row.inTitle && !row.inDesc && row.verdict !== "paused" && (
                                <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                  Meta Only
                                </span>
                              )}
                            </div>
                            <p className="adm-text-subtle mt-1 max-w-xs leading-snug text-[11px]">
                              {row.reason}
                            </p>
                          </td>
                          {canWrite && (
                            <td className="px-3.5 py-3 text-right align-top">
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {!row.configuredOnPage ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAddKeyword(row.pagePath, row.keyword, "gsc")
                                    }
                                    className="adm-surface-muted inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
                                  >
                                    <Plus className="h-3 w-3" aria-hidden="true" />
                                    <span>Track on Page</span>
                                  </button>
                                ) : (
                                  <>
                                    {row.verdict !== "working" ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSetKeywordStatus(
                                            row.pagePath,
                                            row.keyword,
                                            "performing"
                                          )
                                        }
                                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                                        title="Mark this keyword as Working and save live"
                                      >
                                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                        <span>Mark Working</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSetKeywordStatus(
                                            row.pagePath,
                                            row.keyword,
                                            "underperforming"
                                          )
                                        }
                                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                                        title="Flag as Weak / Needs replacement"
                                      >
                                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                        <span>Flag Weak</span>
                                      </button>
                                    )}

                                    {row.verdict === "weak" && nextTrendIdea ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleReplaceKeyword(
                                            row.pagePath,
                                            row.keyword,
                                            nextTrendIdea.keyword
                                          )
                                        }
                                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/12 px-2 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                                        title={`1-click swap with "${nextTrendIdea.keyword}"`}
                                      >
                                        <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                                        <span>Swap Trend</span>
                                      </button>
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isInlineReplacing) {
                                          setInlineReplaceRowId(null);
                                          setInlineReplaceText("");
                                        } else {
                                          setInlineReplaceRowId(row.id);
                                          setInlineReplaceText(nextTrendIdea?.keyword || "");
                                        }
                                      }}
                                      className={cn(
                                        "inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold",
                                        isInlineReplacing
                                          ? "border-[var(--eq-accent)] bg-[var(--eq-accent)] text-white"
                                          : "adm-surface-muted hover:border-[var(--eq-accent)]"
                                      )}
                                      title="Type your own replacement tag or pick a trending keyword"
                                    >
                                      <span>{isInlineReplacing ? "Close" : "Replace"}</span>
                                    </button>
                                  </>
                                )}
                                {row.configuredOnPage && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextSt: SeoKeywordStatus =
                                          row.status === "paused" ? "active" : "paused";
                                        updatePage(
                                          row.pagePath,
                                          (p) => ({
                                            ...p,
                                            keywords: p.keywords.map((item) =>
                                              item.keyword.trim().toLowerCase() ===
                                              row.keyword.trim().toLowerCase()
                                                ? { ...item, status: nextSt }
                                                : item
                                            ),
                                          }),
                                          `${nextSt === "paused" ? "Paused" : "Activated"} "${row.keyword}" on ${row.pageLabel}.`
                                        );
                                      }}
                                      className="adm-surface-muted inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
                                    >
                                      <span>{row.status === "paused" ? "Activate" : "Pause"}</span>
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Remove ${row.keyword} from ${row.pageLabel}`}
                                      onClick={() =>
                                        updatePage(
                                          row.pagePath,
                                          (p) => ({
                                            ...p,
                                            keywords: p.keywords.filter(
                                              (item) =>
                                                item.keyword.trim().toLowerCase() !==
                                                row.keyword.trim().toLowerCase()
                                            ),
                                          }),
                                          `Removed "${row.keyword}" from ${row.pageLabel}.`
                                        )
                                      }
                                      className="adm-surface-muted inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border text-rose-600 hover:bg-rose-500/10"
                                    >
                                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          )}
                          </tr>
                          {canWrite && isInlineReplacing && (
                            <tr className="bg-[var(--eq-surface-muted)]/70">
                              <td colSpan={7} className="px-4 py-3">
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    if (!inlineReplaceText.trim()) return;
                                    handleReplaceKeyword(
                                      row.pagePath,
                                      row.keyword,
                                      inlineReplaceText
                                    );
                                    setInlineReplaceRowId(null);
                                    setInlineReplaceText("");
                                  }}
                                  className="space-y-2"
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[11px] font-semibold">
                                      Replace <strong>&ldquo;{row.keyword}&rdquo;</strong> on{" "}
                                      {row.pageLabel}:
                                    </span>
                                    <input
                                      type="text"
                                      placeholder="Enter stronger keyword..."
                                      value={inlineReplaceText}
                                      onChange={(e) => setInlineReplaceText(e.target.value)}
                                      className="adm-surface h-8 min-w-[220px] flex-1 rounded-lg border px-3 text-xs"
                                      autoFocus
                                    />
                                    <button
                                      type="submit"
                                      disabled={!inlineReplaceText.trim()}
                                      className="adm-btn-primary inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-3 text-[11px] font-semibold disabled:opacity-50"
                                    >
                                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                      <span>Save Replace</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setInlineReplaceRowId(null);
                                        setInlineReplaceText("");
                                      }}
                                      className="adm-surface inline-flex h-8 cursor-pointer items-center rounded-lg border px-2.5 text-[11px] font-semibold"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                  {pageTrendPool.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="adm-text-subtle text-[10.5px] font-semibold">
                                        Quick trending picks:
                                      </span>
                                      {pageTrendPool.slice(0, 6).map((t) => (
                                        <button
                                          key={t.keyword}
                                          type="button"
                                          onClick={() => {
                                            handleReplaceKeyword(
                                              row.pagePath,
                                              row.keyword,
                                              t.keyword
                                            );
                                            setInlineReplaceRowId(null);
                                            setInlineReplaceText("");
                                          }}
                                          className="adm-surface inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium hover:border-[var(--eq-accent)] hover:text-[var(--eq-accent)]"
                                        >
                                          <Flame className="h-2.5 w-2.5 text-amber-500" aria-hidden="true" />
                                          <span>{t.keyword}</span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </form>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section C: What's Trending Now + Live GA4 & Sheets Traffic */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Trending Right Now */}
            <section className="adm-card space-y-4 rounded-2xl border p-5 sm:p-6 xl:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-amber-500" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-bold">What&apos;s Trending Now (Live Search Demand)</h3>
                    <p className="adm-text-subtle text-xs">
                      Real Google autocomplete searches in your market ({trendCountry.toUpperCase()}).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("rankings")}
                  className="cursor-pointer text-xs font-semibold text-[var(--eq-accent)] hover:underline"
                >
                  Full Explorer →
                </button>
              </div>

              {loadingTrends && !trendsResult ? (
                <div className="adm-surface-muted adm-text-subtle rounded-xl border p-6 text-center text-xs">
                  Scanning live Google search trends for EQ14...
                </div>
              ) : !trendsResult || trendsResult.suggestions.length === 0 ? (
                <div className="adm-surface-muted adm-text-subtle rounded-xl border border-dashed p-6 text-center text-xs">
                  <p>No trending suggestions loaded yet.</p>
                  <button
                    type="button"
                    onClick={() => void handleFetchTrends(DEFAULT_TREND_SEEDS)}
                    className="adm-btn-primary mt-3 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Scan Trending Keywords</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {canWrite && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                      <span className="adm-text-subtle text-[11px]">
                        Quick-add directly to:
                      </span>
                      <select
                        aria-label="Target page for quick-add trends"
                        value={trendTargetPath}
                        onChange={(e) => setTrendTargetPath(e.target.value)}
                        className="adm-surface-muted h-8 rounded-lg border px-2.5 text-xs font-semibold"
                      >
                        {draft.pages.map((p) => (
                          <option key={p.path} value={p.path}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {enrichedTrendSuggestions.slice(0, 12).map((item) => {
                      const busy = savingTrendKey === item.keyword;
                      return (
                        <div
                          key={item.keyword}
                          className="adm-surface-muted flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-xs font-bold">{item.keyword}</span>
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[10px] font-bold",
                                  item.onTargetPage
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : item.isTargetedAnywhere
                                      ? "bg-teal-500/12 text-teal-700 dark:text-teal-300"
                                      : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                )}
                              >
                                {item.onTargetPage
                                  ? `✓ On ${selectedTrendPage?.label || "Page"}`
                                  : item.isTargetedAnywhere
                                    ? `On ${item.matchedPages[0]?.pageLabel}`
                                    : "New Trend"}
                              </span>
                            </div>
                            <p className="adm-text-muted mt-0.5 text-[11px]">
                              Topic: {item.seed} · Rank #{item.rankOrder}
                            </p>
                          </div>

                          {canWrite && (
                            <button
                              type="button"
                              disabled={busy || item.onTargetPage}
                              onClick={() =>
                                handleAddKeyword(trendTargetPath, item.keyword, "trend", true)
                              }
                              className={cn(
                                "inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold",
                                item.onTargetPage
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                  : "adm-card cursor-pointer hover:border-[var(--eq-accent)]"
                              )}
                            >
                              {item.onTargetPage ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  <span>Added</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3 w-3" aria-hidden="true" />
                                  <span>{busy ? "Saving..." : "Add"}</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* GA4 + Website Page Traffic & Channels */}
            <section className="adm-card space-y-4 rounded-2xl border p-5 sm:p-6 xl:col-span-6">
              {(() => {
                const hasGa4Pages = (seoInsights?.ga4Insights?.topPages?.length ?? 0) > 0;
                const useGa4 =
                  pageTrafficSource === "ga4"
                    ? hasGa4Pages
                    : pageTrafficSource === "sheets"
                      ? false
                      : hasGa4Pages;

                const channelItems = useGa4 && seoInsights?.ga4Insights?.channels?.length
                  ? seoInsights.ga4Insights.channels.map((c) => ({
                      label: c.channel,
                      count: c.sessions,
                      unit: "sessions",
                    }))
                  : (seoInsights?.referrerBreakdown ?? []).map((c) => ({
                      label: c.channel,
                      count: c.sessions,
                      unit: "visits",
                    }));
                const totalChannelCount = channelItems.reduce((s, c) => s + c.count, 0);
                const channelColors = ["#0369A1", "#087F82", "#7C3AED", "#D97706", "#059669", "#64748B"];

                const rawPages =
                  useGa4 && seoInsights?.ga4Insights?.topPages?.length
                    ? seoInsights.ga4Insights.topPages.map((p) => ({
                        path: p.pagePath,
                        views: p.pageViews,
                        avgSec: p.avgDurationSec,
                        sub: `${p.activeUsers} users · ${formatDurationLabel(p.avgDurationSec)} avg`,
                      }))
                    : (seoInsights?.pagePerformance ?? []).map((p) => ({
                        path: p.pagePath,
                        views: p.views,
                        avgSec: p.avgTimeSeconds,
                        sub: `${formatDurationLabel(p.avgTimeSeconds)} avg · ${p.leads} leads`,
                      }));

                const dedupedMap = new Map<
                  string,
                  { path: string; views: number; avgSec: number; sub: string }
                >();
                for (const r of rawPages) {
                  if (!r.path || r.path.startsWith("/api/") || r.path.startsWith("/_next/")) continue;
                  const norm = normalizePathKey(r.path);
                  const existing = dedupedMap.get(norm);
                  if (!existing) {
                    dedupedMap.set(norm, { ...r, path: norm });
                  } else {
                    const combinedViews = existing.views + r.views;
                    dedupedMap.set(norm, {
                      path: norm,
                      views: combinedViews,
                      avgSec: Math.round((existing.avgSec + r.avgSec) / 2),
                      sub: `${formatDurationLabel(Math.round((existing.avgSec + r.avgSec) / 2))} avg`,
                    });
                  }
                }
                const sourceRows = [...dedupedMap.values()]
                  .sort((a, b) => b.views - a.views)
                  .slice(0, 7);
                const maxViews = Math.max(...sourceRows.map((r) => r.views), 1);

                return (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold">Page Traffic &amp; Visitor Channels</h3>
                        <p className="adm-text-subtle text-xs">
                          {useGa4 && seoInsights?.ga4Insights
                            ? `GA4 Live (${seoInsights.ga4Insights.days}d: ${seoInsights.ga4Insights.totals.pageViews.toLocaleString()} views) · Sheets: ${seoInsights.totalTrackedSessions} sessions`
                            : `From ${seoInsights?.totalTrackedSessions ?? 0} tracked visitor sessions in Google Sheets`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="adm-surface-muted inline-flex rounded-lg border p-0.5 text-[10.5px] font-semibold">
                          <button
                            type="button"
                            disabled={!hasGa4Pages}
                            onClick={() => setPageTrafficSource("ga4")}
                            className={cn(
                              "cursor-pointer rounded-md px-2 py-0.5 disabled:opacity-45",
                              useGa4
                                ? "bg-[var(--eq-accent)] text-white"
                                : "adm-text-subtle hover:text-[var(--eq-fg)]"
                            )}
                          >
                            GA4
                          </button>
                          <button
                            type="button"
                            onClick={() => setPageTrafficSource("sheets")}
                            className={cn(
                              "cursor-pointer rounded-md px-2 py-0.5",
                              !useGa4
                                ? "bg-[var(--eq-accent)] text-white"
                                : "adm-text-subtle hover:text-[var(--eq-fg)]"
                            )}
                          >
                            Sheets
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab("rankings")}
                          className="cursor-pointer text-xs font-semibold text-[var(--eq-accent)] hover:underline"
                        >
                          Full Report →
                        </button>
                      </div>
                    </div>

                    {/* Visual Stacked Channel Share Bar + Badges */}
                    {channelItems.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--eq-surface-muted)]">
                          {channelItems.map((ch, idx) => {
                            const pct =
                              totalChannelCount > 0
                                ? Math.max(3, (ch.count / totalChannelCount) * 100)
                                : 0;
                            const color = channelColors.at(idx % channelColors.length) ?? "#0369A1";
                            return (
                              <div
                                key={`${ch.label}-${idx}`}
                                title={`${ch.label}: ${ch.count} ${ch.unit} (${Math.round(pct)}%)`}
                                style={{ width: `${pct}%`, backgroundColor: color }}
                                className="h-full border-r border-white/25 last:border-r-0"
                              />
                            );
                          })}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {channelItems.map((ch, idx) => {
                            const pct =
                              totalChannelCount > 0
                                ? Math.round((ch.count / totalChannelCount) * 100)
                                : 0;
                            const color = channelColors.at(idx % channelColors.length) ?? "#0369A1";
                            return (
                              <div
                                key={`${ch.label}-pill-${idx}`}
                                className="adm-surface-muted inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs"
                              >
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: color }}
                                />
                                <span className="font-semibold">{ch.label}:</span>
                                <span className="font-mono-num font-bold">{ch.count}</span>
                                <span className="adm-text-subtle font-mono-num text-[10.5px]">
                                  ({pct}%)
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Top Performing Pages Visual Bars */}
                    <div className="space-y-2.5">
                      {sourceRows.length === 0 ? (
                        <div className="adm-surface-muted adm-text-subtle rounded-xl border border-dashed p-6 text-center text-xs">
                          No page traffic recorded yet. Sync GA4 or wait for visitor telemetry.
                        </div>
                      ) : (
                        sourceRows.map((row, idx) => {
                          const matchingConfigPage = draft.pages.find(
                            (p) => normalizePathKey(p.path) === row.path
                          );
                          return (
                            <div key={`${row.path}-${idx}`} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                {matchingConfigPage ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedPath(matchingConfigPage.path);
                                      setActiveTab("seo");
                                    }}
                                    className="cursor-pointer truncate font-mono font-semibold hover:text-[var(--eq-accent)] hover:underline"
                                  >
                                    {row.path}
                                  </button>
                                ) : (
                                  <span className="truncate font-mono font-semibold">{row.path}</span>
                                )}
                                <span className="font-mono-num adm-text-subtle shrink-0">
                                  <strong className="text-[var(--eq-fg)]">
                                    {row.views.toLocaleString()}
                                  </strong>{" "}
                                  views · {row.sub}
                                </span>
                              </div>
                              <div className="adm-surface-muted h-2 w-full overflow-hidden rounded-full">
                                <div
                                  className="h-full rounded-full bg-[#0369A1] transition-all"
                                  style={{ width: `${Math.max((row.views / maxViews) * 100, 6)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                );
              })()}
            </section>
          </div>

          {/* Section D: A-Z Page-by-Page Audit Matrix */}
          <section className="adm-card space-y-4 rounded-2xl border p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold">Page-by-Page A–Z SEO Readiness Audit</h3>
                <p className="adm-text-subtle mt-0.5 text-xs">
                  Dekhein kis page par visibility kam hai aur behtar Google/AI output ke liye usme kya naya add karna chahiye (1-click keyword suggestions ke saath).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("seo")}
                className="cursor-pointer text-xs font-semibold text-[var(--eq-accent)] hover:underline"
              >
                Open Page Editor →
              </button>
            </div>

            {(() => {
              const lowVisPages = pageAudits.filter(
                (r) =>
                  r.growthPlan.visibilityTier === "Low" &&
                  r.page.path !== "/privacy/" &&
                  r.page.path !== "/cookies/"
              );
              if (lowVisPages.length === 0) return null;
              return (
                <div className="adm-surface-muted flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs">
                  <div>
                    <span className="font-bold text-amber-800 dark:text-amber-300">
                      Low-Visibility Segments ({lowVisPages.length}):
                    </span>{" "}
                    <span className="adm-text-subtle">
                      {lowVisPages
                        .map((p) => `${p.page.label} (${p.primaryViews} views)`)
                        .join(" · ")}{" "}
                      — in pages par niche diye gaye naye tags aur updates add karein.
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[var(--eq-border)] text-[11px] font-semibold">
                  <tr className="adm-text-muted">
                    <th className="px-3 py-2.5">Page</th>
                    <th className="px-3 py-2.5">SEO Score</th>
                    <th className="px-3 py-2.5">Visibility &amp; Traffic</th>
                    <th className="px-3 py-2.5">On-Page Checks</th>
                    <th className="px-3 py-2.5">Tags</th>
                    <th className="px-3 py-2.5">What New to Add (Better Output)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--eq-border)]">
                  {pageAudits.map((row) => (
                    <tr
                      key={row.page.path}
                      onClick={() => {
                        setSelectedPath(row.page.path);
                        setActiveTab("seo");
                      }}
                      className="cursor-pointer hover:bg-slate-500/5"
                    >
                      <td className="px-3 py-3 align-top">
                        <p className="text-sm font-semibold">{row.page.label}</p>
                        <p className="adm-text-subtle font-mono text-[11px]">{row.page.path}</p>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <span
                          className={cn(
                            "font-mono-num rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                            row.score >= 85
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : row.score >= 60
                                ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          )}
                        >
                          {row.score}%
                        </span>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <span
                          className={cn(
                            "inline-block rounded-full px-2 py-0.5 text-[10.5px] font-bold",
                            row.growthPlan.visibilityTier === "High"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : row.growthPlan.visibilityTier === "Moderate"
                                ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          )}
                        >
                          {row.growthPlan.visibilityTier} Visibility
                        </span>
                        <p className="font-mono-num adm-text-muted mt-1 text-[11px]">
                          {row.primaryViews.toLocaleString()} views · {formatDurationLabel(row.primaryAvgSec)}
                        </p>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="flex flex-wrap gap-1">
                          {[
                            ["Title", row.titleOk],
                            ["Desc", row.descOk],
                            ["OG", row.ogOk],
                            ["Index", row.indexOk],
                          ].map(([lbl, ok]) => (
                            <span
                              key={String(lbl)}
                              className={cn(
                                "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                                ok
                                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                  : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                              )}
                            >
                              {ok ? "✓" : "!"} {lbl}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="font-mono-num px-3 py-3 align-top">
                        <span className="text-emerald-700 dark:text-emerald-300">
                          {row.workingTags + row.activeTags} active
                        </span>
                        {row.weakTags > 0 && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300">
                            {row.weakTags} weak
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="space-y-1.5">
                          {row.growthPlan.recommendations.map((rec, i) => (
                            <p key={i} className="adm-text-subtle leading-snug text-[11.5px]">
                              • {rec}
                            </p>
                          ))}
                          {canWrite && row.growthPlan.suggestedKeywords.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {row.growthPlan.suggestedKeywords.map((kw) => (
                                <button
                                  key={kw}
                                  type="button"
                                  disabled={savingTrendKey === kw}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAddKeyword(row.page.path, kw, "trend", true);
                                  }}
                                  className="adm-surface-muted inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold hover:border-[var(--eq-accent)] disabled:opacity-50"
                                >
                                  <Plus className="h-2.5 w-2.5 text-[var(--eq-accent)]" aria-hidden="true" />
                                  <span>{savingTrendKey === kw ? "Adding..." : `Add "${kw}"`}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 1: PAGES & KEYWORDS */}
      {activeTab === "seo" && selectedPage && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Page Selector */}
          <div className="adm-card space-y-2 rounded-2xl border p-4 lg:col-span-4 lg:self-start">
            <p className="adm-text-subtle px-1 text-xs font-bold">Select Page to Edit</p>
            <div className="space-y-1.5">
              {pageAudits.map(({ page, score, weakTags }) => {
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
                      <p className="adm-text-muted truncate font-mono text-[11px]">{page.path}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {weakTags > 0 && (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          {weakTags} weak
                        </span>
                      )}
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 font-mono text-[10px] font-bold",
                          score >= 85
                            ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                            : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                        )}
                      >
                        {score}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Page Editor */}
          <div className="space-y-5 lg:col-span-8">
            {/* Google Search Preview & Live Audit Strip */}
            <section className="adm-card space-y-3 rounded-2xl border p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold">Google Search Preview &amp; Audit</p>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedPageAudit && (
                    <span className="adm-surface-muted rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold">
                      Page Score: {selectedPageAudit.score}%
                    </span>
                  )}
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                      selectedPage.indexable
                        ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                    )}
                  >
                    {selectedPage.indexable ? "Visible on Google" : "Hidden (noindex)"} · {selectedPage.follow ? "Follow links" : "No follow"}
                  </span>
                </div>
              </div>
              <div className="adm-surface-muted rounded-xl border p-4">
                <p className="truncate text-xs text-emerald-700 dark:text-emerald-400">
                  {PUBLIC_SITE_ORIGIN}{selectedPage.path}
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
              {selectedPageAudit && (
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {[
                    ["Title 25–65 chars", selectedPageAudit.titleOk],
                    ["Description 100–170 chars", selectedPageAudit.descOk],
                    ["Social OG Image", selectedPageAudit.ogOk],
                    ["3+ Active Tags", selectedPageAudit.keywordsOk],
                    ["Google Indexable", selectedPageAudit.indexOk],
                  ].map(([label, ok]) => (
                    <span
                      key={String(label)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold",
                        ok
                          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "border-amber-500/30 bg-amber-500/12 text-amber-800 dark:text-amber-300"
                      )}
                    >
                      {ok ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{label}</span>
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Title, Description & Social Share */}
            {canWrite && (
              <section className="adm-card space-y-4 rounded-2xl border p-5">
                <h3 className="text-sm font-bold">
                  Title, Description &amp; Social Image ({selectedPage.label})
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="seo-title" className="adm-text-subtle text-xs font-semibold">
                        Page Title (Google headline)
                      </label>
                      <span
                        className={cn(
                          "font-mono text-[11px] font-semibold",
                          titleLen > 65 ? "text-amber-600" : "text-emerald-600 dark:text-emerald-400"
                        )}
                      >
                        {titleLen} / 60 chars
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
                    <label htmlFor="seo-og-img" className="adm-text-subtle text-xs font-semibold">
                      Social Share Image (WhatsApp / LinkedIn)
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
                      <button
                        type="button"
                        disabled={!canWrite || ogUploading}
                        onClick={() => setOgDrivePickerOpen(true)}
                        className="adm-surface-muted flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap hover:border-[var(--eq-accent)] disabled:opacity-50"
                      >
                        {ogUploading ? "Uploading…" : "Upload"}
                      </button>
                      <input
                        ref={ogInputRef}
                        type="file"
                        hidden
                        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                        disabled={!canWrite || ogUploading}
                        onChange={(e) => void handleOgUpload(e)}
                      />
                    </div>
                    <DriveMediaPickerModal
                      open={ogDrivePickerOpen}
                      title="Choose Social Share Image from Google Drive"
                      multiple={false}
                      mediaKind="image"
                      onClose={() => setOgDrivePickerOpen(false)}
                      onSelectExisting={(items) => {
                        if (!items[0] || !selectedPage) return;
                        const nextUrl = items[0].proxyUrl;
                        updatePage(
                          selectedPage.path,
                          (page) => ({ ...page, ogImage: nextUrl }),
                          `Selected social preview image from Google Drive for ${selectedPage.path}.`
                        );
                      }}
                      onUploadFromComputer={() => ogInputRef.current?.click()}
                    />
                    {selectedPage.ogImage && (
                      <img
                        src={resolveMediaUrl(selectedPage.ogImage)}
                        alt="Social share preview"
                        className="adm-surface-muted mt-2 h-20 w-full rounded-xl border object-cover"
                      />
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="seo-desc" className="adm-text-subtle text-xs font-semibold">
                      Meta Description (shown under Google title)
                    </label>
                    <span
                      className={cn(
                        "font-mono text-[11px] font-semibold",
                        descLen >= 110 && descLen <= 170
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "adm-text-muted"
                      )}
                    >
                      {descLen} chars (ideal 120–165)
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
                    <label htmlFor="seo-og-title" className="adm-text-subtle text-xs font-semibold">
                      Social Share Title (Optional)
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
                    <label htmlFor="seo-og-desc" className="adm-text-subtle text-xs font-semibold">
                      Social Share Description (Optional)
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

                <div className="grid grid-cols-2 gap-3 border-t border-[var(--eq-border)] pt-3 sm:grid-cols-4">
                  <label className="adm-surface-muted flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={selectedPage.indexable}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        updatePage(
                          selectedPage.path,
                          (p) => ({ ...p, indexable: checked }),
                          `${selectedPage.label} indexing set to ${checked ? "Visible on Google" : "Hidden (noindex)"}.`
                        );
                      }}
                    />
                    <span>Show in Google</span>
                  </label>
                  <label className="adm-surface-muted flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={selectedPage.follow}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        updatePage(
                          selectedPage.path,
                          (p) => ({ ...p, follow: checked }),
                          `${selectedPage.label} link-follow set to ${checked ? "Follow" : "No-follow"}.`
                        );
                      }}
                    />
                    <span>Follow Page Links</span>
                  </label>
                  <select
                    aria-label="Sitemap priority"
                    value={selectedPage.priority}
                    onChange={(e) => {
                      const priority = Number(e.target.value);
                      updatePage(
                        selectedPage.path,
                        (p) => ({
                          ...p,
                          priority,
                        }),
                        `Updated sitemap priority for ${selectedPage.label}.`
                      );
                    }}
                    className="adm-surface-muted h-10 w-full rounded-xl border px-3 text-xs font-semibold"
                  >
                    {[1.0, 0.9, 0.8, 0.7, 0.5, 0.3].map((val) => (
                      <option key={val} value={val}>
                        Importance: {val.toFixed(1)}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Update frequency"
                    value={selectedPage.changeFrequency}
                    onChange={(e) => {
                      const freq = e.target.value as SeoPageConfig["changeFrequency"];
                      updatePage(
                        selectedPage.path,
                        (p) => ({
                          ...p,
                          changeFrequency: freq,
                        }),
                        `Updated crawl frequency (${freq}) for ${selectedPage.label}.`
                      );
                    }}
                    className="adm-surface-muted h-10 w-full rounded-xl border px-3 text-xs font-semibold"
                  >
                    {["daily", "weekly", "monthly", "yearly"].map((freq) => (
                      <option key={freq} value={freq}>
                        Updates: {freq}
                      </option>
                    ))}
                  </select>
                </div>
              </section>
            )}

            {/* Keywords Manager */}
            <section className="adm-card space-y-4 rounded-2xl border p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold">Page Keywords</h3>
                  <p className="adm-text-subtle text-xs">
                    Add keywords this page should target. Replace weak tags anytime with trending queries.
                  </p>
                </div>
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => {
                      setTrendTargetPath(selectedPage.path);
                      setActiveTab("rankings");
                      if (!trendsResult) void handleFetchTrends(DEFAULT_TREND_SEEDS);
                    }}
                    className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold hover:border-[var(--eq-accent)]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--eq-accent)]" aria-hidden="true" />
                    <span>Find Trending Keywords</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["all", "All"],
                      ["performing", "Working"],
                      ["underperforming", "Weak"],
                      ["paused", "Paused"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setKwFilter(val)}
                      className={cn(
                        "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold",
                        kwFilter === val
                          ? "adm-pill-active"
                          : "adm-surface-muted adm-text-muted border"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {canWrite && (
                  <div className="flex flex-1 items-center gap-2 sm:max-w-xs">
                    <input
                      type="text"
                      placeholder="Type new keyword..."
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
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {filteredKeywords.length === 0 ? (
                  <p className="adm-surface-muted adm-text-muted rounded-xl border p-4 text-center text-xs">
                    No keywords in this view for {selectedPage.label}.
                  </p>
                ) : (
                  filteredKeywords.map((kw) => {
                    const meta = statusBadgeMeta(kw.status);
                    const isSwapping = swapTargetKw === kw.keyword;
                    const kwLower = kw.keyword.trim().toLowerCase();
                    const inTitle = selectedPage.title.toLowerCase().includes(kwLower);
                    const inDesc = selectedPage.description.toLowerCase().includes(kwLower);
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
                              {inTitle && (
                                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  In Title ✓
                                </span>
                              )}
                              {inDesc && (
                                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  In Desc ✓
                                </span>
                              )}
                              {!inTitle && !inDesc && kw.status !== "paused" && (
                                <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                  Meta Only · Add to Title/Desc
                                </span>
                              )}
                            </div>
                            <div className="adm-text-muted mt-1 flex flex-wrap gap-4 font-mono text-[11px]">
                              <span>Impr: {kw.impressions}</span>
                              <span>Clicks: {kw.clicks}</span>
                              <span>Pos: {kw.position !== null ? `#${kw.position}` : "—"}</span>
                              <span>Source: {kw.source}</span>
                            </div>
                          </div>

                          {canWrite && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {!inDesc && kw.status !== "paused" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const base = selectedPage.description.trim().replace(/[.\s]+$/, "");
                                    const nextDesc = `${base} — ${kw.keyword}.`;
                                    if (nextDesc.length > 1950) {
                                      setStatusBanner({
                                        tone: "info",
                                        text: `${selectedPage.label} Meta Description is already near maximum length (1950 chars). Trim older text before adding more.`,
                                      });
                                      return;
                                    }
                                    updatePage(
                                      selectedPage.path,
                                      (p) => ({
                                        ...p,
                                        description: nextDesc,
                                      }),
                                      `Added "${kw.keyword}" into ${selectedPage.label} Meta Description & saved live.`
                                    );
                                  }}
                                  title="Appends this keyword to the Meta Description box above and saves"
                                  className="adm-card inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-medium hover:border-[var(--eq-accent)]"
                                >
                                  <Plus className="h-3 w-3 text-[var(--eq-accent)]" aria-hidden="true" />
                                  <span>Use in Desc</span>
                                </button>
                              )}
                              <select
                                aria-label={`Status for ${kw.keyword}`}
                                value={kw.status}
                                onChange={(e) => {
                                  const nextSt = e.target.value as SeoKeywordStatus;
                                  updatePage(
                                    selectedPage.path,
                                    (p) => ({
                                      ...p,
                                      keywords: p.keywords.map((item) =>
                                        item.keyword === kw.keyword ? { ...item, status: nextSt } : item
                                      ),
                                    }),
                                    `Updated "${kw.keyword}" status to ${nextSt}.`
                                  );
                                }}
                                className="adm-card h-8 rounded-lg border px-2 text-xs font-medium"
                              >
                                <option value="active">Active</option>
                                <option value="performing">Keep (Working)</option>
                                <option value="underperforming">Flag Weak</option>
                                <option value="paused">Paused</option>
                              </select>

                              <button
                                type="button"
                                onClick={() => {
                                  setSwapTargetKw(isSwapping ? null : kw.keyword);
                                  setSwapReplacement("");
                                }}
                                className="adm-card inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-medium hover:border-[var(--eq-accent)]"
                              >
                                <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                                <span>Replace</span>
                              </button>

                              <button
                                type="button"
                                aria-label={`Delete ${kw.keyword}`}
                                onClick={() =>
                                  updatePage(
                                    selectedPage.path,
                                    (p) => ({
                                      ...p,
                                      keywords: p.keywords.filter((item) => item.keyword !== kw.keyword),
                                    }),
                                    `Removed "${kw.keyword}" from ${selectedPage.label}.`
                                  )
                                }
                                className="adm-card inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border text-rose-600 hover:bg-rose-500/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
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
                              Apply Swap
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

      {/* TAB 2: GA4, SEARCH CONSOLE & TRENDS */}
      {activeTab === "rankings" && (
        <div className="space-y-5">
          {/* Google Analytics 4 (GA4) Live Data API */}
          <section className="adm-card space-y-4 rounded-2xl border p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold">Google Analytics 4 (GA4) Live Report</h3>
                  <code className="adm-surface-muted rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold">
                    {draft.ga4Config?.measurementId || "G-3V20G0TXMF"}
                  </code>
                </div>
                <p className="adm-text-subtle mt-0.5 text-xs">
                  Real visitors, page views, engagement rate, top pages, and acquisition channels synced directly from Google Analytics Data API.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {seoInsights?.ga4Insights?.fetchedAt && (
                  <span className="adm-text-subtle text-[11px]">
                    Synced {new Date(seoInsights.ga4Insights.fetchedAt).toLocaleString()}
                  </span>
                )}
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                    draft.ga4Config?.connected || seoInsights?.ga4Insights
                      ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                      : "border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300"
                  )}
                >
                  {draft.ga4Config?.connected || seoInsights?.ga4Insights ? "GA4 Synced" : "Not Synced"}
                </span>
              </div>
            </div>

            {canWrite && (
              <form onSubmit={handleGa4ApiSync} className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                <div className="lg:col-span-3">
                  <label htmlFor="ga4-property-id" className="adm-text-subtle text-xs font-semibold">
                    Numeric GA4 Property ID
                  </label>
                  <input
                    id="ga4-property-id"
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 571020055"
                    value={ga4PropertyId}
                    onChange={(e) => setGa4PropertyId(e.target.value)}
                    className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 font-mono text-xs"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label htmlFor="ga4-days" className="adm-text-subtle text-xs font-semibold">
                    Date Window
                  </label>
                  <select
                    id="ga4-days"
                    value={ga4Days}
                    onChange={(e) => setGa4Days(Number(e.target.value))}
                    className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-2.5 text-xs"
                  >
                    <option value={7}>Last 7 days</option>
                    <option value={28}>Last 28 days</option>
                    <option value={90}>Last 90 days</option>
                  </select>
                </div>
                <div className="lg:col-span-5">
                  <label htmlFor="ga4-token" className="adm-text-subtle text-xs font-semibold">
                    OAuth Token (optional if Service Account is GA4 Viewer)
                  </label>
                  <input
                    id="ga4-token"
                    type="password"
                    placeholder="Leave blank for Service Account or paste analytics.readonly Bearer token"
                    value={ga4Token}
                    onChange={(e) => setGa4Token(e.target.value)}
                    className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs"
                  />
                </div>
                <div className="flex items-end lg:col-span-2">
                  <button
                    type="submit"
                    disabled={syncingGa4}
                    className="adm-btn-primary inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
                  >
                    <RefreshCw className={cn("h-3.5 w-3.5", syncingGa4 && "animate-spin")} aria-hidden="true" />
                    <span>{syncingGa4 ? "Syncing GA4..." : "Sync GA4 API"}</span>
                  </button>
                </div>
              </form>
            )}

            {seoInsights?.ga4Insights ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="adm-surface-muted rounded-xl border p-3.5">
                    <p className="adm-text-subtle text-[11px] font-semibold">Active Users</p>
                    <p className="font-mono-num mt-1 text-xl font-bold">
                      {seoInsights.ga4Insights.totals.activeUsers.toLocaleString()}
                    </p>
                  </div>
                  <div className="adm-surface-muted rounded-xl border p-3.5">
                    <p className="adm-text-subtle text-[11px] font-semibold">Sessions</p>
                    <p className="font-mono-num mt-1 text-xl font-bold">
                      {seoInsights.ga4Insights.totals.sessions.toLocaleString()}
                    </p>
                  </div>
                  <div className="adm-surface-muted rounded-xl border p-3.5">
                    <p className="adm-text-subtle text-[11px] font-semibold">Page Views</p>
                    <p className="font-mono-num mt-1 text-xl font-bold">
                      {seoInsights.ga4Insights.totals.pageViews.toLocaleString()}
                    </p>
                  </div>
                  <div className="adm-surface-muted rounded-xl border p-3.5">
                    <p className="adm-text-subtle text-[11px] font-semibold">Engagement Rate</p>
                    <p className="font-mono-num mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-300">
                      {seoInsights.ga4Insights.totals.engagementRate}%
                    </p>
                  </div>
                  <div className="adm-surface-muted col-span-2 rounded-xl border p-3.5 sm:col-span-1">
                    <p className="adm-text-subtle text-[11px] font-semibold">Avg Duration</p>
                    <p className="font-mono-num mt-1 text-xl font-bold">
                      {formatDurationLabel(seoInsights.ga4Insights.totals.avgSessionDurationSec)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="overflow-hidden rounded-xl border border-[var(--eq-border)] lg:col-span-7">
                    <div className="adm-surface-muted border-b border-[var(--eq-border)] px-3.5 py-2 text-xs font-bold">
                      Top Pages in GA4 (Last {seoInsights.ga4Insights.days}d)
                    </div>
                    <div className="max-h-56 overflow-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="adm-surface-muted sticky top-0 border-b border-[var(--eq-border)] text-[11px] font-semibold">
                          <tr>
                            <th className="px-3 py-2">Page Path</th>
                            <th className="px-3 py-2 text-right">Views</th>
                            <th className="px-3 py-2 text-right">Users</th>
                            <th className="px-3 py-2 text-right">Avg Time</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--eq-border)]">
                          {seoInsights.ga4Insights.topPages.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="adm-text-muted px-3 py-4 text-center">
                                No page views reported in this GA4 window yet.
                              </td>
                            </tr>
                          ) : (
                            seoInsights.ga4Insights.topPages.map((row, idx) => (
                              <tr key={`${row.pagePath}-${idx}`}>
                                <td className="px-3 py-2 font-mono text-[11px]">{row.pagePath}</td>
                                <td className="px-3 py-2 text-right font-mono font-bold">
                                  {row.pageViews.toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {row.activeUsers.toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {formatDurationLabel(row.avgDurationSec)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="adm-surface-muted rounded-xl border p-3.5 lg:col-span-5">
                    <p className="adm-text-subtle text-xs font-bold">
                      Acquisition Channels (GA4)
                    </p>
                    <div className="mt-3 space-y-2">
                      {seoInsights.ga4Insights.channels.length === 0 ? (
                        <p className="adm-text-muted text-xs">No acquisition channels reported yet.</p>
                      ) : (
                        seoInsights.ga4Insights.channels.map((row) => (
                          <div key={row.channel} className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-medium">{row.channel}</span>
                            <span className="font-mono-num shrink-0">
                              <strong>{row.sessions.toLocaleString()}</strong> sessions · {row.activeUsers} users
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Visitors by Country (GA4 Live) */}
                {(seoInsights.ga4Insights.countries?.length ?? 0) > 0 && (
                  <div className="adm-surface-muted rounded-xl border p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="adm-text-subtle text-xs font-bold">
                        Visitors by Country (GA4 Live)
                      </p>
                      <span className="adm-text-subtle text-[11px]">
                        {seoInsights.ga4Insights.countries?.length} countries
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {(seoInsights.ga4Insights.countries ?? []).slice(0, 9).map((c) => {
                        const maxC = Math.max(
                          1,
                          ...(seoInsights.ga4Insights?.countries ?? []).map((x) => x.sessions)
                        );
                        const w = Math.max(6, Math.round((c.sessions / maxC) * 100));
                        return (
                          <div key={c.country} className="rounded-lg border border-[var(--eq-border)] bg-[var(--eq-surface)] p-2.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate font-semibold">{c.country}</span>
                              <span className="font-mono-num font-bold">{c.sessions.toLocaleString()}</span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--eq-surface-muted)]">
                              <div className="h-full rounded-full bg-[var(--eq-accent)]" style={{ width: `${w}%` }} />
                            </div>
                            <p className="adm-text-subtle mt-1 text-[10.5px]">
                              {c.activeUsers.toLocaleString()} users · {c.pageViews.toLocaleString()} views
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="adm-surface-muted adm-text-subtle rounded-xl border p-3.5 text-xs leading-relaxed">
                <strong>How to connect GA4 Data API:</strong> In Google Analytics → <em>Admin</em> → <em>Property details</em>, copy your numeric <strong>Property ID</strong> (for stream <code className="font-mono">{draft.ga4Config?.measurementId || "G-3V20G0TXMF"}</code>). Grant your Google Service Account email{" "}
                {seoInsights?.integrationHealth?.serviceAccountEmail ? (
                  <>
                    (<code className="font-mono font-semibold text-[var(--eq-fg)]">{seoInsights.integrationHealth.serviceAccountEmail}</code>){" "}
                  </>
                ) : null}
                <strong>Viewer</strong> permission under <em>Property access management</em>, then click <strong>Sync GA4 API</strong>.
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* GSC Sync & CSV Import */}
            <section className="adm-card space-y-4 rounded-2xl border p-5 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">Google Search Console</h3>
                  <p className="adm-text-subtle text-xs">
                    Sync search queries directly via API or upload CSV export.
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                    allStats.gscConnected
                      ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                      : "border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300"
                  )}
                >
                  {allStats.gscConnected ? "Synced" : "Not Synced"}
                </span>
              </div>

              {canWrite && (
                <form onSubmit={handleGscApiSync} className="space-y-3">
                  <div>
                    <label htmlFor="gsc-site-url" className="adm-text-subtle text-xs font-semibold">
                      Verified GSC Property URL
                    </label>
                    <input
                      id="gsc-site-url"
                      type="text"
                      placeholder="sc-domain:equation14.com or https://www.equation14.com/"
                      value={gscSiteUrl}
                      onChange={(e) => setGscSiteUrl(e.target.value)}
                      className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label htmlFor="gsc-token" className="adm-text-subtle text-xs font-semibold">
                        OAuth Token (optional if Service Account added)
                      </label>
                      <input
                        id="gsc-token"
                        type="password"
                        placeholder="Leave blank for Service Account or paste Bearer token"
                        value={gscToken}
                        onChange={(e) => setGscToken(e.target.value)}
                        className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="gsc-days" className="adm-text-subtle text-xs font-semibold">
                        Range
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
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={(e) => void handleCsvUpload(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={syncingGsc}
                      onClick={() => fileInputRef.current?.click()}
                      className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Upload GSC CSV</span>
                    </button>

                    <button
                      type="submit"
                      disabled={syncingGsc}
                      className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold hover:border-[var(--eq-accent)] disabled:opacity-50"
                    >
                      <RefreshCw className={cn("h-3.5 w-3.5", syncingGsc && "animate-spin")} aria-hidden="true" />
                      <span>{syncingGsc ? "Syncing..." : "Sync GSC API"}</span>
                    </button>
                  </div>
                </form>
              )}

              {seoInsights?.gscInsights ? (
                <div className="space-y-3 border-t border-[var(--eq-border)] pt-3">
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="adm-surface-muted rounded-lg border p-2">
                      <p className="adm-text-muted text-[10px]">Clicks</p>
                      <p className="font-mono-num text-sm font-bold">{seoInsights.gscInsights.totals.clicks}</p>
                    </div>
                    <div className="adm-surface-muted rounded-lg border p-2">
                      <p className="adm-text-muted text-[10px]">Impr</p>
                      <p className="font-mono-num text-sm font-bold">{seoInsights.gscInsights.totals.impressions}</p>
                    </div>
                    <div className="adm-surface-muted rounded-lg border p-2">
                      <p className="adm-text-muted text-[10px]">CTR</p>
                      <p className="font-mono-num text-sm font-bold">{seoInsights.gscInsights.totals.ctr}%</p>
                    </div>
                    <div className="adm-surface-muted rounded-lg border p-2">
                      <p className="adm-text-muted text-[10px]">Avg Pos</p>
                      <p className="font-mono-num text-sm font-bold">
                        {seoInsights.gscInsights.totals.position !== null ? `#${seoInsights.gscInsights.totals.position}` : "—"}
                      </p>
                    </div>
                  </div>

                  {seoInsights.gscInsights.sitemaps.length > 0 && (
                    <div className="adm-surface-muted space-y-1 rounded-xl border p-3 text-[11px]">
                      <p className="font-bold">GSC Sitemaps Status</p>
                      {seoInsights.gscInsights.sitemaps.map((sm) => (
                        <div key={sm.path} className="flex flex-wrap items-center justify-between gap-2">
                          <span className="truncate font-mono">{sm.path}</span>
                          <span className="font-mono-num shrink-0 font-semibold">
                            {sm.indexed}/{sm.submitted} indexed · {sm.errors} err
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {seoInsights.gscInsights.topPages.length > 0 && (
                    <div className="adm-surface-muted space-y-1 rounded-xl border p-3 text-[11px]">
                      <p className="font-bold">GSC Pages ({seoInsights.gscInsights.days}d)</p>
                      {seoInsights.gscInsights.topPages.slice(0, 5).map((p) => (
                        <div key={p.pagePath} className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono">{p.pagePath}</span>
                          <span className="font-mono-num shrink-0">
                            {p.impressions} impr · {p.clicks} clicks{p.position !== null ? ` · #${p.position}` : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="adm-surface-muted adm-text-subtle rounded-xl border p-3 text-xs leading-relaxed">
                  <strong>Tip:</strong> For Domain properties use <code className="font-mono">sc-domain:equation14.com</code>. Or export <em>Performance → Queries → CSV</em> in GSC and upload here anytime.
                </div>
              )}
            </section>

            {/* First-Party Search & AI Referrer Telemetry */}
            <section className="adm-card space-y-4 rounded-2xl border p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">Website Sheets Telemetry &amp; Captured Queries</h3>
                  <p className="adm-text-subtle text-xs">
                    From {seoInsights?.totalTrackedSessions ?? 0} visitor sessions saved in Google Sheets.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={refreshingInsights}
                  onClick={() => void handleRefreshAll()}
                  className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:border-[var(--eq-accent)] disabled:opacity-60"
                >
                  <RefreshCw className={cn("h-3 w-3", refreshingInsights && "animate-spin")} aria-hidden="true" />
                  <span>{refreshingInsights ? "Refreshing..." : "Refresh"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="adm-surface-muted rounded-xl border p-3.5">
                  <p className="adm-text-subtle text-xs font-bold">Traffic &amp; AI Channels</p>
                  <div className="mt-2.5 space-y-1.5">
                    {(seoInsights?.referrerBreakdown ?? []).length === 0 ? (
                      <p className="adm-text-muted text-xs">No tracked referrer sessions yet.</p>
                    ) : (
                      (seoInsights?.referrerBreakdown ?? []).slice(0, 6).map((row, idx) => (
                        <div key={`${row.channel}-${idx}`} className="flex items-center justify-between text-xs">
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
                  <p className="adm-text-subtle text-xs font-bold">Top Landing Pages (Sheets)</p>
                  <div className="mt-2.5 space-y-1.5">
                    {(seoInsights?.pagePerformance ?? []).length === 0 ? (
                      <p className="adm-text-muted text-xs">No page views recorded yet.</p>
                    ) : (
                      (seoInsights?.pagePerformance ?? [])
                        .filter((r) => !r.pagePath.startsWith("/api/") && !r.pagePath.startsWith("/_next/"))
                        .slice(0, 6)
                        .map((row, idx) => (
                          <div key={`${row.pagePath}-${idx}`} className="flex items-center justify-between text-xs">
                            <span className="truncate font-mono">{row.pagePath}</span>
                            <span className="shrink-0 font-mono">
                              {row.views}v · {formatDurationLabel(row.avgTimeSeconds)} · {row.leads}L
                            </span>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              </div>

              <div>
                <p className="adm-text-subtle mb-2 text-xs font-bold">
                  Search Console Ranking Queries ({seoInsights?.keywordMetrics.length ?? 0})
                </p>
                <div className="max-h-56 overflow-auto rounded-xl border border-[var(--eq-border)]">
                  <table className="w-full text-left text-xs">
                    <thead className="adm-surface-muted sticky top-0 border-b border-[var(--eq-border)] text-[11px] font-semibold">
                      <tr>
                        <th className="px-3 py-2">Keyword</th>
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
                            No Search Console query rows yet. Sync GSC or upload CSV when Google records impressions/clicks.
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
                <h3 className="text-sm font-bold">Trending Keyword Explorer</h3>
                <p className="adm-text-subtle text-xs">
                  Fetches real-time Google Search suggestions for your industry so you can add new trending topics or replace weak tags in 1 click.
                </p>
              </div>
              {canWrite && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Target page for adding trending keywords"
                    value={trendTargetPath}
                    onChange={(e) => setTrendTargetPath(e.target.value)}
                    className="adm-surface-muted h-9 rounded-xl border px-3 text-xs font-semibold"
                  >
                    {draft.pages.map((p) => (
                      <option key={p.path} value={p.path}>
                        Add to: {p.label}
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
                    <span>{loadingTrends ? "Scanning..." : "Scan EQ14 Topics"}</span>
                  </button>
                </div>
              )}
            </div>

            {canWrite && (
              <div className="flex flex-wrap items-center gap-2">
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
                    placeholder="Search any topic (e.g. corporate ai workshop)..."
                    value={customSeedInput}
                    onChange={(e) => setCustomSeedInput(e.target.value)}
                    className="adm-surface-muted h-9 w-64 rounded-xl border px-3 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={loadingTrends || customSeedInput.trim().length < 2}
                    className="adm-surface-muted h-9 cursor-pointer rounded-xl border px-3 text-xs font-semibold hover:border-[var(--eq-accent)] disabled:opacity-50"
                  >
                    Search
                  </button>
                </form>

                <div className="flex flex-wrap gap-1.5">
                  {DEFAULT_TREND_SEEDS.map((seed) => (
                    <button
                      key={seed}
                      type="button"
                      disabled={loadingTrends}
                      onClick={() => void handleFetchTrends([seed])}
                      className="adm-surface-muted cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium hover:border-[var(--eq-accent)]"
                    >
                      + {seed}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {trendFeedback && (
              <div
                role="status"
                className={cn(
                  "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-semibold",
                  trendFeedback.tone === "success"
                    ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                    : trendFeedback.tone === "error"
                      ? "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                      : "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300"
                )}
              >
                <span>{trendFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setTrendFeedback(null)}
                  className="cursor-pointer underline opacity-80 hover:opacity-100"
                >
                  Hide
                </button>
              </div>
            )}

            {trendsResult && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="adm-text-muted text-xs">
                    Showing {visibleTrendSuggestions.length} of {enrichedTrendSuggestions.length} live suggestions · Target:{" "}
                    <strong className="text-[var(--eq-fg)]">{selectedTrendPage?.label}</strong> ({selectedTrendPageWeakCount} weak/paused).
                  </p>
                  <div className="flex gap-1.5">
                    {(
                      [
                        ["all", "All"],
                        [
                          "new",
                          `New Ideas (${enrichedTrendSuggestions.filter((s) => !s.isTargetedAnywhere).length})`,
                        ],
                        ["targeted", "Already Targeted"],
                      ] as const
                    ).map(([v, lbl]) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setTrendsViewFilter(v)}
                        className={cn(
                          "cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold",
                          trendsViewFilter === v
                            ? "adm-pill-active"
                            : "adm-surface-muted adm-text-muted border"
                        )}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleTrendSuggestions.map((item) => {
                    const busy = savingTrendKey === item.keyword;
                    return (
                      <div
                        key={item.keyword}
                        className="adm-surface-muted flex flex-col justify-between gap-2.5 rounded-xl border p-3.5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold">{item.keyword}</p>
                            <span
                              className={cn(
                                "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
                                item.onTargetPage
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : item.isTargetedAnywhere
                                    ? "bg-teal-500/12 text-teal-700 dark:text-teal-300"
                                    : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                              )}
                            >
                              {item.onTargetPage
                                ? `✓ Added (${selectedTrendPage?.label})`
                                : item.isTargetedAnywhere
                                  ? `On ${item.matchedPages[0]?.pageLabel}`
                                  : "New Idea"}
                            </span>
                          </div>
                          <p className="adm-text-muted mt-1 text-[11px]">
                            From: {item.seed} · #{item.rankOrder}
                          </p>
                        </div>

                        {canWrite && (
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              disabled={busy || item.onTargetPage}
                              onClick={() =>
                                handleAddKeyword(trendTargetPath, item.keyword, "trend", true)
                              }
                              className={cn(
                                "inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold",
                                item.onTargetPage
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                  : "adm-card cursor-pointer hover:border-[var(--eq-accent)] disabled:opacity-50"
                              )}
                            >
                              {item.onTargetPage ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  <span>Added to {selectedTrendPage?.label}</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3 w-3" aria-hidden="true" />
                                  <span>{busy ? "Adding..." : `Add to ${selectedTrendPage?.label}`}</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleSwapWeakestOnPage(trendTargetPath, item.keyword)
                              }
                              className="adm-card inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold hover:border-[var(--eq-accent)] disabled:opacity-50"
                            >
                              <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                              <span>
                                {busy
                                  ? "Saving..."
                                  : selectedTrendPageWeakCount > 0
                                    ? `Replace Weak (${selectedTrendPageWeakCount})`
                                    : "Replace Weak"}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: AEO (FAQS & BRAND PROFILE) */}
      {activeTab === "aeo" && (
        <div className="space-y-5">
          {canWrite && (
            <section className="adm-card space-y-4 rounded-2xl border p-5">
              <div>
                <h3 className="text-sm font-bold">Brand &amp; Business Profile (Structured Data)</h3>
                <p className="adm-text-subtle text-xs">
                  Helps Google Knowledge Panels, ChatGPT, and Perplexity show accurate EQ14 contact and address details.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  ["Brand Name", "name"],
                  ["Legal Name", "legalName"],
                  ["Tagline", "slogan"],
                  ["Contact Email", "email"],
                  ["Phone Number", "phone"],
                  ["Street Address", "streetAddress"],
                  ["City", "addressLocality"],
                  ["Country Code", "addressCountry"],
                  ["Service Area", "areaServed"],
                ].map(([label, field]) => {
                  const key = field as keyof SeoConfig["aeo"]["organization"];
                  return (
                    <div key={field}>
                      <label className="adm-text-subtle text-xs font-semibold">{label}</label>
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
                <label className="adm-text-subtle text-xs font-semibold">About EQ14 Summary</label>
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
            </section>
          )}

          {canWrite && (
            <section className="adm-card space-y-4 rounded-2xl border p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold">Page FAQs (Google &amp; AI Answers)</h3>
                  <p className="adm-text-subtle text-xs">
                    Questions edited here update both the website FAQ accordions and FAQ structured data.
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
                const updateCol = (
                  updater: (c: typeof col) => typeof col,
                  immediateMessage?: string
                ) => {
                  const base = draftRef.current;
                  const nextConfig: SeoConfig = {
                    ...base,
                    aeo: {
                      ...base.aeo,
                      faqs: {
                        ...base.aeo.faqs,
                        [activeFaqKey]: updater(base.aeo.faqs[activeFaqKey]),
                      },
                    },
                  };
                  setDraft(nextConfig);
                  if (immediateMessage && canWrite) {
                    void persistSeoSerialized(nextConfig, { successBanner: immediateMessage });
                  }
                };

                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="adm-text-subtle text-xs font-semibold">FAQ Heading</label>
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
                        <label className="adm-text-subtle text-xs font-semibold">FAQ Subheading</label>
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
                            <span className="font-mono text-xs font-bold">Question {idx + 1}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateCol(
                                  (c) => ({
                                    ...c,
                                    items: c.items.filter((_, i) => i !== idx),
                                  }),
                                  `Removed FAQ question #${idx + 1} & saved live.`
                                )
                              }
                              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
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
                        updateCol(
                          (c) => ({
                            ...c,
                            items: [
                              ...c.items,
                              {
                                question: "New question about EQ14?",
                                answer: "Clear factual answer directly aligned with EQ14 pages.",
                              },
                            ],
                          }),
                          "Added new FAQ question & saved live."
                        )
                      }
                      className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold hover:border-[var(--eq-accent)]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add FAQ Question</span>
                    </button>
                  </div>
                );
              })()}
            </section>
          )}
        </div>
      )}

      {/* TAB 4: GEO (AI BOTS & llms.txt) */}
      {activeTab === "geo" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="adm-card space-y-4 rounded-2xl border p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">
                  <code className="font-mono">/llms.txt</code> (AI Search Brief)
                </h3>
                <p className="adm-text-subtle text-xs">
                  Summary file read by ChatGPT, Perplexity, Claude, and Gemini when answering user questions.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(draft.geo.llmsTxt);
                    setStatusBanner({ tone: "info", text: "Copied llms.txt content to clipboard." });
                  }}
                  className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold"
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
                  className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  <span>Download</span>
                </button>
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => {
                      const base = draftRef.current;
                      const nextConfig: SeoConfig = {
                        ...base,
                        geo: { ...base.geo, llmsTxt: DEFAULT_LLMS_TXT },
                      };
                      setDraft(nextConfig);
                      void persistSeoSerialized(nextConfig, {
                        successBanner: "Reset /llms.txt to default template & saved live.",
                      });
                    }}
                    className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold"
                  >
                    Reset Default
                  </button>
                )}
              </div>
            </div>

            {canWrite && (
              <textarea
                rows={18}
                value={draft.geo.llmsTxt}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    geo: { ...prev.geo, llmsTxt: e.target.value },
                  }))
                }
                className="adm-surface-muted w-full rounded-xl border p-3.5 font-mono text-xs leading-relaxed"
              />
            )}
          </section>

          <div className="space-y-5 lg:col-span-5">
            <section className="adm-card space-y-3 rounded-2xl border p-5">
              <h3 className="text-sm font-bold">
                AI Crawler Permissions (<code className="font-mono">/robots.txt</code>)
              </h3>
              <p className="adm-text-subtle text-xs">
                Allow or block specific AI engines from indexing and citing EQ14 pages.
              </p>

              <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {draft.geo.aiCrawlers.map((bot) => (
                  <div
                    key={bot.userAgent}
                    className="adm-surface-muted flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
                  >
                    <span className="font-mono text-xs font-semibold">{bot.userAgent}</span>
                    <button
                      type="button"
                      disabled={!canWrite}
                      onClick={() => {
                        const base = draftRef.current;
                        const nextAllow = !bot.allow;
                        const nextConfig: SeoConfig = {
                          ...base,
                          geo: {
                            ...base.geo,
                            aiCrawlers: base.geo.aiCrawlers.map((b) =>
                              b.userAgent === bot.userAgent ? { ...b, allow: nextAllow } : b
                            ),
                          },
                        };
                        setDraft(nextConfig);
                        void persistSeoSerialized(nextConfig, {
                          successBanner: `${bot.userAgent} ${nextAllow ? "allowed" : "blocked"} in /robots.txt & saved live.`,
                        });
                      }}
                      className={cn(
                        "inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold",
                        bot.allow
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      )}
                    >
                      {bot.allow ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span>Allowed</span>
                        </>
                      ) : (
                        <>
                          <PauseCircle className="h-3 w-3" aria-hidden="true" />
                          <span>Blocked</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Add custom bot (e.g. YouBot)"
                  value={newCrawlerName}
                  onChange={(e) => setNewCrawlerName(e.target.value)}
                  className="adm-surface-muted h-9 flex-1 rounded-xl border px-3 text-xs"
                />
                <button
                  type="button"
                  disabled={!canWrite}
                  onClick={() => {
                    const name = newCrawlerName.trim();
                    if (!name) return;
                    const base = draftRef.current;
                    if (
                      base.geo.aiCrawlers.some(
                        (b) => b.userAgent.toLowerCase() === name.toLowerCase()
                      )
                    ) {
                      setStatusBanner({ tone: "info", text: `${name} is already listed in robots.txt.` });
                      return;
                    }
                    const nextConfig: SeoConfig = {
                      ...base,
                      geo: {
                        ...base.geo,
                        aiCrawlers: [...base.geo.aiCrawlers, { userAgent: name, allow: true }],
                      },
                    };
                    setDraft(nextConfig);
                    setNewCrawlerName("");
                    void persistSeoSerialized(nextConfig, {
                      successBanner: `Added AI bot "${name}" to /robots.txt & saved live.`,
                    });
                  }}
                  className="adm-btn-primary h-9 cursor-pointer rounded-xl px-3 text-xs font-semibold"
                >
                  Add
                </button>
              </div>
            </section>

            <section className="adm-card space-y-3 rounded-2xl border p-5">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[var(--eq-accent)]" aria-hidden="true" />
                <h3 className="text-sm font-bold">Live Public Files</h3>
              </div>
              <p className="adm-text-subtle text-xs leading-relaxed">
                All files below update automatically right after you click <strong>Save &amp; Publish</strong>.
              </p>

              <div className="space-y-1.5 text-xs">
                {[
                  ["Website /llms.txt", `${PUBLIC_SITE_ORIGIN}/llms.txt`],
                  ["Website /robots.txt", `${PUBLIC_SITE_ORIGIN}/robots.txt`],
                  ["Website /sitemap.xml", `${PUBLIC_SITE_ORIGIN}/sitemap.xml`],
                  ["Backend API /seo-export", `${apiBase}/api/public/seo-export`],
                ].map(([label, url]) => (
                  <a
                    key={label}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="adm-surface-muted flex items-center justify-between rounded-xl border px-3 py-2 font-mono text-xs hover:border-[var(--eq-accent)]"
                  >
                    <span>{label}</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  </a>
                ))}
              </div>

              <div className="border-t border-[var(--eq-border)] pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdvancedHook((v) => !v)}
                  className="adm-text-subtle flex w-full cursor-pointer items-center justify-between py-1 text-xs font-semibold hover:text-[var(--eq-accent)]"
                >
                  <span>Optional: Deploy Rebuild Hook</span>
                  {showAdvancedHook ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>

                {showAdvancedHook && (
                  <div className="mt-2 space-y-2.5">
                    <input
                      id="rebuild-hook"
                      type="url"
                      placeholder="https://api.vercel.com/v1/integrations/deploy/..."
                      value={draft.geo.rebuildWebhookUrl}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          geo: { ...prev.geo, rebuildWebhookUrl: e.target.value },
                        }))
                      }
                      className="adm-surface-muted h-9 w-full rounded-xl border px-3 font-mono text-xs"
                    />
                    <button
                      type="button"
                      disabled={!draft.geo.rebuildWebhookUrl}
                      onClick={() => void handleTriggerRebuild()}
                      className="adm-surface-muted inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border text-xs font-semibold hover:border-[var(--eq-accent)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Rocket className="h-4 w-4" aria-hidden="true" />
                      <span>Trigger Deploy Hook</span>
                    </button>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
