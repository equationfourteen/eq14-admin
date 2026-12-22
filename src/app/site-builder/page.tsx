"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import siteBuilderDefaults from "@/lib/site-builder-defaults.json";
import {
  SITE_IMAGE_SLOTS,
  isImageField,
  type SiteBuilderConfig,
  type SiteBuilderValue,
} from "@/lib/site-builder-types";
import {
  adminActions,
  resolveMediaUrl,
  useAdminState,
  usePermission,
} from "@/lib/adminStore";

type Path = (string | number)[];

const IMAGE_DEFAULTS: Record<string, string> = {
  logo: "/logo.webp",
  logoSmall: "/logo-sm.webp",
  heroVideo: "/hero.mp4",
  heroPoster: "/images/canvas-events-hero.webp",
  about: "/images/value-aim-to-create.jpg",
  canvasHero: "/images/canvas-events-hero.webp",
  canvasCard: "/images/canvas-events-hero-sm.webp",
  canvasRetreat: "/images/canvas-retreat-spotlight.jpg",
  trainingWorkshop: "/images/training-workshop-sm.webp",
  ogDefault: "/eq14-logo.webp",
};

const SECTION_PRIORITY = [
  "images",
  "ui",
  "heroContent",
  "siteConfig",
  "primaryNavigation",
  "footerColumns",
  "faqContent",
  "corporateTrainingData",
  "corporateTrainingExtendedData",
  "corporateCanvasData",
  "corporateCanvasEventsData",
];

const PREVIEW_ROUTES = [
  { label: "Home", path: "/" },
  { label: "Corporate Training", path: "/corporate-training" },
  { label: "Corporate Canvas", path: "/corporate-canvas" },
  { label: "Contact", path: "/contact" },
  { label: "Docs", path: "/docs" },
  { label: "Privacy", path: "/privacy" },
  { label: "Cookies", path: "/cookies" },
];

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function buildInitialConfig(saved: SiteBuilderConfig): SiteBuilderConfig {
  const base = cloneValue(siteBuilderDefaults as unknown as SiteBuilderConfig);
  for (const [key, value] of Object.entries(saved || {})) {
    base[key] = cloneValue(value);
  }
  const savedImages =
    base.images && typeof base.images === "object" && !Array.isArray(base.images)
      ? (base.images as Record<string, SiteBuilderValue>)
      : {};
  base.images = { ...cloneValue(IMAGE_DEFAULTS), ...savedImages } as SiteBuilderValue;
  if (typeof base.rebuildWebhookUrl !== "string") base.rebuildWebhookUrl = "";
  return base;
}

function getAtPath(root: SiteBuilderConfig, path: Path): SiteBuilderValue | undefined {
  let node: SiteBuilderValue | undefined = root as SiteBuilderValue;
  for (const part of path) {
    if (node === null || typeof node !== "object") return undefined;
    node = (node as Record<string | number, SiteBuilderValue>)[part];
  }
  return node;
}

function setAtPath(root: SiteBuilderConfig, path: Path, value: SiteBuilderValue): SiteBuilderConfig {
  if (path.length === 0) return root;
  const next = cloneValue(root);
  let node = next as Record<string | number, SiteBuilderValue>;
  for (let i = 0; i < path.length - 1; i += 1) {
    const part = path[i];
    const current = node[part];
    if (current === null || typeof current !== "object") return root;
    node[part] = cloneValue(current);
    node = node[part] as Record<string | number, SiteBuilderValue>;
  }
  node[path[path.length - 1]] = value;
  return next;
}

function fallbackFor(value: SiteBuilderValue | undefined): SiteBuilderValue {
  if (Array.isArray(value)) {
    return value.length > 0 ? cloneValue(value[0]) : "";
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, fallbackFor(child)])
    );
  }
  if (typeof value === "boolean") return false;
  if (typeof value === "number") return 0;
  return "";
}

function pathLabel(path: Path): string {
  return path.map((part) => String(part)).join(".");
}

function sectionMatches(value: SiteBuilderValue, query: string): boolean {
  if (!query) return true;
  if (typeof value === "string") return value.toLowerCase().includes(query);
  if (Array.isArray(value)) return value.some((item) => sectionMatches(item, query));
  if (value && typeof value === "object") {
    return Object.entries(value).some(
      ([key, child]) => key.toLowerCase().includes(query) || sectionMatches(child, query)
    );
  }
  return String(value).toLowerCase().includes(query);
}

