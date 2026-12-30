"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { DriveMediaPickerModal } from "@/components/media/DriveMediaPickerModal";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  MousePointerClick,
  Navigation,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import siteBuilderDefaults from "@/lib/site-builder-defaults.json";
import {
  SITE_IMAGE_SLOTS,
  isImageField,
  looksLikeMediaUrl,
  type SiteBuilderConfig,
  type SiteBuilderValue,
} from "@/lib/site-builder-types";
import {
  SECTION_GUIDE,
  describeFieldKey,
  describePath,
} from "@/lib/site-builder-guide";
import {
  adminActions,
  resolveMediaUrl,
  resolveSiteMediaUrl,
  useAdminState,
  usePermission,
} from "@/lib/adminStore";

type Path = (string | number)[];

const IMAGE_DEFAULTS: Record<string, string> = {
  logo: "/logo.webp",
  logoSmall: "/logo-sm.webp",
  heroVideo: "/hero.mp4",
  heroPoster: "/images/canvas-events-hero.webp",
  canvasHero: "/images/canvas-events-hero.jpg",
  canvasCard: "/images/canvas-events-hero-sm.webp",
  canvasRetreat: "/images/canvas-retreat-spotlight.jpg",
  trainingWorkshop: "/images/training-workshop-sm.webp",
  contactTrainingImage: "/corporate_training.webp",
  contactEventImage: "/plan-event.webp",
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

function pruneAndMerge(
  schema: SiteBuilderValue,
  saved: SiteBuilderValue | undefined
): SiteBuilderValue {
  if (saved === undefined || saved === null) return cloneValue(schema);
  if (Array.isArray(schema)) {
    return Array.isArray(saved) ? cloneValue(saved) : cloneValue(schema);
  }
  if (schema && typeof schema === "object") {
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
      return cloneValue(schema);
    }
    const schemaObj = schema as Record<string, SiteBuilderValue>;
    const savedObj = saved as Record<string, SiteBuilderValue>;
    const out: Record<string, SiteBuilderValue> = {};
    for (const key of Object.keys(schemaObj)) {
      out[key] = pruneAndMerge(schemaObj[key], savedObj[key]);
    }
    return out;
  }
  return cloneValue(saved);
}

interface EditableSlide {
  url: string;
  title: string;
  tag: string;
}

function toEditableSlide(item: SiteBuilderValue | undefined): EditableSlide {
  if (typeof item === "string") return { url: item, title: "", tag: "" };
  if (item && typeof item === "object" && !Array.isArray(item)) {
    const obj = item as Record<string, SiteBuilderValue>;
    return {
      url: typeof obj.url === "string" ? obj.url : "",
      title: typeof obj.title === "string" ? obj.title : "",
      tag: typeof obj.tag === "string" ? obj.tag : "",
    };
  }
  return { url: "", title: "", tag: "" };
}

function normalizeImageSlides(value: SiteBuilderValue | undefined): EditableSlide[] {
  if (Array.isArray(value)) {
    const items = value.map(toEditableSlide);
    return items.length > 0 ? items : [{ url: "", title: "", tag: "" }];
  }
  return [toEditableSlide(value)];
}

function serializeSlide(slide: EditableSlide): SiteBuilderValue {
  const title = slide.title.trim();
  const tag = slide.tag.trim();
  if (!title && !tag) return slide.url;
  const out: Record<string, string> = { url: slide.url };
  if (title) out.title = slide.title;
  if (tag) out.tag = slide.tag;
  return out;
}

function isMediaEntry(item: SiteBuilderValue): boolean {
  if (typeof item === "string") return item === "" || looksLikeMediaUrl(item);
  if (item && typeof item === "object" && !Array.isArray(item)) {
    const url = (item as Record<string, SiteBuilderValue>).url;
    return typeof url === "string" && (url === "" || looksLikeMediaUrl(url));
  }
  return false;
}

const SB_MEDIA_RESOLVED_EVENT = "eq14-sb-media-resolved";

function replaceMediaUrlDeep(
  node: SiteBuilderValue,
  fromUrl: string,
  toUrl: string
): SiteBuilderValue {
  if (typeof node === "string") {
    if (node === fromUrl) return toUrl;
    if (node.startsWith(`${fromUrl}|`)) return `${toUrl}${node.slice(fromUrl.length)}`;
    return node;
  }
  if (Array.isArray(node)) {
    return node.map((item) => replaceMediaUrlDeep(item, fromUrl, toUrl));
  }
  if (node && typeof node === "object") {
    const out: Record<string, SiteBuilderValue> = {};
    for (const [k, v] of Object.entries(node)) {
      out[k] = replaceMediaUrlDeep(v, fromUrl, toUrl);
    }
    return out;
  }
  return node;
}

function appendImageSlide(current: SiteBuilderValue | undefined, nextUrl: string): SiteBuilderValue {
  const existing = (Array.isArray(current) ? current : [current])
    .map(toEditableSlide)
    .filter((slide) => slide.url.trim() !== "");
  if (existing.length === 0) return nextUrl;
  return [...existing.map(serializeSlide), nextUrl];
}