function collectMatches(value: SiteBuilderValue, query: string, path: Path = [], out: { path: string; value: string }[] = []): { path: string; value: string }[] {
  if (!query) return out;
  const q = query.toLowerCase();
  if (typeof value === "string") { if (value.toLowerCase().includes(q)) out.push({ path: path.join("."), value: value.slice(0, 120) }); return out; }
  if (typeof value === "number" || typeof value === "boolean") { if (String(value).toLowerCase().includes(q)) out.push({ path: path.join("."), value: String(value) }); return out; }
  if (Array.isArray(value)) { value.forEach((item, i) => collectMatches(item, query, [...path, i], out)); return out; }
  if (value && typeof value === "object") {
    for (const [k, child] of Object.entries(value)) {
      const childPath = [...path, k];
      const v = typeof child === "string" ? child.slice(0, 120) : ("[" + (Array.isArray(child) ? "list" : typeof child) + "]");
      if (k.toLowerCase().includes(q)) out.push({ path: childPath.join("."), value: v });
      collectMatches(child as SiteBuilderValue, query, childPath, out);
    }
  }
  return out;
}

function collectTextEdits(
  base: SiteBuilderValue | undefined,
  next: SiteBuilderValue | undefined,
  out: Array<[string, string]> = []
): Array<[string, string]> {
  if (typeof base === "string" && typeof next === "string" && base !== next && base.length > 3 && next.trim()) {
    out.push([base, next]);
    return out;
  }
  if (base && next && typeof base === "object" && typeof next === "object" && !Array.isArray(base) && !Array.isArray(next)) {
    for (const [key, child] of Object.entries(next as Record<string, SiteBuilderValue>)) {
      collectTextEdits((base as Record<string, SiteBuilderValue>)[key], child, out);
    }
  }
  return out;
}

function applyDraftPreview(frame: HTMLIFrameElement, edits: Array<[string, string]>) {
  if (!edits.length) return;
  try {
    const doc = frame.contentDocument;
    if (!doc?.body) return;
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    for (const node of nodes) {
      const text = node.textContent || "";
      for (const [from, to] of edits) {
        if (text === from) {
          node.textContent = to;
          break;
        }
        if (text.includes(from)) {
          node.textContent = text.split(from).join(to);
        }
      }
    }
  } catch {
    // Cross-origin preview: the published site renders as-is.
  }
}

interface EditorProps {
  path: Path;
  label: string;
  value: SiteBuilderValue | undefined;
  canWrite: boolean;
  onChange: (path: Path, value: SiteBuilderValue) => void;
  onNotice: (message: string) => void;
  depth?: number;
  revealPath?: string;
  focusToken?: number;
}

function ImageValueEditor({
  path,
  label,
  value,
  canWrite,
  onChange,
  onNotice,
  fieldId,
  highlight = "",
}: Omit<EditorProps, "depth"> & { fieldId?: string; highlight?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stringValue = typeof value === "string" ? value : "";
  const isVideo = /\.mp4(?:$|\?)/i.test(stringValue) || /video/i.test(label);
  const showPreview = Boolean(stringValue) && !isVideo;

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const result = await adminActions.uploadSiteBuilderMedia(file);
      if (!result.ok || !result.mediaUrl) {
        setError(result.error || "Upload failed");
        onNotice(result.error || "Upload failed");
        return;
      }
      onChange(path, result.mediaUrl);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {showPreview && (
          <img
            src={resolveMediaUrl(stringValue)}
            alt={label}
            className="h-16 w-24 rounded-lg border border-[var(--eq-border)] object-cover"
          />
        )}
        {isVideo && stringValue && (
          <video
            src={resolveMediaUrl(stringValue)}
            muted
            playsInline
            className="h-16 w-24 rounded-lg border border-[var(--eq-border)] object-cover"
          />
        )}
        <label
          className={`eq-btn-secondary inline-flex cursor-pointer items-center gap-2 px-3 py-2 text-xs ${
            !canWrite ? "pointer-events-none opacity-50" : ""
          }`}
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          Upload {isVideo ? "video" : "image"}
          <input
            type="file"
            hidden
            accept={isVideo ? "video/mp4" : "image/jpeg,image/png,image/webp,image/gif,image/avif"}
            disabled={!canWrite || busy}
            onChange={(event) => void handleUpload(event.target.files?.[0])}
          />
        </label>
      </div>
      <input
        id={fieldId}
        className={`eq-input w-full${highlight}`}
        value={stringValue}
        disabled={!canWrite}
        placeholder="/images/… or /api/public/media/…"
        onChange={(event) => onChange(path, event.target.value)}
      />
      <div className="flex items-center gap-2 text-[11px] opacity-70">
        <ImageIcon className="h-3.5 w-3.5" />
        Paste any public URL, local path, or Drive proxy URL.
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

function ValueEditor(props: EditorProps) {
  const { path, label, value, canWrite, onChange, onNotice, depth = 0, revealPath, focusToken } = props;
  const [expanded, setExpanded] = useState(depth < 2);
  const currentPath = pathLabel(path);
  const isOnRevealPath = Boolean(revealPath && (revealPath === currentPath || revealPath.startsWith(`${currentPath}.`)));
  const isFocusedField = revealPath === currentPath;

  useEffect(() => {
    if (isOnRevealPath) setExpanded(true);
  }, [isOnRevealPath, focusToken]);

  useEffect(() => {
    if (!isFocusedField || !focusToken) return;
    const fieldId = `sb-${currentPath.replace(/[^a-zA-Z0-9]/g, "-")}`;
    const el = document.getElementById(fieldId);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.focus({ preventScroll: true });
  }, [isFocusedField, focusToken, currentPath]);

  if (isImageField(label) || path[path.length - 1] === "images") {
    return (
      <div className="space-y-1.5">
        <span className="eq-label">{label}</span>
        <ImageValueEditor {...props} fieldId={`sb-${currentPath.replace(/[^a-zA-Z0-9]/g, "-")}`} highlight={isFocusedField ? " ring-2 ring-[#FFCA20]" : ""} />
      </div>
    );
  }

  if (Array.isArray(value)) {
    const allStrings = value.every((item) => typeof item === "string");
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <span className="eq-label">
            {label} <span className="opacity-60">({value.length})</span>
          </span>
          {canWrite && (
            <button
              type="button"
              className="eq-btn-secondary px-2.5 py-1.5 text-[11px]"
              onClick={() => onChange(path, [...value, fallbackFor(value[0])])}
            >
              <Plus className="mr-1 inline h-3 w-3" />
              Add
            </button>
          )}
        </div>
        {allStrings ? (
          <textarea
            className="eq-input min-h-24 w-full font-mono text-xs"
            value={value.join("\n")}
            disabled={!canWrite}
            onChange={(event) =>
              onChange(
                path,
                event.target.value.split("\n").map((line) => line.trim())
              )
            }
          />
        ) : (
          <div className="space-y-3">
            {value.map((item, index) => (
              <div
                key={index}
                className="rounded-xl border border-[var(--eq-border)] bg-[var(--eq-surface-muted)] p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold opacity-70">#{index + 1}</span>
                  {canWrite && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="eq-btn-secondary p-1.5"
                        title="Move up"
                        disabled={index === 0}
                        onClick={() => {
                          const next = cloneValue(value);
                          [next[index - 1], next[index]] = [next[index], next[index - 1]];
                          onChange(path, next);
                        }}
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className="eq-btn-secondary p-1.5"
                        title="Move down"
                        disabled={index === value.length - 1}
                        onClick={() => {
                          const next = cloneValue(value);
                          [next[index + 1], next[index]] = [next[index], next[index + 1]];
                          onChange(path, next);
                        }}
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className="eq-btn-secondary p-1.5 text-red-500"
                        title="Remove"
                        onClick={() => onChange(path, value.filter((_, i) => i !== index))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                <ValueEditor
                  path={[...path, index]}
                  label={`${label} item ${index + 1}`}
                  value={item}
                  canWrite={canWrite}
                  onChange={onChange}
                  onNotice={onNotice}
                  depth={depth + 1}
                  revealPath={revealPath}
                  focusToken={focusToken}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    return (
      <div className="space-y-2">
        <button
          type="button"
          className="flex w-full items-center justify-between rounded-lg bg-[var(--eq-surface-muted)] px-3 py-2 text-left"
          onClick={() => setExpanded((prev) => !prev)}
        >
          <span className="eq-label">{label}</span>
          <span className="text-xs opacity-60">{expanded ? "Hide" : `Show ${entries.length} fields`}</span>
        </button>
        {expanded && (
          <div className="grid gap-3 border-l-2 border-[var(--eq-border)] pl-3 md:grid-cols-2">
            {entries.map(([key, child]) => (
              <div key={key} className={child && typeof child === "object" ? "md:col-span-2" : ""}>
                <ValueEditor
                  path={[...path, key]}
                  label={key}
                  value={child}
                  canWrite={canWrite}
                  onChange={onChange}
                  onNotice={onNotice}
                  depth={depth + 1}
                  revealPath={revealPath}
                  focusToken={focusToken}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const fieldId = `sb-${currentPath.replace(/[^a-zA-Z0-9]/g, "-")}`;
  const highlight = isFocusedField ? " ring-2 ring-[#FFCA20]" : "";
  if (typeof value === "boolean") {
    return (
      <label className="flex items-center gap-2 text-sm">
        <input
          id={fieldId}
          type="checkbox"
          checked={value}
          disabled={!canWrite}
          onChange={(event) => onChange(path, event.target.checked)}
        />
        <span className="eq-label">{label}</span>
      </label>
    );
  }
  if (typeof value === "number") {
    return (
      <div className="space-y-1.5">
        <label className="eq-label" htmlFor={fieldId}>
          {label}
        </label>
        <input
          id={fieldId}
          className={`eq-input w-full${highlight}`}
          type="number"
          value={value}
          disabled={!canWrite}
          onChange={(event) => onChange(path, Number(event.target.value))}
        />
      </div>
    );
  }
  const text = typeof value === "string" ? value : "";
  const multiline = text.length > 90 || /\n/.test(text) || /copy|description|answer|summary|statement/i.test(label);
  return (
    <div className="space-y-1.5">
      <label className="eq-label" htmlFor={fieldId}>
        {label}
      </label>
      {multiline ? (
        <textarea
          id={fieldId}
          className={`eq-input min-h-20 w-full${highlight}`}
          value={text}
          disabled={!canWrite}
          onChange={(event) => onChange(path, event.target.value)}
        />
      ) : (
        <input
          id={fieldId}
          className={`eq-input w-full${highlight}`}
          value={text}
          disabled={!canWrite}
          onChange={(event) => onChange(path, event.target.value)}
        />
      )}
    </div>
  );
}

export default function SiteBuilderPage() {
  const { siteBuilder, dbStatus } = useAdminState();
  const canWrite = usePermission("content:write");
  const canReadSettings = usePermission("settings:read");
  const [draft, setDraft] = useState<SiteBuilderConfig>(() =>
    buildInitialConfig(siteBuilder as SiteBuilderConfig)
  );
  const [snapshot, setSnapshot] = useState(siteBuilder);
  const [activeSection, setActiveSection] = useState("images");
  const [query, setQuery] = useState("");
  const [focusPath, setFocusPath] = useState<{ path: string; token: number } | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [mediaFiles, setMediaFiles] = useState<
    Array<{ id: string; name: string; mimeType: string; proxyUrl?: string }>
  >([]);
  const [targetSlot, setTargetSlot] = useState("logo");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewPath, setPreviewPath] = useState("/");
  const [previewNonce, setPreviewNonce] = useState(0);
  const previewBase = (process.env.NEXT_PUBLIC_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const previewEdits = useMemo(
    () => collectTextEdits(siteBuilder as SiteBuilderConfig, draft),
    [siteBuilder, draft]
  );

  useEffect(() => {
    if (snapshot !== siteBuilder) {
      setSnapshot(siteBuilder);
      setDraft(buildInitialConfig(siteBuilder as SiteBuilderConfig));
    }
  }, [siteBuilder, snapshot]);

  useEffect(() => {
    if (!canReadSettings) return;
    let active = true;
    void adminActions.fetchDriveStorage().then((result) => {
      if (!active || !result.ok || !result.drive?.files) return;
      setMediaFiles(
        result.drive.files.filter((file) => file.mimeType.startsWith("image/"))
      );
    });
    return () => {
      active = false;
    };
  }, [canReadSettings]);

  const sectionKeys = useMemo(() => {
    const keys = Object.keys(draft).filter((key) => key !== "rebuildWebhookUrl");
    return keys.sort((a, b) => {
      const ai = SECTION_PRIORITY.indexOf(a);
      const bi = SECTION_PRIORITY.indexOf(b);
      return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
    });
  }, [draft]);

  const visibleSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sectionKeys.filter((key) => !q || sectionMatches(draft[key] ?? "", q));
  }, [draft, query, sectionKeys]);

  const searchResults = useMemo(() => {
    const q = query.trim();
    if (!q) return [] as { section: string; path: string; value: string }[];
    const out: { section: string; path: string; value: string }[] = [];
    for (const key of sectionKeys) {
      for (const m of collectMatches(draft[key] ?? "", q, [key])) {
        out.push({ section: key, path: m.path, value: m.value });
        if (out.length >= 40) return out;
      }
    }
    return out;
  }, [draft, query, sectionKeys]);

  const currentSection = visibleSections.includes(activeSection)
    ? activeSection
    : visibleSections[0] ?? "images";

  const handleChange = (path: Path, value: SiteBuilderValue) => {
    setDraft((prev) => setAtPath(prev, path, value));
  };

  const handleSave = async () => {
    setBusy(true);
    setNotice("");
    try {
      const result = await adminActions.saveSiteBuilder(draft);
      setNotice(result.ok ? "Published to Google Sheets." : result.error || "Save failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRebuild = async () => {
    setBusy(true);
    setNotice("");
    try {
      const result = await adminActions.triggerSiteBuilderRebuild();
      setNotice(
        result.ok
          ? "Frontend rebuild triggered. Allow 1–2 minutes for deployment."
          : result.error || "Rebuild failed."
      );
    } finally {
      setBusy(false);
    }
  };

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Proxy URL copied.");
    } catch {
      setNotice(url);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eq-label text-[var(--eq-accent)]">Publishing / Full Site Builder</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Edit everything on the public site</h1>
          <p className="mt-2 max-w-3xl text-sm opacity-70">
            One place for homepage copy, division pages, navigation, FAQs, brand assets, and images.
            Text lives in Google Sheets; images upload to Google Drive and publish as proxy URLs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="eq-chip">{dbStatus}</span>
          <button type="button" className="eq-btn-secondary px-3 py-2 text-xs" onClick={() => setPreviewOpen((v)=>!v)}>
            {previewOpen ? "Hide preview" : "Live preview"}
          </button>
          <button
            type="button"
            className="eq-btn-secondary px-3 py-2 text-xs"
            disabled={busy}
            onClick={() => void handleRebuild()}
          >
            <Rocket className="mr-1.5 inline h-3.5 w-3.5" />
            Rebuild frontend
          </button>
          <button
            type="button"
            className="eq-btn-primary px-4 py-2 text-xs"
            disabled={!canWrite || busy}
            onClick={() => void handleSave()}
          >
            {busy ? <Loader2 className="mr-1.5 inline h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 inline h-3.5 w-3.5" />}
            Save &amp; publish
          </button>
        </div>
      </header>

      {notice && (
        <div className="eq-card flex items-center justify-between gap-3 p-3 text-sm">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} className="text-xs opacity-60">
            Dismiss
          </button>
        </div>
      )}

      {!canWrite && (
        <div className="eq-card border-amber-500/30 bg-amber-500/10 p-4 text-sm">
          You have read-only access. Ask a Super Admin for <code>content:write</code> to publish changes.
        </div>
      )}

      {previewOpen && (
        <section className="eq-card space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eq-label opacity-60">Frontend preview</p>
              <p className="text-xs opacity-60">
                Unsaved text edits are applied live where the preview is same-origin; save &amp; publish to update production.
              </p>
            </div>
            <button
              type="button"
              className="eq-btn-secondary px-3 py-1.5 text-xs"
              onClick={() => setPreviewNonce((n) => n + 1)}
            >
              <RefreshCw className="mr-1 inline h-3.5 w-3.5" /> Refresh
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PREVIEW_ROUTES.map((route) => (
              <button
                key={route.path}
                type="button"
                className={`rounded-lg px-2.5 py-1.5 text-xs transition ${
                  previewPath === route.path
                    ? "bg-[var(--eq-accent)] text-white"
                    : "bg-[var(--eq-surface-muted)] hover:opacity-80"
                }`}
                onClick={() => setPreviewPath(route.path)}
              >
                {route.label}
              </button>
            ))}
          </div>
          <iframe
            key={`${previewPath}-${previewNonce}`}
            title="Public site preview"
            src={`${previewBase}${previewPath}`}
            onLoad={(event) => applyDraftPreview(event.currentTarget, previewEdits)}
            className="h-[540px] w-full rounded-xl border border-[var(--eq-border)] bg-white"
          />
        </section>
      )}

      <section className="eq-card space-y-2 p-4">
        <label className="eq-label" htmlFor="rebuild-webhook">
          Frontend rebuild webhook
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            id="rebuild-webhook"
            className="eq-input min-w-0 flex-1"
            value={typeof draft.rebuildWebhookUrl === "string" ? draft.rebuildWebhookUrl : ""}
            disabled={!canWrite}
            placeholder="https://… rebuild hook"
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, rebuildWebhookUrl: event.target.value }))
            }
          />
          {typeof draft.rebuildWebhookUrl === "string" && draft.rebuildWebhookUrl && (
            <button
              type="button"
              className="eq-btn-secondary px-3 py-2 text-xs"
              onClick={() => void copyUrl(draft.rebuildWebhookUrl as string)}
            >
              <Copy className="mr-1.5 inline h-3.5 w-3.5" /> Copy
            </button>
          )}
        </div>
        <p className="text-xs opacity-60">
          Leave empty to use the SEO / GEO rebuild webhook. This URL is never written into the public content bundle.
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="eq-card h-fit space-y-3 p-3">
          <input
            className="eq-input w-full"
            value={query}
            placeholder="Search all content (text, labels, URLs...)"
            onChange={(event) => setQuery(event.target.value)}
          />
          {query.trim() && (
            <div className="max-h-48 overflow-auto rounded-lg border border-[var(--eq-border)] bg-[var(--eq-surface-muted)] p-1">
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide opacity-60">{searchResults.length} matches</p>
              {searchResults.map((r, i) => (
                <button
                  key={r.path + i}
                  type="button"
                  className="block w-full rounded px-2 py-1.5 text-left hover:bg-white/60"
                  onClick={() => {
                    setActiveSection(r.section);
                    setFocusPath({ path: r.path, token: Date.now() });
                  }}
                >
                  <span className="block truncate text-[11px] font-medium">{r.path}</span>
                  <span className="block truncate text-[10px] opacity-60">{r.value}</span>
                </button>
              ))}
              {searchResults.length === 0 && <p className="px-2 py-2 text-[11px] opacity-60">No matches.</p>}
            </div>
          )}
          <nav className="flex flex-col gap-1">
            {visibleSections.map((key) => (
              <button
                key={key}
                type="button"
                className={`rounded-lg px-3 py-2 text-left text-sm transition ${
                  currentSection === key
                    ? "bg-[var(--eq-accent)] text-white"
                    : "hover:bg-[var(--eq-surface-muted)]"
                }`}
                onClick={() => setActiveSection(key)}
              >
                <span className="block truncate">{key.replace(/([A-Z])/g, " $1")}</span>
                <span className={`block text-[10px] ${currentSection === key ? "text-white/70" : "opacity-50"}`}>
                  {Array.isArray(draft[key])
                    ? `${(draft[key] as unknown[]).length} items`
                    : draft[key] && typeof draft[key] === "object"
                      ? `${Object.keys(draft[key] as object).length} fields`
                      : "single value"}
                </span>
              </button>
            ))}
            {visibleSections.length === 0 && (
              <p className="px-3 py-4 text-xs opacity-60">No sections match “{query}”.</p>
            )}
          </nav>
        </aside>

        <main className="eq-card min-w-0 p-4 sm:p-5">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--eq-border)] pb-4">
            <div>
              <p className="eq-label opacity-60">Editing section</p>
              <h2 className="text-lg font-semibold capitalize">
                {currentSection.replace(/([A-Z])/g, " $1")}
              </h2>
            </div>
            {currentSection === "images" && canReadSettings && (
              <button
                type="button"
                className="eq-btn-secondary px-3 py-2 text-xs"
                onClick={() =>
                  void adminActions.fetchDriveStorage().then((result) => {
                    if (result.ok && result.drive?.files) {
                      setMediaFiles(result.drive.files.filter((f) => f.mimeType.startsWith("image/")));
                      setNotice(`Loaded ${mediaFiles.length} images from Drive.`);
                    } else {
                      setNotice(result.error || "Could not load Drive media.");
                    }
                  })
                }
              >
                <RefreshCw className="mr-1.5 inline h-3.5 w-3.5" /> Refresh Drive media
              </button>
            )}
          </div>

          {currentSection === "images" ? (
            <div className="space-y-8">
              <div className="grid gap-4 md:grid-cols-2">
                {SITE_IMAGE_SLOTS.map((slot) => (
                  <div key={slot.key} className="rounded-xl border border-[var(--eq-border)] p-3">
                    <p className="text-sm font-semibold">{slot.label}</p>
                    <p className="mb-3 text-xs opacity-60">{slot.hint}</p>
                    <ValueEditor
                      path={["images", slot.key]}
                      label={slot.key}
                      value={(draft.images as Record<string, SiteBuilderValue>)?.[slot.key] ?? ""}
                      canWrite={canWrite}
                      onChange={handleChange}
                      onNotice={setNotice}
                    />
                  </div>
                ))}
              </div>

              {canReadSettings && (
                <div className="rounded-xl border border-[var(--eq-border)] p-4">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <div>
                      <p className="text-sm font-semibold">Drive media library</p>
                      <p className="text-xs opacity-60">Pick an uploaded image and assign it to a slot.</p>
                    </div>
                    <select
                      className="eq-input ml-auto w-auto"
                      value={targetSlot}
                      onChange={(event) => setTargetSlot(event.target.value)}
                    >
                      {SITE_IMAGE_SLOTS.map((slot) => (
                        <option key={slot.key} value={slot.key}>
                          {slot.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {mediaFiles.length === 0 ? (
                    <p className="text-xs opacity-60">
                      No Drive images loaded yet. Press “Refresh Drive media”.
                    </p>
                  ) : (
                    <div className="grid max-h-80 gap-2 overflow-auto sm:grid-cols-2 lg:grid-cols-3">
                      {mediaFiles.map((file) => {
                        const url = file.proxyUrl
                          ? file.proxyUrl.startsWith("/")
                            ? file.proxyUrl
                            : `/api/public/media/${file.id}`
                          : `/api/public/media/${file.id}`;
                        return (
                          <div
                            key={file.id}
                            className="flex items-center gap-2 rounded-lg border border-[var(--eq-border)] p-2"
                          >
                            <img
                              src={resolveMediaUrl(url)}
                              alt={file.name}
                              className="h-12 w-12 rounded object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium">{file.name}</p>
                              <p className="truncate text-[10px] opacity-60">{url}</p>
                            </div>
                            <div className="flex flex-col gap-1">
                              <button
                                type="button"
                                className="eq-btn-secondary px-2 py-1 text-[10px]"
                                disabled={!canWrite}
                                onClick={() => {
                                  handleChange(["images", targetSlot], url);
                                  setNotice(`Assigned to ${targetSlot}. Save to publish.`);
                                }}
                              >
                                Use
                              </button>
                              <button
                                type="button"
                                className="eq-btn-secondary px-2 py-1 text-[10px]"
                                onClick={() => void copyUrl(resolveMediaUrl(url))}
                              >
                                Copy
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <ValueEditor
              path={[currentSection]}
              label={currentSection}
              value={draft[currentSection] ?? ""}
              canWrite={canWrite}
              onChange={handleChange}
              onNotice={setNotice}
              depth={0}
              revealPath={focusPath?.path}
              focusToken={focusPath?.token}
            />
          )}
        </main>
      </div>
    </div>
  );
}