function buildInitialConfig(saved: SiteBuilderConfig): SiteBuilderConfig {
  const defaults = siteBuilderDefaults as unknown as SiteBuilderConfig;
  const base = pruneAndMerge(defaults, saved) as SiteBuilderConfig;
  const savedImages =
    saved?.images && typeof saved.images === "object" && !Array.isArray(saved.images)
      ? (saved.images as Record<string, SiteBuilderValue>)
      : {};
  const mergedImages = pruneAndMerge(IMAGE_DEFAULTS, savedImages) as Record<string, SiteBuilderValue>;
  for (const [key, fallback] of Object.entries(IMAGE_DEFAULTS)) {
    const entry = mergedImages[key];
    if (
      Array.isArray(entry) &&
      entry.filter((item) => toEditableSlide(item).url.trim() !== "").length === 0
    ) {
      mergedImages[key] = fallback;
    }
  }
  base.images = mergedImages;
  base.rebuildWebhookUrl =
    typeof saved?.rebuildWebhookUrl === "string" ? saved.rebuildWebhookUrl : "";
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

function parsePathStr(pathStr: string): Path {
  if (!pathStr) return [];
  return pathStr.split(".").map((segment) => (/^\d+$/.test(segment) ? Number(segment) : segment));
}

function setAtPath(root: SiteBuilderConfig, path: Path, value: SiteBuilderValue): SiteBuilderConfig {
  if (path.length === 0) return root;
  const next = cloneValue(root);
  let node = next as Record<string | number, SiteBuilderValue>;
  for (let i = 0; i < path.length - 1; i += 1) {
    const part = path[i];
    const current = node[part];
    if (current === null || typeof current !== "object") {
      if (Array.isArray(node)) return root;
      node[part] = {};
    } else {
      node[part] = cloneValue(current);
    }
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

function deleteArrayItemAtPath(
  root: SiteBuilderConfig,
  arrayPath: Path,
  index: number
): SiteBuilderConfig {
  const arr = getAtPath(root, arrayPath);
  if (!Array.isArray(arr) || index < 0 || index >= arr.length) return root;
  const nextArr = arr.filter((_, i) => i !== index);
  return setAtPath(root, arrayPath, nextArr);
}

function moveArrayItemAtPath(
  root: SiteBuilderConfig,
  arrayPath: Path,
  index: number,
  delta: -1 | 1
): SiteBuilderConfig {
  const arr = getAtPath(root, arrayPath);
  if (!Array.isArray(arr)) return root;
  const target = index + delta;
  if (target < 0 || target >= arr.length) return root;
  const nextArr = [...arr];
  const [moved] = nextArr.splice(index, 1);
  nextArr.splice(target, 0, moved);
  return setAtPath(root, arrayPath, nextArr);
}

function addArrayItemAfterPath(
  root: SiteBuilderConfig,
  arrayPath: Path,
  index: number
): SiteBuilderConfig {
  const arr = getAtPath(root, arrayPath);
  if (!Array.isArray(arr)) return root;
  const template = fallbackFor(arr[index] ?? arr[0]);
  const nextArr = [...arr];
  nextArr.splice(index + 1, 0, template);
  return setAtPath(root, arrayPath, nextArr);
}

interface PreviewSelection {
  path: string;
  contextPath: string;
  section: string;
  label: string;
  kind: string;
}

interface PreviewInspectorProps {
  draft: SiteBuilderConfig;
  selection: PreviewSelection | null;
  canWrite: boolean;
  canReadSettings: boolean;
  busy: boolean;
  mediaFiles: Array<{ id: string; name: string; mimeType: string; proxyUrl?: string }>;
  onChangePath: (path: Path, value: SiteBuilderValue) => void;
  onDeleteItem: (arrayPath: Path, index: number) => void;
  onMoveItem: (arrayPath: Path, index: number, delta: -1 | 1) => void;
  onAddItemAfter: (arrayPath: Path, index: number) => void;
  onClearSelection: () => void;
  onJumpToSection: (section: string, path: string) => void;
  onSave: () => void;
  onNotice: (message: string) => void;
  onSelectPath: (nextPath: string, nextContext?: string) => void;
}

function PreviewInspectorPanel({
  draft,
  selection,
  canWrite,
  canReadSettings,
  busy,
  mediaFiles,
  onChangePath,
  onDeleteItem,
  onMoveItem,
  onAddItemAfter,
  onClearSelection,
  onJumpToSection,
  onSave,
  onNotice,
  onSelectPath,
}: PreviewInspectorProps) {
  const [driveClickMode, setDriveClickMode] = useState<"append" | "replace">("append");
  if (!selection) {
    return (
      <div className="flex h-full flex-col justify-between rounded-xl border border-dashed border-[var(--eq-border)] bg-[var(--eq-surface-muted)] p-4">
        <div className="space-y-2">
          <p className="eq-label text-[var(--eq-accent)]">Click-to-Edit Inspector</p>
          <h3 className="text-sm font-semibold">Click any item in the Live Preview</h3>
          <p className="text-xs leading-relaxed opacity-75">
            Click any headline, paragraph, button, nav link, footer link, FAQ item, training track,
            or image in the preview on the left. Its editable form and matching actions
            (edit, swap URL, reorder, add, or delete) will open right here.
          </p>
        </div>
        <div className="mt-4 space-y-1.5 rounded-lg border border-[var(--eq-border)] bg-[var(--eq-surface)] p-3 text-[11px] opacity-80">
          <p className="font-semibold">Quick tips</p>
          <p>• Hover items in preview to see which field they edit.</p>
          <p>• Click tabs or FAQs to open them and edit inside.</p>
          <p>• Switch to Browse mode anytime to click links normally.</p>
        </div>
      </div>
    );
  }

  const parsedPath = parsePathStr(selection.path);
  const parsedContext = selection.contextPath ? parsePathStr(selection.contextPath) : [];
  const leafValue = getAtPath(draft, parsedPath);
  const contextValue = parsedContext.length > 0 ? getAtPath(draft, parsedContext) : undefined;
  const isImage = selection.kind === "image" || selection.section === "images";
  const imageSlot = isImage && parsedPath.length >= 2 ? String(parsedPath[1]) : "";

  const arrayHostPath: Path | null =
    parsedContext.length >= 2 && typeof parsedContext[parsedContext.length - 1] === "number"
      ? parsedContext.slice(0, -1)
      : parsedPath.length >= 2 && typeof parsedPath[parsedPath.length - 1] === "number"
        ? parsedPath.slice(0, -1)
        : null;
  const arrayItemIndex: number | null =
    parsedContext.length >= 2 && typeof parsedContext[parsedContext.length - 1] === "number"
      ? (parsedContext[parsedContext.length - 1] as number)
      : parsedPath.length >= 2 && typeof parsedPath[parsedPath.length - 1] === "number"
        ? (parsedPath[parsedPath.length - 1] as number)
        : null;
  const hostArray = arrayHostPath ? getAtPath(draft, arrayHostPath) : undefined;
  const hasArrayControls =
    Array.isArray(hostArray) && arrayHostPath !== null && arrayItemIndex !== null;

  const leafKey = String(parsedPath[parsedPath.length - 1] ?? "");
  const pathGuide = describePath(parsedPath, draft);
  const contextGuide = parsedContext.length > 0 ? describePath(parsedContext, draft) : null;

  return (
    <div className="flex h-full flex-col justify-between rounded-xl border border-[var(--eq-border)] bg-[var(--eq-surface)] p-4">
      <div className="space-y-4 overflow-y-auto pr-1">
        <div className="flex items-start justify-between gap-2 border-b border-[var(--eq-border)] pb-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-block rounded bg-[var(--eq-accent-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--eq-accent)]">
                {selection.kind === "link"
                  ? "Link / CTA"
                  : selection.kind === "faq"
                    ? "FAQ Item"
                    : selection.kind === "image"
                      ? "Image / Photo Gallery"
                      : hasArrayControls
                        ? "List Item"
                        : "Text Field"}
              </span>
              <span className="inline-block rounded border border-[var(--eq-border)] bg-[var(--eq-surface-muted)] px-2 py-0.5 text-[10px] font-medium">
                {pathGuide.page}
              </span>
            </div>
            <h3 className="mt-1.5 text-sm font-semibold leading-snug">
              {contextGuide ? contextGuide.sectionTitle : pathGuide.sectionTitle}
            </h3>
            <p className="mt-0.5 text-[11px] font-medium opacity-75">
              {pathGuide.partTitle}
            </p>
            {pathGuide.description && (
              <p className="mt-2 rounded-lg border border-[var(--eq-border)] bg-[var(--eq-surface-muted)] px-2.5 py-2 text-[11px] leading-relaxed opacity-85">
                {pathGuide.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClearSelection}
            aria-label="Close inspector"
            className="rounded-lg p-1 opacity-60 hover:bg-[var(--eq-surface-muted)] hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isImage ? (
          <div className="space-y-3">
            <ImageValueEditor
              path={parsedPath}
              label={imageSlot || leafKey}
              value={leafValue ?? ""}
              canWrite={canWrite}
              onChange={onChangePath}
              onNotice={onNotice}
            />
            {imageSlot && IMAGE_DEFAULTS[imageSlot] && canWrite && (
              <button
                type="button"
                className="eq-btn-secondary w-full px-3 py-1.5 text-xs"
                onClick={() => onChangePath(parsedPath, IMAGE_DEFAULTS[imageSlot])}
              >
                Reset to default asset
              </button>
            )}
            {canReadSettings && mediaFiles.length > 0 && canWrite && (
              <div className="space-y-2 border-t border-[var(--eq-border)] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="eq-label opacity-70">Pick from Google Drive</p>
                  {imageSlot !== "heroVideo" && (
                    <div className="inline-flex rounded-md border border-[var(--eq-border)] p-0.5 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setDriveClickMode("append")}
                        className={`rounded px-1.5 py-0.5 font-medium ${
                          driveClickMode === "append"
                            ? "bg-[var(--eq-accent)] text-white"
                            : "opacity-70 hover:opacity-100"
                        }`}
                      >
                        + Add slide
                      </button>
                      <button
                        type="button"
                        onClick={() => setDriveClickMode("replace")}
                        className={`rounded px-1.5 py-0.5 font-medium ${
                          driveClickMode === "replace"
                            ? "bg-[var(--eq-accent)] text-white"
                            : "opacity-70 hover:opacity-100"
                        }`}
                      >
                        Replace
                      </button>
                    </div>
                  )}
                </div>
                <div className="grid max-h-40 grid-cols-3 gap-1.5 overflow-y-auto">
                  {mediaFiles.slice(0, 12).map((file) => {
                    const url = `/api/public/media/${file.id}`;
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => {
                          if (imageSlot !== "heroVideo" && driveClickMode === "append") {
                            onChangePath(parsedPath, appendImageSlide(leafValue, url));
                            onNotice(`Added slide to ${imageSlot || "image"} gallery.`);
                          } else {
                            onChangePath(parsedPath, url);
                            onNotice(`Updated ${imageSlot || "image"} in preview.`);
                          }
                        }}
                        className="group relative overflow-hidden rounded-lg border border-[var(--eq-border)] hover:border-[var(--eq-accent)]"
                        title={`${driveClickMode === "append" && imageSlot !== "heroVideo" ? "Add slide: " : "Replace with: "}${file.name}`}
                      >
                        <img
                          src={resolveSiteMediaUrl(url)}
                          alt={file.name}
                          className="h-14 w-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : contextValue && typeof contextValue === "object" && !Array.isArray(contextValue) ? (
          <div className="space-y-3">
            {Object.entries(contextValue)
              .filter(
                ([k, v]) =>
                  typeof v === "string" &&
                  k !== "id" &&
                  k !== "slug" &&
                  k !== "accent" &&
                  k !== "accentHex" &&
                  k !== "status"
              )
              .map(([key, val]) => {
                const fieldPath = [...parsedContext, key];
                const strVal = String(val ?? "");
                const isSelectedField = key === leafKey;
                const isLong = strVal.length > 72 || strVal.includes("\n") || key === "answer" || key === "description" || key === "summary";
                const fieldMeta = describeFieldKey(key);
                return (
                  <div key={key} className="space-y-1">
                    <label
                      htmlFor={`insp-${key}`}
                      className={`eq-label flex items-center justify-between ${isSelectedField ? "text-[var(--eq-accent)]" : "opacity-80"}`}
                    >
                      <span>{fieldMeta.title}</span>
                      {isSelectedField && <span className="text-[10px]">Selected on page</span>}
                    </label>
                    {fieldMeta.hint && (
                      <p className="text-[10px] leading-snug opacity-65">{fieldMeta.hint}</p>
                    )}
                    <StableTextEditor
                      key={`${key}-${isLong}`}
                      id={`insp-${key}`}
                      value={strVal}
                      disabled={!canWrite}
                      onChange={(next) => onChangePath(fieldPath, next)}
                      className={`eq-input w-full ${isSelectedField ? "ring-2 ring-[var(--eq-accent)]" : ""}`}
                    />
                    {key !== "href" && (
                      <ColorizeControl
                        fieldId={`insp-${key}`}
                        value={strVal}
                        disabled={!canWrite}
                        onChange={(next) => onChangePath(fieldPath, next)}
                      />
                    )}
                  </div>
                );
              })}
          </div>
        ) : (
          <div className="space-y-2">
            <label htmlFor="insp-primary-text" className="eq-label text-[var(--eq-accent)]">
              {pathGuide.fieldTitle}
            </label>
            {typeof leafValue === "string" ? (
              <StableTextEditor
                key={selection.path}
                id="insp-primary-text"
                value={leafValue}
                disabled={!canWrite}
                onChange={(next) => onChangePath(parsedPath, next)}
                className="eq-input w-full ring-2 ring-[var(--eq-accent)]"
                rows={4}
                multilineThreshold={75}
              />
            ) : (
              <div className="rounded-lg border border-dashed border-[var(--eq-border)] p-3 text-xs opacity-70">
                <p>Item was removed or modified. Select another element or edit it in the section form.</p>
                <button
                  type="button"
                  className="eq-btn-secondary mt-2 px-2.5 py-1.5 text-[11px]"
                  onClick={() => onJumpToSection(selection.section, selection.path)}
                >
                  Open in section editor
                </button>
              </div>
            )}
            {typeof leafValue === "string" && (
              <ColorizeControl
                fieldId="insp-primary-text"
                value={leafValue}
                disabled={!canWrite}
                onChange={(next) => onChangePath(parsedPath, next)}
              />
            )}
            {(selection.path === "ui.canvasSections.retreatCaption" ||
              selection.path === "ui.canvasSections.retreatTag") && (
              <button
                type="button"
                className="eq-btn-secondary w-full px-3 py-1.5 text-xs"
                onClick={() => onSelectPath("images.canvasRetreat", "")}
              >
                Manage per-image slide names &amp; gallery →
              </button>
            )}
          </div>
        )}

        {canWrite && (
          <div className="space-y-2 border-t border-[var(--eq-border)] pt-3">
            <p className="eq-label opacity-65">Element Actions</p>
            <div className="flex flex-wrap gap-1.5">
              {!isImage && typeof leafValue === "string" && leafValue !== "" && (
                <button
                  type="button"
                  className="eq-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                  onClick={() => onChangePath(parsedPath, "")}
                >
                  <Eraser className="h-3 w-3" />
                  Clear text
                </button>
              )}

              {hasArrayControls && (
                <>
                  <button
                    type="button"
                    className="eq-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                    onClick={() => {
                      onAddItemAfter(arrayHostPath, arrayItemIndex);
                      const nextPath = [...arrayHostPath, arrayItemIndex + 1].join(".");
                      onSelectPath(
                        parsedContext.length ? `${nextPath}.${leafKey}` : nextPath,
                        parsedContext.length ? nextPath : ""
                      );
                    }}
                  >
                    <Plus className="h-3 w-3" />
                    Add item
                  </button>
                  <button
                    type="button"
                    disabled={arrayItemIndex === 0}
                    className="eq-btn-secondary inline-flex items-center gap-1 px-2 py-1.5 text-xs disabled:opacity-40"
                    onClick={() => onMoveItem(arrayHostPath, arrayItemIndex, -1)}
                    title="Move up"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={arrayItemIndex >= hostArray.length - 1}
                    className="eq-btn-secondary inline-flex items-center gap-1 px-2 py-1.5 text-xs disabled:opacity-40"
                    onClick={() => onMoveItem(arrayHostPath, arrayItemIndex, 1)}
                    title="Move down"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={hostArray.length <= 1}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-500 hover:bg-red-500/18 disabled:opacity-40"
                    onClick={() => {
                      onDeleteItem(arrayHostPath, arrayItemIndex);
                      onClearSelection();
                      onNotice("Item deleted from preview draft. Click Save & publish to persist.");
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete item
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--eq-border)] pt-3">
        <button
          type="button"
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--eq-accent)] hover:underline"
          onClick={() => onJumpToSection(selection.section, selection.path)}
        >
          <ExternalLink className="h-3 w-3" />
          Open in All Content tab
        </button>
        <button
          type="button"
          disabled={!canWrite || busy}
          onClick={onSave}
          className="eq-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
          Save &amp; publish
        </button>
      </div>
    </div>
  );
}

const COLOR_PRESETS = ["#101B33", "#244F91", "#087F82", "#FFCA20", "#E11D48", "#16A34A", "#7C3AED", "#FFFFFF"];

function hasColorTokens(text: string): boolean {
  return /\{c:#[0-9a-fA-F]{3,8}\}/.test(text);
}

function stripColorTokens(text: string): string {
  return text.replace(/\{c:#[0-9a-fA-F]{3,8}\}|\{\/c\}/g, "");
}

function flattenConfig(
  value: SiteBuilderValue | undefined,
  path: Path = [],
  out: Array<{ path: string; value: string }> = []
): Array<{ path: string; value: string }> {
  if (value === null || value === undefined) return out;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    if (path.length > 0) out.push({ path: path.join("."), value: String(value) });
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      flattenConfig(item as SiteBuilderValue, [...path, index], out)
    );
    return out;
  }
  for (const [key, child] of Object.entries(value)) {
    flattenConfig(child as SiteBuilderValue, [...path, key], out);
  }
  return out;
}

function csvEscape(raw: string): string {
  return `"${String(raw).replace(/"/g, '""')}"`;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function ColorizeControl({
  fieldId,
  value,
  disabled,
  onChange,
}: {
  fieldId: string;
  value: string;
  disabled?: boolean;
  onChange: (next: string) => void;
}) {
  const [color, setColor] = useState("#FFCA20");
  const apply = () => {
    if (disabled) return;
    const el = typeof document !== "undefined"
      ? (document.getElementById(fieldId) as HTMLInputElement | HTMLTextAreaElement | null)
      : null;
    const start = el?.selectionStart ?? 0;
    const end = el?.selectionEnd ?? 0;
    if (el && end > start) {
      onChange(value.slice(0, start) + `{c:${color}}` + value.slice(start, end) + "{/c}" + value.slice(end));
      return;
    }
    if (!hasColorTokens(value)) onChange(`{c:${color}}${value}{/c}`);
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-dashed border-[var(--eq-border)] px-2 py-1.5">
      <span className="text-[10px] font-semibold uppercase tracking-wide opacity-60">Color</span>
      {COLOR_PRESETS.map((preset) => (
        <button
          key={preset}
          type="button"
          title={preset}
          aria-label={`Use ${preset}`}
          className={`h-4 w-4 rounded-full border ${color === preset ? "ring-2 ring-[var(--eq-accent)]" : ""}`}
          style={{ backgroundColor: preset }}
          onClick={() => setColor(preset)}
        />
      ))}
      <input
        type="color"
        aria-label="Custom color"
        className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
        value={color}
        onChange={(event) => setColor(event.target.value)}
      />
      <button
        type="button"
        className="eq-btn-secondary px-2 py-1 text-[10px]"
        disabled={disabled}
        onClick={apply}
        title="Select a word in the text first to color only that word"
      >
        Apply
      </button>
      <button
        type="button"
        className="eq-btn-secondary px-2 py-1 text-[10px]"
        disabled={disabled || !hasColorTokens(value)}
        onClick={() => onChange(stripColorTokens(value))}
      >
        Clear
      </button>
      <span className="text-[10px] opacity-50">select a word to color only it</span>
    </div>
  );
}

function StableTextEditor({
  id,
  value,
  disabled,
  onChange,
  className,
  rows = 3,
  multilineThreshold = 90,
}: {
  id: string;
  value: string;
  disabled?: boolean;
  onChange: (next: string) => void;
  className?: string;
  rows?: number;
  multilineThreshold?: number;
}) {
  const [multiline] = useState(
    () => value.length > multilineThreshold || value.includes("\n")
  );
  if (multiline) {
    return (
      <textarea
        id={id}
        rows={rows}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={className}
      />
    );
  }
  return (
    <input
      id={id}
      type="text"
      disabled={disabled}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={className}
    />
  );
}

function AddFieldRow({
  existingKeys,
  onAdd,
}: {
  existingKeys: string[];
  onAdd: (key: string, value: string) => void;
}) {
  const [key, setKey] = useState("");
  const [val, setVal] = useState("");
  const trimmed = key.trim();
  const duplicate = existingKeys.includes(trimmed);
  const add = () => {
    if (!trimmed || duplicate) return;
    onAdd(trimmed, val);
    setKey("");
    setVal("");
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-dashed border-[var(--eq-border)] px-2 py-1.5">
      <span className="text-[10px] font-semibold uppercase tracking-wide opacity-60">Add text</span>
      <input
        className="eq-input w-36 text-xs"
        placeholder="field name"
        value={key}
        onChange={(event) => setKey(event.target.value)}
      />
      <input
        className="eq-input min-w-0 flex-1 text-xs"
        placeholder="text value"
        value={val}
        onChange={(event) => setVal(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") add();
        }}
      />
      <button
        type="button"
        className="eq-btn-secondary px-2 py-1 text-[10px]"
        disabled={!trimmed || duplicate}
        onClick={add}
      >
        <Plus className="mr-1 inline h-3 w-3" />
        Add
      </button>
      {duplicate && <span className="text-[10px] text-red-500">Field already exists.</span>}
    </div>
  );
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
  mediaHint?: boolean;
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
  const [syncingCount, setSyncingCount] = useState(0);
  const [error, setError] = useState("");
  const [drivePickerState, setDrivePickerState] = useState<
    { mode: "single"; index: number } | { mode: "multiple" } | null
  >(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetIdxRef = useRef<number>(0);
  const multiInputRef = useRef<HTMLInputElement>(null);
  const slides = normalizeImageSlides(value);
  const firstValue = slides[0]?.url ?? "";
  const isVideo = /\.(mp4|webm|mov|ogv)(?:$|\?)/i.test(firstValue) || /video/i.test(label);
  const supportsSlideCaption =
    !isVideo && !["logo", "logoSmall", "ogDefault", "heroPoster"].includes(label);
  const activeCount = slides.filter((s) => s.url.trim()).length;

  const commitSlides = (nextSlides: EditableSlide[]) => {
    if (nextSlides.length === 0) {
      onChange(path, "");
      return;
    }
    if (nextSlides.length === 1) {
      onChange(path, serializeSlide(nextSlides[0]));
      return;
    }
    onChange(path, nextSlides.map(serializeSlide));
  };

  const enqueueSiteBuilderImage = (file: File, blobUrl: string) => {
    setSyncingCount((c) => c + 1);
    void (async () => {
      try {
        const result = await adminActions.uploadSiteBuilderMedia(file);
        if (!result.ok || !result.mediaUrl) {
          setError(result.error || `Upload failed for ${file.name}`);
          onNotice(result.error || `Upload failed for ${file.name}`);
          window.dispatchEvent(
            new CustomEvent(SB_MEDIA_RESOLVED_EVENT, {
              detail: { blobUrl, finalUrl: "" },
            })
          );
          return;
        }
        window.dispatchEvent(
          new CustomEvent(SB_MEDIA_RESOLVED_EVENT, {
            detail: { blobUrl, finalUrl: result.mediaUrl },
          })
        );
      } finally {
        setSyncingCount((c) => Math.max(0, c - 1));
        setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
      }
    })();
  };

  const handleUploadSingle = async (file: File | undefined, targetIndex = 0) => {
    if (!file) return;
    setError("");
    if (isVideo) {
      setBusy(true);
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
      return;
    }

    const blobUrl = URL.createObjectURL(file);
    const next = [...slides];
    next[targetIndex] = { ...next[targetIndex], url: blobUrl };
    commitSlides(next);
    enqueueSiteBuilderImage(file, blobUrl);
  };

  const handleUploadMultiple = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError("");
    const files = Array.from(fileList);
    const optimisticSlides: EditableSlide[] = [];
    const jobs: Array<{ file: File; blobUrl: string }> = [];

    for (const file of files) {
      const blobUrl = URL.createObjectURL(file);
      optimisticSlides.push({ url: blobUrl, title: "", tag: "" });
      jobs.push({ file, blobUrl });
    }

    const base = slides.filter((s) => s.url.trim());
    commitSlides([...base, ...optimisticSlides]);
    onNotice(
      optimisticSlides.length === 1
        ? "Added 1 photo slide (syncing to Google Drive in background)."
        : `Added ${optimisticSlides.length} photo slides (syncing to Google Drive in background).`
    );

    for (const job of jobs) {
      enqueueSiteBuilderImage(job.file, job.blobUrl);
    }
  };

  if (isVideo) {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {firstValue && (
            <video
              src={resolveSiteMediaUrl(firstValue)}
              muted
              playsInline
              className="h-16 w-24 rounded-lg border border-[var(--eq-border)] object-cover"
            />
          )}
          <button
            type="button"
            disabled={!canWrite || busy}
            onClick={() => setDrivePickerState({ mode: "single", index: 0 })}
            className={`eq-btn-secondary inline-flex cursor-pointer items-center gap-2 px-3 py-2 text-xs ${
              !canWrite ? "pointer-events-none opacity-50" : ""
            }`}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            Upload video
          </button>
          <input
            ref={videoInputRef}
            type="file"
            hidden
            accept="video/mp4,video/webm,video/quicktime,video/ogg"
            disabled={!canWrite || busy}
            onChange={(event) => {
              void handleUploadSingle(event.target.files?.[0], 0);
              event.target.value = "";
            }}
          />
        </div>
        <input
          id={fieldId}
          className={`eq-input w-full${highlight}`}
          value={firstValue}
          disabled={!canWrite}
          placeholder="/hero.mp4 or /api/public/media/…"
          onChange={(event) => onChange(path, event.target.value)}
        />
        {error && <p className="text-xs text-red-500">{error}</p>}
        <DriveMediaPickerModal
          open={drivePickerState !== null}
          title="Choose Video from Google Drive"
          multiple={false}
          mediaKind="video"
          onClose={() => setDrivePickerState(null)}
          onSelectExisting={(items) => {
            if (items[0]) onChange(path, items[0].proxyUrl);
          }}
          onUploadFromComputer={() => videoInputRef.current?.click()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {activeCount > 1 && (
        <div className="flex items-center justify-between rounded-lg border border-[var(--eq-accent)]/30 bg-[var(--eq-accent-soft)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--eq-accent)]">
          <span>Auto-slides every 2.6s</span>
          <span>{activeCount} photos</span>
        </div>
      )}

      <div className="space-y-2">
        {slides.map((slide, index) => (
          <div
            key={index}
            className="space-y-2 rounded-lg border border-[var(--eq-border)] bg-[var(--eq-surface-muted)] p-2.5"
          >
            <div className="flex items-start gap-2">
              {slide.url.trim() ? (
                <img
                  src={resolveSiteMediaUrl(slide.url.trim())}
                  alt={slide.title || `${label} slide ${index + 1}`}
                  className="h-12 w-16 shrink-0 rounded border border-[var(--eq-border)] object-cover"
                />
              ) : (
                <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded border border-dashed border-[var(--eq-border)] opacity-50">
                  <ImageIcon className="h-4 w-4" />
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-semibold opacity-75">
                    {slides.length > 1 ? `Slide #${index + 1}` : "Image"}
                  </span>
                  {canWrite && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!canWrite || busy}
                        onClick={() => {
                          replaceTargetIdxRef.current = index;
                          setDrivePickerState({ mode: "single", index });
                        }}
                        className={`eq-btn-secondary inline-flex cursor-pointer items-center gap-1 px-2 py-1 text-[10px] ${
                          busy ? "pointer-events-none opacity-50" : ""
                        }`}
                        title="Replace this slide image"
                      >
                        <Upload className="h-3 w-3" />
                        Replace
                      </button>
                      {slides.length > 1 && (
                        <>
                          <button
                            type="button"
                            className="eq-btn-secondary p-1"
                            title="Move up"
                            disabled={index === 0}
                            onClick={() => {
                              const next = [...slides];
                              [next[index - 1], next[index]] = [next[index], next[index - 1]];
                              commitSlides(next);
                            }}
                          >
                            <ChevronUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            className="eq-btn-secondary p-1"
                            title="Move down"
                            disabled={index === slides.length - 1}
                            onClick={() => {
                              const next = [...slides];
                              [next[index], next[index + 1]] = [next[index + 1], next[index]];
                              commitSlides(next);
                            }}
                          >
                            <ChevronDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            className="eq-btn-secondary p-1 text-red-500"
                            title="Remove slide"
                            onClick={() => {
                              const next = slides.filter((_, idx) => idx !== index);
                              commitSlides(next);
                            }}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
                <input
                  id={index === 0 ? fieldId : undefined}
                  className={`eq-input w-full text-xs${index === 0 ? highlight : ""}`}
                  value={slide.url}
                  disabled={!canWrite}
                  placeholder="/images/… or /api/public/media/…"
                  onChange={(event) => {
                    const next = [...slides];
                    next[index] = { ...next[index], url: event.target.value };
                    commitSlides(next);
                  }}
                />
              </div>
            </div>

            {supportsSlideCaption && (
              <div className="space-y-1.5 border-t border-[var(--eq-border)]/70 pt-2">
                <div>
                  <label className="mb-0.5 block text-[10px] font-medium opacity-75">
                    Image Name (shown below image card)
                  </label>
                  <input
                    className="eq-input w-full text-xs"
                    value={slide.title}
                    disabled={!canWrite}
                    placeholder="Enter name for this image (e.g. Jungle Safari Retreat)"
                    onChange={(event) => {
                      const next = [...slides];
                      next[index] = { ...next[index], title: event.target.value };
                      commitSlides(next);
                    }}
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-medium opacity-65">
                    Right Tag / Subtitle (optional)
                  </label>
                  <input
                    className="eq-input w-full text-xs"
                    value={slide.tag}
                    disabled={!canWrite}
                    placeholder="Optional right-side label (e.g. Curated environments)"
                    onChange={(event) => {
                      const next = [...slides];
                      next[index] = { ...next[index], tag: event.target.value };
                      commitSlides(next);
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {syncingCount > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200">
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>Syncing {syncingCount} photo(s) to Google Drive in background...</span>
        </div>
      )}

      {canWrite && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canWrite}
            onClick={() => setDrivePickerState({ mode: "multiple" })}
            className="eq-btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload photo(s)
          </button>
          <input
            ref={replaceInputRef}
            type="file"
            hidden
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            disabled={!canWrite || busy}
            onChange={(event) => {
              void handleUploadSingle(event.target.files?.[0], replaceTargetIdxRef.current);
              event.target.value = "";
            }}
          />
          <input
            ref={multiInputRef}
            type="file"
            hidden
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            disabled={!canWrite}
            onChange={(event) => {
              handleUploadMultiple(event.target.files);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            className="eq-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
            onClick={() => commitSlides([...slides, { url: "", title: "", tag: "" }])}
          >
            <Plus className="h-3.5 w-3.5" />
            Add slide URL
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 text-[11px] opacity-70">
        <ImageIcon className="h-3.5 w-3.5" />
        Add 2+ photos to auto-slide every 2.6s; each image updates its name below automatically.
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}

      <DriveMediaPickerModal
        open={drivePickerState !== null}
        title={
          drivePickerState?.mode === "single"
            ? "Choose Replacement Photo from Google Drive"
            : "Choose Photo(s) from Google Drive"
        }
        multiple={drivePickerState?.mode === "multiple"}
        mediaKind="image"
        onClose={() => setDrivePickerState(null)}
        onSelectExisting={(items) => {
          if (!items.length || !drivePickerState) return;
          if (drivePickerState.mode === "single") {
            const next = [...slides];
            next[drivePickerState.index] = {
              ...next[drivePickerState.index],
              url: items[0].proxyUrl,
            };
            commitSlides(next);
            onNotice("Selected photo from Google Drive.");
          } else {
            const base = slides.filter((s) => s.url.trim());
            const added = items.map((item) => ({ url: item.proxyUrl, title: "", tag: "" }));
            commitSlides([...base, ...added]);
            onNotice(`Added ${added.length} photo(s) from Google Drive.`);
          }
        }}
        onUploadFromComputer={() => {
          if (drivePickerState?.mode === "single") {
            replaceInputRef.current?.click();
          } else {
            multiInputRef.current?.click();
          }
        }}
      />
    </div>
  );
}

function ValueEditor(props: EditorProps) {
  const { path, label, value, canWrite, onChange, onNotice, depth = 0, revealPath, focusToken, mediaHint } = props;
  const fieldGuide = describePath(path);
  const keyMeta = describeFieldKey(label);
  const displayLabel = depth === 0 ? (SECTION_GUIDE[label]?.title ?? keyMeta.title) : keyMeta.title;
  const displayHint =
    fieldGuide.description && depth <= 2
      ? fieldGuide.description
      : keyMeta.hint;
  const [expanded, setExpanded] = useState(depth < 2);
  const [prevRevealKey, setPrevRevealKey] = useState("");
  const [multilineByValue] = useState(
    () => typeof value === "string" && (value.length > 90 || value.includes("\n"))
  );
  const currentPath = pathLabel(path);
  const fieldId = `sb-${currentPath.replace(/[^a-zA-Z0-9]/g, "-")}`;
  const isOnRevealPath = Boolean(revealPath && (revealPath === currentPath || revealPath.startsWith(`${currentPath}.`)));
  const isFocusedField = revealPath === currentPath;
  const revealKey = isOnRevealPath ? `${focusToken ?? 0}:${revealPath ?? ""}` : "";

  if (revealKey && revealKey !== prevRevealKey) {
    setPrevRevealKey(revealKey);
    if (!expanded) setExpanded(true);
  }

  useEffect(() => {
    if (!isFocusedField || !focusToken) return;
    const fieldId = `sb-${currentPath.replace(/[^a-zA-Z0-9]/g, "-")}`;
    const el = document.getElementById(fieldId);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.focus({ preventScroll: true });
  }, [isFocusedField, focusToken, currentPath]);

  const mediaArrayField =
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => isMediaEntry(item));
  const mediaObjectField =
    Boolean(value && typeof value === "object" && !Array.isArray(value) && isMediaEntry(value));
  const mediaField =
    isImageField(label) ||
    path[path.length - 1] === "images" ||
    (path[0] === "images" && path.length === 2) ||
    looksLikeMediaUrl(value) ||
    mediaObjectField ||
    mediaArrayField ||
    Boolean(mediaHint);
  if (mediaField) {
    return (
      <div className="space-y-1.5">
        <span className="eq-label">{displayLabel}</span>
        {displayHint && <p className="text-[11px] opacity-65">{displayHint}</p>}
        <ImageValueEditor {...props} fieldId={`sb-${currentPath.replace(/[^a-zA-Z0-9]/g, "-")}`} highlight={isFocusedField ? " ring-2 ring-[#FFCA20]" : ""} />
      </div>
    );
  }

  if (Array.isArray(value)) {
    const allStrings = value.every((item) => typeof item === "string");
    const allMedia =
      allStrings && value.length > 0 && value.every((item) => looksLikeMediaUrl(item));
    return (
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="eq-label">
              {displayLabel} <span className="opacity-60">({value.length})</span>
            </span>
            {displayHint && <p className="mt-0.5 text-[11px] opacity-65">{displayHint}</p>}
          </div>
          {canWrite && (
            <button
              type="button"
              className="eq-btn-secondary px-2.5 py-1.5 text-[11px]"
              onClick={() =>
                onChange(
                  path,
                  [...value, value.every((item) => typeof item === "string") ? "" : fallbackFor(value[0])]
                )
              }
            >
              <Plus className="mr-1 inline h-3 w-3" />
              {value.every((item) => typeof item === "string") ? "Add line" : "Add item"}
            </button>
          )}
        </div>
        {allStrings && !allMedia ? (
          <>
            <textarea
              id={fieldId}
              className="eq-input min-h-24 w-full font-mono text-xs"
              value={value.join("\n")}
              disabled={!canWrite}
              onChange={(event) =>
                onChange(
                  path,
                  event.target.value.split("\n")
                )
              }
            />
            <ColorizeControl
              fieldId={fieldId}
              value={value.join("\n")}
              disabled={!canWrite}
              onChange={(next) =>
                onChange(path, next.split("\n"))
              }
            />
          </>
        ) : (
          <div className="space-y-3">
            {value.map((item, index) => {
              const itemSummary =
                item && typeof item === "object" && !Array.isArray(item)
                  ? String(
                      (item as Record<string, SiteBuilderValue>).title ??
                        (item as Record<string, SiteBuilderValue>).label ??
                        (item as Record<string, SiteBuilderValue>).step ??
                        (item as Record<string, SiteBuilderValue>).question ??
                        ""
                    ).trim()
                  : "";
              return (
                <div
                  key={index}
                  className="rounded-xl border border-[var(--eq-border)] bg-[var(--eq-surface-muted)] p-3"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold opacity-80">
                      #{index + 1}
                      {itemSummary ? ` · ${itemSummary.slice(0, 42)}${itemSummary.length > 42 ? "…" : ""}` : ""}
                    </span>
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
                  label={`${displayLabel} item ${index + 1}`}
                  value={item}
                  canWrite={canWrite}
                  onChange={onChange}
                  onNotice={onNotice}
                  depth={depth + 1}
                  revealPath={revealPath}
                  focusToken={focusToken}
                  mediaHint={allMedia}
                />
              </div>
              );
            })}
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
          className="flex w-full items-center justify-between gap-2 rounded-lg bg-[var(--eq-surface-muted)] px-3 py-2 text-left"
          onClick={() => setExpanded((prev) => !prev)}
        >
          <div className="min-w-0">
            <span className="eq-label block">{displayLabel}</span>
            {displayHint && (
              <span className="mt-0.5 block truncate text-[11px] opacity-65">{displayHint}</span>
            )}
          </div>
          <span className="shrink-0 text-xs opacity-60">{expanded ? "Hide" : `Show ${entries.length} fields`}</span>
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
            {canWrite && (
              <div className="md:col-span-2">
                <AddFieldRow
                  existingKeys={entries.map(([key]) => key)}
                  onAdd={(key, val) => onChange(path, { ...value, [key]: val })}
                />
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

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
        <span className="eq-label">{displayLabel}</span>
      </label>
    );
  }
  if (typeof value === "number") {
    return (
      <div className="space-y-1.5">
        <label className="eq-label" htmlFor={fieldId}>
          {displayLabel}
        </label>
        {displayHint && <p className="text-[11px] opacity-65">{displayHint}</p>}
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
  const multiline = multilineByValue || /copy|description|answer|summary|statement/i.test(label);
  return (
    <div className="space-y-1.5">
      <label className="eq-label" htmlFor={fieldId}>
        {displayLabel}
      </label>
      {displayHint && <p className="text-[11px] opacity-65">{displayHint}</p>}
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
      {label !== "href" && (
        <ColorizeControl
          fieldId={fieldId}
          value={text}
          disabled={!canWrite}
          onChange={(next) => onChange(path, next)}
        />
      )}
    </div>
  );
}

function resolvePreviewBase(): string {
  const configured = process.env.NEXT_PUBLIC_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (
    typeof window !== "undefined" &&
    /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)
  ) {
    return "http://localhost:3000";
  }
  return "https://www.equation14.com";
}

function sameSiteOrigin(actualOrigin: string, configuredOrigin: string): boolean {
  if (!configuredOrigin) return true;
  if (actualOrigin === configuredOrigin) return true;
  try {
    const a = new URL(actualOrigin);
    const b = new URL(configuredOrigin);
    const stripWww = (host: string) => host.replace(/^www\./i, "").toLowerCase();
    return a.protocol === b.protocol && a.port === b.port && stripWww(a.hostname) === stripWww(b.hostname);
  } catch {
    return false;
  }
}

export default function SiteBuilderPage() {
  const { siteBuilder, seoConfig, dbStatus } = useAdminState();
  const canWrite = usePermission("content:write");
  const canReadSettings = usePermission("settings:read");
  const [draft, setDraft] = useState<SiteBuilderConfig>(() =>
    buildInitialConfig(siteBuilder as SiteBuilderConfig)
  );
  const [snapshot, setSnapshot] = useState(siteBuilder);
  const [isDirty, setIsDirty] = useState(false);
  const [activeSection, setActiveSection] = useState("images");
  const [query, setQuery] = useState("");
  const [focusPath, setFocusPath] = useState<{ path: string; token: number } | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [mediaFiles, setMediaFiles] = useState<
    Array<{ id: string; name: string; mimeType: string; proxyUrl?: string }>
  >([]);
  const [targetSlot, setTargetSlot] = useState("logo");
  const [panelTab, setPanelTab] = useState<"inspector" | "sections">("inspector");
  const [previewEditMode, setPreviewEditMode] = useState(true);
  const [selectedTarget, setSelectedTarget] = useState<PreviewSelection | null>(null);
  const [lastEdit, setLastEdit] = useState<{ path: string; previousValue: SiteBuilderValue } | null>(null);
  const [textOrigins, setTextOrigins] = useState<Record<string, string>>(() => {
    if (typeof window === "undefined") return {};
    try {
      return JSON.parse(window.localStorage.getItem("eq14-sb-text-origins") || "{}") as Record<string, string>;
    } catch {
      return {};
    }
  });
  const rememberTextOrigin = (path: string, originalText: string) => {
    if (!path || !originalText) return;
    setTextOrigins((prev) => {
      if (prev[path] === originalText) return prev;
      const next = { ...prev, [path]: originalText };
      try {
        window.localStorage.setItem("eq14-sb-text-origins", JSON.stringify(next));
      } catch {
        // Storage may be unavailable; keep the in-memory map.
      }
      return next;
    });
  };
  const [previewPath, setPreviewPath] = useState("/");
  const [previewNonce, setPreviewNonce] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const actualPreviewOriginRef = useRef<string>("");
  const previewBase = useMemo(() => resolvePreviewBase(), []);
  const previewOrigin = useMemo(() => {
    try {
      return new URL(previewBase).origin;
    } catch {
      return "";
    }
  }, [previewBase]);
  const previewUrl = `${previewBase}${previewPath}${previewPath.includes("?") ? "&" : "?"}sbEdit=1`;

  if (snapshot !== siteBuilder) {
    setSnapshot(siteBuilder);
    if (!isDirty) {
      setDraft(buildInitialConfig(siteBuilder as SiteBuilderConfig));
    }
  }

  useEffect(() => {
    void adminActions.refresh(true);
  }, []);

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

  useEffect(() => {
    const onResolved = (event: Event) => {
      const detail = (event as CustomEvent<{ blobUrl?: string; finalUrl?: string }>).detail;
      if (!detail?.blobUrl) return;
      const fromUrl = detail.blobUrl;
      const toUrl = detail.finalUrl || "";
      setDraft((prev) => replaceMediaUrlDeep(prev, fromUrl, toUrl) as SiteBuilderConfig);
    };
    window.addEventListener(SB_MEDIA_RESOLVED_EVENT, onResolved);
    return () => window.removeEventListener(SB_MEDIA_RESOLVED_EVENT, onResolved);
  }, []);

  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    const targetOrigin = actualPreviewOriginRef.current;
    if (!win || !targetOrigin) return;
    win.postMessage(
      {
        type: "EQ14_SB_SYNC",
        draft,
        baselineDefaults: siteBuilderDefaults,
        publishedBaseline: siteBuilder,
        lastEdit,
        textOrigins,
        editMode: previewEditMode,
        selectedPath: selectedTarget?.path ?? "",
      },
      targetOrigin
    );
  }, [previewEditMode, draft, selectedTarget, lastEdit, textOrigins, siteBuilder]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (previewOrigin && !sameSiteOrigin(event.origin, previewOrigin)) return;
      actualPreviewOriginRef.current = event.origin;
      const data = event.data as
        | { type?: string; path?: string; contextPath?: string; section?: string; label?: string; kind?: string; originalText?: string }
        | null;
      if (!data?.type) return;

      if (data.type === "EQ14_SB_READY") {
        iframeRef.current?.contentWindow?.postMessage(
          {
            type: "EQ14_SB_SYNC",
            draft,
            baselineDefaults: siteBuilderDefaults,
            publishedBaseline: siteBuilder,
            lastEdit,
            textOrigins,
            editMode: previewEditMode,
            selectedPath: selectedTarget?.path ?? "",
          },
          event.origin
        );
        return;
      }

      if (data.type === "EQ14_SB_SELECT" && data.path) {
        if (data.originalText) rememberTextOrigin(data.path, data.originalText);
        const nextSelection: PreviewSelection = {
          path: data.path,
          contextPath: data.contextPath || "",
          section: data.section || data.path.split(".")[0] || "images",
          label: data.label || data.path,
          kind: data.kind || "text",
        };
        setSelectedTarget(nextSelection);
        setPanelTab("inspector");
        if (nextSelection.section) {
          setActiveSection(nextSelection.section);
        }
        setFocusPath({ path: nextSelection.path, token: Date.now() });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [previewOrigin, draft, previewEditMode, selectedTarget, lastEdit, textOrigins, siteBuilder]);

  const sectionKeys = useMemo(() => {
    const keys = Object.keys(draft).filter((key) => key !== "rebuildWebhookUrl");
    return keys.sort((a, b) => {
      const ai = SECTION_PRIORITY.indexOf(a);
      const bi = SECTION_PRIORITY.indexOf(b);
      return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
    });
  }, [draft]);

  // Keep sections visible while editing: match against the live draft OR the
  // last published snapshot, so changing a value does not remove it from search.
  const visibleSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sectionKeys;
    const published = siteBuilder as SiteBuilderConfig;
    return sectionKeys.filter(
      (key) => sectionMatches(draft[key] ?? "", q) || sectionMatches(published?.[key] ?? "", q)
    );
  }, [draft, siteBuilder, query, sectionKeys]);

  const searchResults = useMemo(() => {
    const q = query.trim();
    if (!q) return [] as { section: string; path: string; value: string }[];
    const published = siteBuilder as SiteBuilderConfig;
    const out: { section: string; path: string; value: string }[] = [];
    const seen = new Set<string>();
    for (const key of sectionKeys) {
      for (const m of collectMatches(draft[key] ?? "", q, [key])) {
        if (seen.has(m.path)) continue;
        seen.add(m.path);
        out.push({ section: key, path: m.path, value: m.value });
        if (out.length >= 40) return out;
      }
      for (const m of collectMatches(published?.[key] ?? "", q, [key])) {
        if (seen.has(m.path)) continue;
        seen.add(m.path);
        out.push({ section: key, path: m.path, value: m.value });
        if (out.length >= 40) return out;
      }
    }
    return out;
  }, [draft, siteBuilder, query, sectionKeys]);

  const currentSection = visibleSections.includes(activeSection)
    ? activeSection
    : visibleSections[0] ?? "images";

  const handleChange = (path: Path, value: SiteBuilderValue) => {
    setIsDirty(true);
    setLastEdit({
      path: path.map(String).join("."),
      previousValue: getAtPath(draft, path) ?? "",
    });
    setDraft((prev) => setAtPath(prev, path, value));
  };

  const handleSave = async () => {
    if (JSON.stringify(draft).includes("blob:")) {
      setNotice("Background Google Drive image upload is still finishing — please wait 2 seconds and click Save again.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const result = await adminActions.saveSiteBuilder(draft);
      if (!result.ok) {
        setNotice(result.error || "Save failed.");
        return;
      }
      setIsDirty(false);
      const webhook =
        (typeof draft.rebuildWebhookUrl === "string" && draft.rebuildWebhookUrl.trim()) ||
        seoConfig?.geo?.rebuildWebhookUrl?.trim() ||
        "";
      if (!webhook) {
        setNotice(
          "Saved & published to Google Sheets. The live website automatically loads your changes."
        );
        return;
      }
      const rebuild = await adminActions.triggerSiteBuilderRebuild();
      setNotice(
        rebuild.ok
          ? "Published to Google Sheets and triggered frontend static rebuild."
          : `Published to Google Sheets (live now). ${rebuild.error || ""}`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRebuild = async () => {
    const webhook =
      (typeof draft.rebuildWebhookUrl === "string" && draft.rebuildWebhookUrl.trim()) ||
      seoConfig?.geo?.rebuildWebhookUrl?.trim() ||
      "";
    if (!webhook) {
      setNotice("No rebuild webhook configured. Add a deploy hook URL in SEO / GEO settings first.");
      return;
    }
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

  const exportCsv = () => {
    const entries = flattenConfig(draft as SiteBuilderValue).filter(
      (entry) => !entry.path.startsWith("rebuildWebhookUrl")
    );
    const csv = ["path,value", ...entries.map((entry) => `${csvEscape(entry.path)},${csvEscape(entry.value)}`)].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `eq14-site-content-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice(`Exported ${entries.length} content fields. Edit in Excel / Google Sheets, then import the CSV back.`);
  };

  const importCsv = async (file: File | undefined) => {
    if (!file) return;
    try {
      const rows = parseCsv(await file.text());
      if (rows.length === 0) {
        setNotice("CSV is empty.");
        return;
      }
      const header = (rows[0] || []).map((cell) => cell.trim().toLowerCase());
      const pathIdx = header.indexOf("path");
      const valueIdx = header.indexOf("value");
      if (pathIdx < 0 || valueIdx < 0) {
        setNotice('CSV needs "path" and "value" columns. Use Export CSV first.');
        return;
      }
      let next: SiteBuilderConfig = cloneValue(draft);
      let applied = 0;
      let skipped = 0;
      for (const row of rows.slice(1)) {
        const rawPath = (row[pathIdx] ?? "").trim();
        if (!rawPath) continue;
        const path = rawPath.split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part));
        const existing = getAtPath(next, path);
        const rawValue = row[valueIdx] ?? "";
        if (typeof existing === "string") {
          if (existing !== rawValue) {
            next = setAtPath(next, path, rawValue);
            applied += 1;
          }
        } else if (typeof existing === "number") {
          const num = Number(rawValue);
          if (Number.isFinite(num) && num !== existing) {
            next = setAtPath(next, path, num);
            applied += 1;
          }
        } else if (typeof existing === "boolean") {
          const bool = rawValue.trim().toLowerCase() === "true";
          if (bool !== existing) {
            next = setAtPath(next, path, bool);
            applied += 1;
          }
        } else {
          skipped += 1;
        }
      }
      setIsDirty(true);
      setDraft(next);
      setNotice(
        `Imported ${applied} changed field(s)${skipped ? `, skipped ${skipped} unknown path(s)` : ""}. Review, then Save & publish.`
      );
    } catch {
      setNotice("Could not read that CSV file.");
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
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eq-label text-[var(--eq-accent)]">Publishing / Full Site Builder</p>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight sm:text-2xl">
            Visual Live Editor
          </h1>
          <p className="mt-1 text-xs opacity-70 sm:text-sm">
            Click any heading, paragraph, link, card, FAQ, or image in the Live Preview to edit or delete it on the side.
            To edit everything in Excel or Google Sheets, use Export CSV, edit the sheet, then Import CSV and Save.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="eq-chip">{dbStatus}</span>
          <button type="button" className="eq-btn-secondary px-3 py-2 text-xs" onClick={exportCsv}>
            <Download className="mr-1.5 inline h-3.5 w-3.5" />
            Export CSV
          </button>
          <label className="eq-btn-secondary inline-flex cursor-pointer items-center px-3 py-2 text-xs">
            <Upload className="mr-1.5 inline h-3.5 w-3.5" />
            Import CSV
            <input
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={(event) => {
                void importCsv(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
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

      <section className="eq-card space-y-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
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
                onClick={() => {
                  setPreviewPath(route.path);
                  setSelectedTarget(null);
                }}
              >
                {route.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                previewEditMode
                  ? "bg-[var(--eq-accent)] text-white"
                  : "eq-btn-secondary"
              }`}
              onClick={() => setPreviewEditMode((v) => !v)}
            >
              {previewEditMode ? (
                <>
                  <MousePointerClick className="h-3.5 w-3.5" />
                  Click-to-Edit ON
                </>
              ) : (
                <>
                  <Navigation className="h-3.5 w-3.5" />
                  Browse Links
                </>
              )}
            </button>
            <button
              type="button"
              className="eq-btn-secondary px-3 py-1.5 text-xs"
              onClick={() => setPreviewNonce((n) => n + 1)}
            >
              <RefreshCw className="mr-1 inline h-3.5 w-3.5" /> Refresh
            </button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
          <iframe
            ref={iframeRef}
            key={`${previewPath}-${previewNonce}`}
            title="Public site preview"
            src={previewUrl}
            className="h-[720px] w-full rounded-xl border border-[var(--eq-border)] bg-white"
          />

          <aside className="flex h-[720px] flex-col overflow-hidden rounded-xl border border-[var(--eq-border)] bg-[var(--eq-surface)]">
            <div className="grid grid-cols-2 gap-1 border-b border-[var(--eq-border)] bg-[var(--eq-surface-muted)] p-1.5">
              <button
                type="button"
                onClick={() => setPanelTab("inspector")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  panelTab === "inspector"
                    ? "bg-[var(--eq-accent)] text-white shadow-xs"
                    : "opacity-75 hover:opacity-100"
                }`}
              >
                Clicked Element
              </button>
              <button
                type="button"
                onClick={() => setPanelTab("sections")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  panelTab === "sections"
                    ? "bg-[var(--eq-accent)] text-white shadow-xs"
                    : "opacity-75 hover:opacity-100"
                }`}
              >
                All Content &amp; Media
              </button>
            </div>

            {panelTab === "inspector" ? (
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                <PreviewInspectorPanel
                  draft={draft}
                  selection={selectedTarget}
                  canWrite={canWrite}
                  canReadSettings={canReadSettings}
                  busy={busy}
                  mediaFiles={mediaFiles}
                  onChangePath={handleChange}
                  onDeleteItem={(arrPath, idx) => {
                    setIsDirty(true);
                    setDraft((prev) => deleteArrayItemAtPath(prev, arrPath, idx));
                  }}
                  onMoveItem={(arrPath, idx, delta) => {
                    setIsDirty(true);
                    setDraft((prev) => moveArrayItemAtPath(prev, arrPath, idx, delta));
                  }}
                  onAddItemAfter={(arrPath, idx) => {
                    setIsDirty(true);
                    setDraft((prev) => addArrayItemAfterPath(prev, arrPath, idx));
                  }}
                  onClearSelection={() => setSelectedTarget(null)}
                  onJumpToSection={(section, path) => {
                    setActiveSection(section);
                    setFocusPath({ path, token: Date.now() });
                    setPanelTab("sections");
                  }}
                  onSave={() => void handleSave()}
                  onNotice={setNotice}
                  onSelectPath={(nextPath, nextContext = "") =>
                    setSelectedTarget((prev) =>
                      prev
                        ? {
                            ...prev,
                            path: nextPath,
                            contextPath: nextContext,
                          }
                        : null
                    )
                  }
                />
              </div>
            ) : (
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
                <input
                  className="eq-input w-full"
                  value={query}
                  placeholder="Search any text, label, or URL..."
                  onChange={(event) => setQuery(event.target.value)}
                />

                {query.trim() && (
                  <div className="max-h-40 overflow-auto rounded-lg border border-[var(--eq-border)] bg-[var(--eq-surface-muted)] p-1">
                    <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide opacity-60">
                      {searchResults.length} matches
                    </p>
                    {searchResults.map((r, i) => {
                      const guide = describePath(parsePathStr(r.path), draft);
                      return (
                        <button
                          key={r.path + i}
                          type="button"
                          className="block w-full rounded px-2 py-1.5 text-left hover:bg-white/60"
                          onClick={() => {
                            setActiveSection(r.section);
                            setFocusPath({ path: r.path, token: Date.now() });
                          }}
                        >
                          <span className="block truncate text-[11px] font-medium">
                            {guide.page} · {guide.sectionTitle}
                          </span>
                          <span className="block truncate text-[10px] opacity-75">
                            {guide.partTitle} — {stripColorTokens(r.value)}
                          </span>
                        </button>
                      );
                    })}
                    {searchResults.length === 0 && (
                      <p className="px-2 py-2 text-[11px] opacity-60">No matches.</p>
                    )}
                  </div>
                )}

                <select
                  aria-label="Choose section to edit"
                  className="eq-input w-full"
                  value={currentSection}
                  onChange={(event) => setActiveSection(event.target.value)}
                >
                  {visibleSections.map((key) => {
                    const meta = SECTION_GUIDE[key];
                    return (
                      <option key={key} value={key}>
                        {meta ? `${meta.title} (${meta.page})` : key.replace(/([A-Z])/g, " $1")}
                      </option>
                    );
                  })}
                </select>

                {SECTION_GUIDE[currentSection] && (
                  <div className="rounded-xl border border-[var(--eq-border)] bg-[var(--eq-surface-muted)] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{SECTION_GUIDE[currentSection].title}</span>
                      <span className="rounded border border-[var(--eq-border)] bg-[var(--eq-surface)] px-2 py-0.5 text-[10px] font-medium">
                        {SECTION_GUIDE[currentSection].page}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed opacity-75">
                      {SECTION_GUIDE[currentSection].description}
                    </p>
                  </div>
                )}

                {currentSection === "images" ? (
                  <div className="space-y-3">
                    {SITE_IMAGE_SLOTS.map((slot) => (
                      <div key={slot.key} className="rounded-xl border border-[var(--eq-border)] p-3">
                        <p className="text-xs font-semibold">{slot.label}</p>
                        <p className="mb-2 text-[11px] opacity-60">{slot.hint}</p>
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

                    {canReadSettings && (
                      <div className="space-y-2 rounded-xl border border-[var(--eq-border)] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold">Drive media library</p>
                          <button
                            type="button"
                            className="eq-btn-secondary px-2 py-1 text-[11px]"
                            onClick={() =>
                              void adminActions.fetchDriveStorage().then((result) => {
                                if (result.ok && result.drive?.files) {
                                  const imgs = result.drive.files.filter((f) =>
                                    f.mimeType.startsWith("image/")
                                  );
                                  setMediaFiles(imgs);
                                  setNotice(`Loaded ${imgs.length} images from Drive.`);
                                } else {
                                  setNotice(result.error || "Could not load Drive media.");
                                }
                              })
                            }
                          >
                            <RefreshCw className="mr-1 inline h-3 w-3" /> Refresh
                          </button>
                        </div>
                        <select
                          className="eq-input w-full"
                          value={targetSlot}
                          onChange={(event) => setTargetSlot(event.target.value)}
                        >
                          {SITE_IMAGE_SLOTS.map((slot) => (
                            <option key={slot.key} value={slot.key}>
                              Assign to: {slot.label}
                            </option>
                          ))}
                        </select>
                        {mediaFiles.length === 0 ? (
                          <p className="text-[11px] opacity-60">
                            No Drive images loaded yet. Press Refresh.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {mediaFiles.map((file) => {
                              const url = `/api/public/media/${file.id}`;
                              return (
                                <div
                                  key={file.id}
                                  className="flex items-center gap-2 rounded-lg border border-[var(--eq-border)] p-1.5"
                                >
                                  <img
                                    src={resolveSiteMediaUrl(url)}
                                    alt={file.name}
                                    className="h-9 w-9 shrink-0 rounded object-cover"
                                  />
                                  <p className="min-w-0 flex-1 truncate text-[11px] font-medium">
                                    {file.name}
                                  </p>
                                  {targetSlot !== "heroVideo" && (
                                    <button
                                      type="button"
                                      className="eq-btn-secondary px-2 py-1 text-[10px]"
                                      disabled={!canWrite}
                                      onClick={() => {
                                        const currentVal = (draft.images as Record<string, SiteBuilderValue>)?.[targetSlot];
                                        handleChange(["images", targetSlot], appendImageSlide(currentVal, url));
                                        setNotice(`Added slide to ${targetSlot}. Save to publish.`);
                                      }}
                                    >
                                      + Slide
                                    </button>
                                  )}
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
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <ValueEditor
                    key={currentSection}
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

                <div className="space-y-2 border-t border-[var(--eq-border)] pt-3">
                  <label className="eq-label" htmlFor="rebuild-webhook">
                    Frontend rebuild webhook
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="rebuild-webhook"
                      className="eq-input min-w-0 flex-1"
                      value={
                        typeof draft.rebuildWebhookUrl === "string"
                          ? draft.rebuildWebhookUrl
                          : ""
                      }
                      disabled={!canWrite}
                      placeholder="https://… rebuild hook"
                      onChange={(event) =>
                        setDraft((prev) => ({
                          ...prev,
                          rebuildWebhookUrl: event.target.value,
                        }))
                      }
                    />
                    {typeof draft.rebuildWebhookUrl === "string" &&
                      draft.rebuildWebhookUrl && (
                        <button
                          type="button"
                          className="eq-btn-secondary px-2.5 py-1.5 text-xs"
                          onClick={() =>
                            void copyUrl(draft.rebuildWebhookUrl as string)
                          }
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      )}
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}
