"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DriveMediaPickerModal, type DriveMediaItem } from "@/components/media/DriveMediaPickerModal";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  Bold,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  FileText,
  GripVertical,
  Highlighter,
  Image as ImageIcon,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Maximize2,
  Minus,
  Newspaper,
  Palette,
  Pencil,
  Plus,
  Quote,
  Redo2,
  RefreshCw,
  RemoveFormatting,
  Save,
  Search,
  Star,
  Strikethrough,
  Trash2,
  Underline,
  Undo2,
  Unlink,
  Upload,
  X,
} from "lucide-react";
import {
  adminActions,
  resolveMediaUrl,
  useAdminState,
  usePermission,
} from "@/lib/adminStore";
import {
  buildFigureHtml,
  extractPlainTextFromHtml,
  markdownToWordHtml,
  normalizeWordHtmlForStorage,
  toPortableMediaUrl,
} from "@/lib/docsRichText";
import { cn } from "@/lib/utils";
import type {
  DocsCategory,
  DocsCoverPosition,
  DocsGalleryImage,
  DocsItem,
  DocsStatus,
} from "@/types/admin";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";

type GalleryLayout = NonNullable<DocsGalleryImage["layout"]>;
type AlignChoice = "left" | "center" | "right" | "full";
type BlockStyleChoice = "p" | "h1" | "h2" | "h3" | "blockquote";

interface ActiveFormatsState {
  block: BlockStyleChoice;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  ul: boolean;
  ol: boolean;
  align: "left" | "center" | "right" | "full";
  linkHref: string;
  linkText: string;
  hasSelection: boolean;
  selectedText: string;
  selectionRect: { top: number; left: number } | null;
}

const DEFAULT_ACTIVE_FORMATS: ActiveFormatsState = {
  block: "p",
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  ul: false,
  ol: false,
  align: "left",
  linkHref: "",
  linkText: "",
  hasSelection: false,
  selectedText: "",
  selectionRect: null,
};

interface DocsDraft {
  category: DocsCategory;
  slug: string;
  title: string;
  summary: string;
  content: string;
  author: string;
  tag: string;
  coverImageUrl: string;
  coverPosition: DocsCoverPosition;
  galleryImages: DocsGalleryImage[];
  publishedDate: string;
  status: DocsStatus;
  featured: boolean;
  showInUpdates: boolean;
}

interface DropAnchor {
  element: HTMLElement | null;
  position: "before" | "after";
  lineTop: number;
  align: "left" | "center" | "right";
}

interface UploadQueueJob {
  id: string;
  file: File;
  fileName: string;
  target: "cover" | "body" | "gallery";
  blobUrl: string;
  status: "queued" | "uploading" | "done" | "error";
  error?: string;
  mediaUrl?: string;
}

function createEmptyDraft(defaultCategory: DocsCategory = "Article"): DocsDraft {
  return {
    category: defaultCategory,
    slug: "",
    title: "",
    summary: "",
    content: "<p><br/></p>",
    author:
      defaultCategory === "News"
        ? "EQ14 News Desk"
        : defaultCategory === "Achievement"
          ? "EQ14 Recognition"
          : "EQ14 Editorial Desk",
    tag:
      defaultCategory === "Article"
        ? "Leadership & Strategy"
        : defaultCategory === "Blog"
          ? "Workplace Insights"
          : defaultCategory === "News"
            ? "Company Announcement"
            : defaultCategory === "Achievement"
              ? "Milestone Award"
              : "Live Update",
    coverImageUrl: "",
    coverPosition:
      defaultCategory === "Update" || defaultCategory === "Achievement"
        ? "compact-inline"
        : "top-banner",
    galleryImages: [],
    publishedDate: new Date().toISOString().slice(0, 10),
    status: "Published",
    featured: false,
    showInUpdates: true,
  };
}

const CATEGORIES: Array<"All" | DocsCategory> = [
  "All",
  "Article",
  "Blog",
  "News",
  "Achievement",
  "Update",
];

const CATEGORY_GUIDE: Record<
  DocsCategory,
  {
    titlePlaceholder: string;
    summaryPlaceholder: string;
    bodyPlaceholder: string;
    authorLabel: string;
  }
> = {
  Article: {
    titlePlaceholder: "Document Title — Click here to type your Article headline...",
    summaryPlaceholder: "Subtitle / Abstract (1–2 sentences shown on cards & search results)...",
    bodyPlaceholder:
      "Start typing like Microsoft Word — add headings, lists, or drop/insert photos anywhere and drag corners to resize...",
    authorLabel: "Author",
  },
  Blog: {
    titlePlaceholder: "Blog Headline — Click here to write your Blog title...",
    summaryPlaceholder: "Short engaging intro hook...",
    bodyPlaceholder:
      "Write your blog story — use Headings for sections, Quotes for key takeaways, and drag/drop photos anywhere on the page...",
    authorLabel: "Author",
  },
  News: {
    titlePlaceholder: "Press / News Headline — Click here to enter title...",
    summaryPlaceholder: "Official press summary (who, what, where, when)...",
    bodyPlaceholder:
      "Write official announcement details, dates, partner highlights, and drop event photos right onto the page...",
    authorLabel: "Press Desk / Source",
  },
  Achievement: {
    titlePlaceholder: "Achievement / Milestone Title — Click here to enter...",
    summaryPlaceholder: "Summary of the award, milestone, or recognition...",
    bodyPlaceholder:
      "Describe the recognition, cohort impact, and upload or drop certificate / ceremony photos...",
    authorLabel: "Recognition / Desk",
  },
  Update: {
    titlePlaceholder: "Update Title — e.g., Today's Workshop Snapshot...",
    summaryPlaceholder: "Optional caption shown on the homepage live Updates ticker...",
    bodyPlaceholder: "Optional additional notes alongside your uploaded photo(s)...",
    authorLabel: "Posted By",
  },
};

const CATEGORY_META: Record<
  DocsCategory,
  { icon: React.ComponentType<{ className?: string }>; badge: string }
> = {
  Article: {
    icon: FileText,
    badge: "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:text-sky-300",
  },
  Blog: {
    icon: BookOpen,
    badge: "bg-teal-500/12 text-teal-700 border-teal-500/25 dark:text-teal-300",
  },
  News: {
    icon: Newspaper,
    badge: "bg-indigo-500/12 text-indigo-700 border-indigo-500/25 dark:text-indigo-300",
  },
  Achievement: {
    icon: Award,
    badge: "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300",
  },
  Update: {
    icon: ImageIcon,
    badge: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:text-emerald-300",
  },
};

const COVER_POSITION_OPTIONS: Array<{
  id: DocsCoverPosition;
  label: string;
  hint: string;
}> = [
  { id: "top-banner", label: "Top Banner", hint: "Banner above title" },
  { id: "hero-wide", label: "Hero Wide", hint: "Tall showcase" },
  { id: "left-split", label: "Left Split", hint: "Photo left of title" },
  { id: "right-split", label: "Right Split", hint: "Photo right of title" },
  { id: "compact-inline", label: "Full Fit", hint: "No crop (Posters)" },
  { id: "none", label: "Hidden", hint: "Text-only header" },
];

const GALLERY_LAYOUT_OPTIONS: Array<{ id: GalleryLayout; label: string }> = [
  { id: "grid", label: "2-Col Grid" },
  { id: "full-width", label: "Full Width" },
];

function createGalleryEntryId(index: number): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `img-${crypto.randomUUID()}`;
  }
  return `img-${index}-${Math.random().toString(36).slice(2, 8)}`;
}

function slugifyTitle(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function clampWidthPct(val: number): number {
  return Math.min(100, Math.max(10, Math.round(Number(val) || 42)));
}

function normalizeLinkHref(rawUrl: string): string {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "";
  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith("/") ||
    /^mailto:/i.test(trimmed) ||
    /^tel:/i.test(trimmed)
  ) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

const INLINE_FORMAT_TAGS = new Set([
  "A",
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "STRIKE",
  "SPAN",
  "FONT",
  "MARK",
]);

function ensureOutsidePlainNode(targetNode: Node | null, editor: HTMLElement): Text | null {
  if (!targetNode) return null;
  let el: HTMLElement | null =
    targetNode.nodeType === Node.TEXT_NODE
      ? targetNode.parentElement
      : (targetNode as HTMLElement);

  let outermostInline: HTMLElement | null = null;
  while (el && el !== editor) {
    if (INLINE_FORMAT_TAGS.has(el.tagName)) {
      outermostInline = el;
    } else if (
      el.tagName === "P" ||
      el.tagName === "DIV" ||
      el.tagName === "H1" ||
      el.tagName === "H2" ||
      el.tagName === "H3" ||
      el.tagName === "BLOCKQUOTE" ||
      el.tagName === "LI"
    ) {
      break;
    }
    el = el.parentElement;
  }

  if (!outermostInline || !outermostInline.parentNode) return null;
  const next = outermostInline.nextSibling;
  if (next && next.nodeType === Node.TEXT_NODE) {
    return next as Text;
  }
  const spacer = document.createTextNode("\u200B");
  outermostInline.parentNode.insertBefore(spacer, next);
  return spacer;
}

function readCommandState(command: string): boolean {
  try {
    return document.queryCommandState(command);
  } catch {
    return false;
  }
}

function PreviewLayoutIcon({ layout }: { layout: DocsCoverPosition }) {
  if (layout === "top-banner" || layout === "hero-wide") {
    return (
      <span className="flex h-6 w-8 shrink-0 flex-col gap-0.5 rounded border border-slate-300 bg-white p-0.5">
        <span
          className={cn(
            "w-full rounded-[2px] bg-sky-500/75",
            layout === "hero-wide" ? "h-3" : "h-2"
          )}
        />
        <span className="h-1 w-4/5 rounded-[1px] bg-slate-300" />
      </span>
    );
  }
  if (layout === "left-split") {
    return (
      <span className="flex h-6 w-8 shrink-0 items-center gap-0.5 rounded border border-slate-300 bg-white p-0.5">
        <span className="h-full w-3.5 rounded-[2px] bg-sky-500/75" />
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="h-1 w-full rounded-[1px] bg-slate-400" />
          <span className="h-1 w-3/4 rounded-[1px] bg-slate-300" />
        </span>
      </span>
    );
  }
  if (layout === "right-split") {
    return (
      <span className="flex h-6 w-8 shrink-0 items-center gap-0.5 rounded border border-slate-300 bg-white p-0.5">
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="h-1 w-full rounded-[1px] bg-slate-400" />
          <span className="h-1 w-3/4 rounded-[1px] bg-slate-300" />
        </span>
        <span className="h-full w-3.5 rounded-[2px] bg-sky-500/75" />
      </span>
    );
  }
  if (layout === "compact-inline") {
    return (
      <span className="flex h-6 w-8 shrink-0 flex-col items-center justify-center rounded border border-slate-300 bg-white p-0.5">
        <span className="h-3.5 w-5 rounded-[2px] border border-sky-500/80 bg-sky-500/30" />
      </span>
    );
  }
  return (
    <span className="flex h-6 w-8 shrink-0 flex-col justify-center gap-0.5 rounded border border-slate-300 bg-white p-0.5">
      <span className="h-1 w-full rounded-[1px] bg-slate-400" />
      <span className="h-1 w-4/5 rounded-[1px] bg-slate-300" />
      <span className="h-1 w-3/5 rounded-[1px] bg-slate-300" />
    </span>
  );
}

async function prepareImagePayload(
  file: File
): Promise<{ fileName: string; mimeType: string; dataBase64: string }> {
  const fallbackRead = () =>
    new Promise<{ fileName: string; mimeType: string; dataBase64: string }>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = typeof reader.result === "string" ? reader.result : "";
        if (!res) reject(new Error("Could not read image file."));
        else {
          resolve({
            fileName: file.name,
            mimeType: file.type || "image/jpeg",
            dataBase64: res,
          });
        }
      };
      reader.onerror = () => reject(new Error("Failed reading image file."));
      reader.readAsDataURL(file);
    });

  if (file.type === "image/gif" || file.size < 250 * 1024) {
    return fallbackRead();
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const maxEdge = 1440;
        const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round((img.width || maxEdge) * scale));
        const height = Math.max(1, Math.round((img.height || maxEdge) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          void fallbackRead().then(resolve);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const targetMime = "image/webp";
        const dataUrl = canvas.toDataURL(targetMime, 0.82);
        const baseName = file.name.replace(/\.[A-Za-z0-9]+$/, "") || "doc-image";
        resolve({
          fileName: `${baseName}.webp`,
          mimeType: targetMime,
          dataBase64: dataUrl,
        });
      } catch {
        void fallbackRead().then(resolve);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      void fallbackRead().then(resolve);
    };
    img.src = objectUrl;
  });
}

export default function DocsManagementPage() {
  const { docs } = useAdminState();
  const canWrite = usePermission("docs:write");

  const [categoryTab, setCategoryTab] = useState<"All" | DocsCategory>("All");
  const [statusFilter, setStatusFilter] = useState<"All" | DocsStatus>("All");
  const [searchQuery, setSearchQuery] = useState("");

  // Word Document Studio state (everything on one page — no slide-over drawers)
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorSessionKey, setEditorSessionKey] = useState(0);
  const [previewMode, setPreviewMode] = useState(false);
  const [previewPanelOpen, setPreviewPanelOpen] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DocsDraft>(() => createEmptyDraft("Article"));
  const [bodyHtmlSnapshot, setBodyHtmlSnapshot] = useState("<p><br/></p>");

  const [uploadQueue, setUploadQueue] = useState<UploadQueueJob[]>([]);
  const [pendingSaveStatus, setPendingSaveStatus] = useState<DocsStatus | null>(null);
  const [savingDoc, setSavingDoc] = useState(false);
  const [editorBanner, setEditorBanner] = useState<{
    tone: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [previewModalUrl, setPreviewModalUrl] = useState<string | null>(null);

  const uploadQueueRef = useRef<UploadQueueJob[]>([]);
  const activeWorkersRef = useRef(0);
  const queueCleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveStatusRef = useRef<DocsStatus | null>(null);
  const submitFnRef = useRef<((overrideStatus?: DocsStatus) => Promise<void>) | null>(null);

  // Selected inline <figure> state + live bounding box overlay for resize & drag handles
  const selectedFigureRef = useRef<HTMLElement | null>(null);
  const draggedFigureRef = useRef<HTMLElement | null>(null);
  const [selectedImageState, setSelectedImageState] = useState<{
    src: string;
    caption: string;
    align: AlignChoice;
    width: number;
  } | null>(null);
  const [selectedRect, setSelectedRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const [resizingLivePct, setResizingLivePct] = useState<number | null>(null);
  const [dropGuide, setDropGuide] = useState<{
    top: number;
    align: "left" | "center" | "right";
  } | null>(null);

  const [showTextColorMenu, setShowTextColorMenu] = useState(false);
  const [showHighlightMenu, setShowHighlightMenu] = useState(false);
  const [activeFormats, setActiveFormats] = useState<ActiveFormatsState>(DEFAULT_ACTIVE_FORMATS);
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState("https://");
  const [linkTextInput, setLinkTextInput] = useState("");
  const [drivePickerTarget, setDrivePickerTarget] = useState<"cover" | "body" | "gallery" | null>(null);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const inlineImgInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const editorFrameRef = useRef<HTMLDivElement>(null);
  const wordEditorRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const activeAnchorRef = useRef<HTMLAnchorElement | null>(null);

  const countsByCategory = useMemo(() => {
    const map: Record<string, number> = { All: docs.length };
    for (const cat of ["Article", "Blog", "News", "Achievement", "Update"]) map[cat] = 0;
    for (const item of docs) {
      map[item.category] = (map[item.category] ?? 0) + 1;
    }
    return map;
  }, [docs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return docs.filter((item) => {
      if (categoryTab !== "All" && item.category !== categoryTab) return false;
      if (statusFilter !== "All" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q)
      );
    });
  }, [docs, categoryTab, statusFilter, searchQuery]);

  const ensureFiguresDraggable = useCallback(() => {
    const editor = wordEditorRef.current;
    if (!editor) return;
    editor.querySelectorAll("figure").forEach((fig) => {
      fig.setAttribute("draggable", "true");
      fig.setAttribute("contenteditable", "false");
      if (!fig.style.width) {
        const w = clampWidthPct(Number(fig.getAttribute("data-width") || "60"));
        fig.style.width = `${fig.getAttribute("data-align") === "full" ? 100 : w}%`;
      }
    });
  }, []);

  const measureSelectedFigureRect = useCallback(() => {
    const fig = selectedFigureRef.current;
    const frame = editorFrameRef.current;
    if (!fig || !frame || !frame.contains(fig)) {
      setSelectedRect(null);
      return;
    }
    const fRect = fig.getBoundingClientRect();
    const cRect = frame.getBoundingClientRect();
    setSelectedRect({
      top: fRect.top - cRect.top,
      left: fRect.left - cRect.left,
      width: fRect.width,
      height: fRect.height,
    });
  }, []);

  const inspectSelectionAndFormats = useCallback(() => {
    const sel = window.getSelection();
    const editor = wordEditorRef.current;
    const frame = editorFrameRef.current;
    if (!sel || !editor || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;

    savedRangeRef.current = range.cloneRange();

    let node: HTMLElement | null =
      range.startContainer.nodeType === Node.TEXT_NODE
        ? range.startContainer.parentElement
        : (range.startContainer as HTMLElement | null);

    let foundBlock: BlockStyleChoice = "p";
    let foundAnchor: HTMLAnchorElement | null = null;

    while (node && node !== editor) {
      const tag = node.tagName.toLowerCase();
      if (!foundAnchor && tag === "a") {
        foundAnchor = node as HTMLAnchorElement;
      }
      if (
        foundBlock === "p" &&
        (tag === "h1" || tag === "h2" || tag === "h3" || tag === "blockquote" || tag === "p")
      ) {
        foundBlock = tag as BlockStyleChoice;
      }
      node = node.parentElement;
    }

    activeAnchorRef.current = foundAnchor;

    const align: "left" | "center" | "right" | "full" = readCommandState("justifyCenter")
      ? "center"
      : readCommandState("justifyRight")
        ? "right"
        : readCommandState("justifyFull")
          ? "full"
          : "left";

    const selectedText = range.toString();
    const hasSelection =
      !range.collapsed && selectedText.trim().length > 0 && !selectedFigureRef.current;

    let selectionRect: { top: number; left: number } | null = null;
    if (hasSelection && frame) {
      const r = range.getBoundingClientRect();
      const frameRect = frame.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        selectionRect = {
          top: r.bottom - frameRect.top + 10,
          left: Math.min(
            Math.max(4, r.left - frameRect.left),
            Math.max(4, frameRect.width - 300)
          ),
        };
      }
    }

    setActiveFormats({
      block: foundBlock,
      bold: readCommandState("bold"),
      italic: readCommandState("italic"),
      underline: readCommandState("underline"),
      strike: readCommandState("strikeThrough"),
      ul: readCommandState("insertUnorderedList"),
      ol: readCommandState("insertOrderedList"),
      align,
      linkHref: foundAnchor?.getAttribute("href") || "",
      linkText: foundAnchor?.textContent || "",
      hasSelection,
      selectedText,
      selectionRect,
    });
  }, []);

  // Hydrate contentEditable canvas ONLY when opening a doc / returning from preview mode
  useEffect(() => {
    if (!editorOpen || previewMode) return;
    const el = wordEditorRef.current;
    if (!el) return;
    if (el.innerHTML !== bodyHtmlSnapshot) {
      el.innerHTML = bodyHtmlSnapshot || "<p><br/></p>";
    }
    ensureFiguresDraggable();
  }, [editorOpen, previewMode, editorSessionKey, bodyHtmlSnapshot, ensureFiguresDraggable]);

  // Sync active tool state & mini toolbar on keyboard/mouse selection changes
  useEffect(() => {
    if (!editorOpen || previewMode) return;
    const handleSelectionChange = () => {
      const editor = wordEditorRef.current;
      const sel = window.getSelection();
      if (!editor || !sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (editor.contains(range.commonAncestorContainer)) {
        inspectSelectionAndFormats();
      }
    };
    document.addEventListener("selectionchange", handleSelectionChange);
    return () => document.removeEventListener("selectionchange", handleSelectionChange);
  }, [editorOpen, previewMode, inspectSelectionAndFormats]);

  // Keep selected image resize frame synced on window resize
  useEffect(() => {
    if (!editorOpen || previewMode) return;
    const onResize = () => measureSelectedFigureRect();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [editorOpen, previewMode, measureSelectedFigureRect]);

  const clearUploadQueueState = useCallback(() => {
    if (queueCleanupTimerRef.current) {
      clearTimeout(queueCleanupTimerRef.current);
      queueCleanupTimerRef.current = null;
    }
    for (const job of uploadQueueRef.current) {
      if (job.blobUrl) URL.revokeObjectURL(job.blobUrl);
    }
    uploadQueueRef.current = [];
    pendingSaveStatusRef.current = null;
    setUploadQueue([]);
    setPendingSaveStatus(null);
    setLinkPopoverOpen(false);
    setShowTextColorMenu(false);
    setShowHighlightMenu(false);
    setActiveFormats(DEFAULT_ACTIVE_FORMATS);
    activeAnchorRef.current = null;
  }, []);

  const openCreate = (initialCategory?: DocsCategory) => {
    clearUploadQueueState();
    const cat = initialCategory || (categoryTab !== "All" ? categoryTab : "Article");
    const empty = createEmptyDraft(cat);
    setEditingId(null);
    setDraft(empty);
    setBodyHtmlSnapshot("<p><br/></p>");
    setSelectedImageState(null);
    setSelectedRect(null);
    selectedFigureRef.current = null;
    draggedFigureRef.current = null;
    setPreviewMode(false);
    setPreviewPanelOpen(true);
    setEditorBanner(null);
    setEditorSessionKey((k) => k + 1);
    setEditorOpen(true);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openEdit = (item: DocsItem) => {
    clearUploadQueueState();
    const initialHtml = markdownToWordHtml(item.content, resolveMediaUrl);
    setEditingId(item.id);
    setDraft({
      category: item.category,
      slug: item.slug,
      title: item.title,
      summary: item.summary,
      content: initialHtml,
      author: item.author,
      tag: item.tag,
      coverImageUrl: item.coverImageUrl,
      coverPosition:
        item.coverPosition || (item.category === "Update" ? "compact-inline" : "top-banner"),
      galleryImages: Array.isArray(item.galleryImages) ? item.galleryImages : [],
      publishedDate: item.publishedDate || new Date().toISOString().slice(0, 10),
      status: item.status,
      featured: item.featured,
      showInUpdates: item.showInUpdates !== false,
    });
    setBodyHtmlSnapshot(initialHtml);
    setSelectedImageState(null);
    setSelectedRect(null);
    selectedFigureRef.current = null;
    draggedFigureRef.current = null;
    setPreviewMode(false);
    setPreviewPanelOpen(true);
    setEditorBanner(null);
    setEditorSessionKey((k) => k + 1);
    setEditorOpen(true);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const syncEditorBody = () => {
    const el = wordEditorRef.current;
    if (!el) return;
    ensureFiguresDraggable();
    const html = el.innerHTML;
    setDraft((prev) => ({ ...prev, content: html }));
    requestAnimationFrame(() => measureSelectedFigureRect());
  };

  const captureSelection = useCallback(() => {
    inspectSelectionAndFormats();
  }, [inspectSelectionAndFormats]);

  const restoreSelection = () => {
    const editor = wordEditorRef.current;
    if (!editor) return;
    editor.focus();
    const sel = window.getSelection();
    if (!sel) return;
    if (savedRangeRef.current && editor.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const execWordCommand = (command: string, value?: string) => {
    if (!canWrite || previewMode) return;
    const editor = wordEditorRef.current;
    if (!editor) return;

    restoreSelection();
    const sel = window.getSelection();
    const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    const wasCollapsed = !range || range.collapsed;

    // If applying Heading/Quote/Paragraph to ONLY a selected slice inside a longer paragraph,
    // split out ONLY that selected portion so surrounding/next text keeps its own format.
    if (
      command === "formatBlock" &&
      value &&
      sel &&
      range &&
      !range.collapsed &&
      ["p", "h1", "h2", "h3", "blockquote"].includes(value.toLowerCase())
    ) {
      let blockEl: HTMLElement | null =
        range.commonAncestorContainer.nodeType === Node.TEXT_NODE
          ? range.commonAncestorContainer.parentElement
          : (range.commonAncestorContainer as HTMLElement | null);

      while (
        blockEl &&
        blockEl !== editor &&
        !["P", "DIV", "H1", "H2", "H3", "BLOCKQUOTE"].includes(blockEl.tagName)
      ) {
        blockEl = blockEl.parentElement;
      }

      if (blockEl && blockEl !== editor && blockEl.parentNode) {
        const beforeRange = document.createRange();
        beforeRange.selectNodeContents(blockEl);
        beforeRange.setEnd(range.startContainer, range.startOffset);

        const afterRange = document.createRange();
        afterRange.selectNodeContents(blockEl);
        afterRange.setStart(range.endContainer, range.endOffset);

        const beforeHasText =
          beforeRange.toString().replace(/\u200B/g, "").trim().length > 0;
        const afterHasText =
          afterRange.toString().replace(/\u200B/g, "").trim().length > 0;

        if (beforeHasText || afterHasText) {
          const afterFrag = afterRange.extractContents();
          const selectedFrag = range.extractContents();
          const targetEl = document.createElement(value.toLowerCase());
          targetEl.appendChild(selectedFrag);

          const parent = blockEl.parentNode;
          if (beforeHasText) {
            parent.insertBefore(targetEl, blockEl.nextSibling);
            if (afterHasText) {
              const afterBlock = document.createElement("p");
              afterBlock.appendChild(afterFrag);
              parent.insertBefore(afterBlock, targetEl.nextSibling);
            }
          } else {
            const afterBlock = document.createElement("p");
            afterBlock.appendChild(afterFrag);
            parent.insertBefore(targetEl, blockEl);
            parent.insertBefore(afterBlock, blockEl);
            blockEl.remove();
          }

          const newRange = document.createRange();
          newRange.selectNodeContents(targetEl);
          sel.removeAllRanges();
          sel.addRange(newRange);

          syncEditorBody();
          inspectSelectionAndFormats();
          return;
        }
      }
    }

    document.execCommand(command, false, value);

    // Isolate inline formatting applied to a selection so typing next stays unformatted
    const inlineCommands = new Set([
      "bold",
      "italic",
      "underline",
      "strikeThrough",
      "foreColor",
      "hiliteColor",
    ]);
    if (!wasCollapsed && inlineCommands.has(command)) {
      const updatedSel = window.getSelection();
      if (updatedSel && updatedSel.rangeCount > 0) {
        const endNode = updatedSel.getRangeAt(0).endContainer;
        ensureOutsidePlainNode(endNode, editor);
      }
    }

    syncEditorBody();
    inspectSelectionAndFormats();
  };

  const openLinkEditor = () => {
    if (!canWrite || previewMode) return;
    inspectSelectionAndFormats();
    const existingAnchor = activeAnchorRef.current;
    if (existingAnchor && wordEditorRef.current?.contains(existingAnchor)) {
      setLinkUrlInput(existingAnchor.getAttribute("href") || "https://");
      setLinkTextInput(existingAnchor.textContent || "");
    } else {
      const selText = savedRangeRef.current ? savedRangeRef.current.toString() : "";
      setLinkTextInput(selText);
      setLinkUrlInput("https://");
    }
    setShowTextColorMenu(false);
    setShowHighlightMenu(false);
    setLinkPopoverOpen(true);
  };

  const applyLinkFromPopover = () => {
    if (!canWrite || previewMode) return;
    const editor = wordEditorRef.current;
    if (!editor) return;

    const normalizedUrl = normalizeLinkHref(linkUrlInput);
    if (!normalizedUrl) {
      setLinkPopoverOpen(false);
      return;
    }

    const label = linkTextInput.trim() || normalizedUrl;
    const existingAnchor = activeAnchorRef.current;

    if (existingAnchor && editor.contains(existingAnchor)) {
      existingAnchor.setAttribute("href", normalizedUrl);
      existingAnchor.setAttribute("target", "_blank");
      existingAnchor.setAttribute("rel", "noopener noreferrer");
      if (linkTextInput.trim()) {
        existingAnchor.textContent = linkTextInput.trim();
      }
      setLinkPopoverOpen(false);
      syncEditorBody();
      inspectSelectionAndFormats();
      return;
    }

    restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const currentSelectedText = range.toString().trim();

      if (!range.collapsed && label === currentSelectedText) {
        document.execCommand("createLink", false, normalizedUrl);
        let createdAnchor: HTMLAnchorElement | null = null;
        editor.querySelectorAll("a").forEach((anchorEl) => {
          if (anchorEl.getAttribute("href") === normalizedUrl) {
            anchorEl.setAttribute("target", "_blank");
            anchorEl.setAttribute("rel", "noopener noreferrer");
            createdAnchor = anchorEl;
          }
        });
        if (createdAnchor) {
          const spacer = ensureOutsidePlainNode(createdAnchor, editor);
          if (spacer) {
            const afterRange = document.createRange();
            afterRange.setStart(spacer, spacer.textContent?.length ?? 0);
            afterRange.collapse(true);
            sel.removeAllRanges();
            sel.addRange(afterRange);
          }
        }
      } else {
        range.deleteContents();
        const anchorNode = document.createElement("a");
        anchorNode.setAttribute("href", normalizedUrl);
        anchorNode.setAttribute("target", "_blank");
        anchorNode.setAttribute("rel", "noopener noreferrer");
        anchorNode.textContent = label;
        range.insertNode(anchorNode);

        const spacer = ensureOutsidePlainNode(anchorNode, editor);
        const afterRange = document.createRange();
        if (spacer) {
          afterRange.setStart(spacer, spacer.textContent?.length ?? 0);
        } else {
          afterRange.setStartAfter(anchorNode);
        }
        afterRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(afterRange);
      }
    }

    setLinkPopoverOpen(false);
    syncEditorBody();
    inspectSelectionAndFormats();
  };

  const removeActiveLink = () => {
    if (!canWrite || previewMode) return;
    const editor = wordEditorRef.current;
    const existingAnchor = activeAnchorRef.current;
    if (editor && existingAnchor && editor.contains(existingAnchor)) {
      const parent = existingAnchor.parentNode;
      if (parent) {
        const frag = document.createDocumentFragment();
        while (existingAnchor.firstChild) {
          frag.appendChild(existingAnchor.firstChild);
        }
        parent.replaceChild(frag, existingAnchor);
      }
    } else {
      restoreSelection();
      document.execCommand("unlink", false);
    }
    activeAnchorRef.current = null;
    setLinkPopoverOpen(false);
    syncEditorBody();
    inspectSelectionAndFormats();
  };

  const insertHtmlAtCursor = (html: string, anchor?: DropAnchor | null) => {
    const editor = wordEditorRef.current;
    if (!editor) {
      const next = `${draft.content}${html}`;
      setBodyHtmlSnapshot(next);
      setDraft((prev) => ({ ...prev, content: next }));
      return;
    }

    if (anchor?.element && editor.contains(anchor.element)) {
      anchor.element.insertAdjacentHTML(
        anchor.position === "before" ? "beforebegin" : "afterend",
        html
      );
      if (editor.lastElementChild?.tagName === "FIGURE") {
        editor.insertAdjacentHTML("beforeend", "<p><br/></p>");
      }
      syncEditorBody();
      const figs = editor.querySelectorAll("figure");
      const lastInserted = figs[figs.length - 1] as HTMLElement | undefined;
      if (lastInserted) {
        selectFigureElement(lastInserted);
      }
      return;
    }

    restoreSelection();
    const inserted = document.execCommand("insertHTML", false, html);
    if (!inserted) {
      editor.insertAdjacentHTML("beforeend", html);
    }
    if (editor.lastElementChild?.tagName === "FIGURE") {
      editor.insertAdjacentHTML("beforeend", "<p><br/></p>");
    }
    syncEditorBody();
    captureSelection();
  };

  const selectFigureElement = (fig: HTMLElement | null) => {
    const editor = wordEditorRef.current;
    if (editor) {
      editor.querySelectorAll("figure.eq-img-selected").forEach((el) => {
        el.classList.remove("eq-img-selected");
      });
    }
    selectedFigureRef.current = fig;
    if (!fig) {
      setSelectedImageState(null);
      setSelectedRect(null);
      return;
    }
    fig.classList.add("eq-img-selected");
    const img = fig.querySelector("img");
    const cap = fig.querySelector("figcaption");
    const alignAttr = fig.getAttribute("data-align");
    const align: AlignChoice =
      alignAttr === "left" || alignAttr === "right" || alignAttr === "full"
        ? alignAttr
        : "center";
    const styleWidth = parseFloat(fig.style.width || "0");
    const rawWidth = Number(fig.getAttribute("data-width") || styleWidth || "60");
    const width = align === "full" ? 100 : clampWidthPct(rawWidth);
    setSelectedImageState({
      src: img?.getAttribute("src") || "",
      caption: cap?.textContent || "",
      align,
      width,
    });
    requestAnimationFrame(() => measureSelectedFigureRect());
  };

  const updateSelectedFigure = (patch: {
    align?: AlignChoice;
    width?: number;
    caption?: string;
  }) => {
    const fig = selectedFigureRef.current;
    if (!fig) return;
    let nextAlign = patch.align ?? selectedImageState?.align ?? "center";
    let nextWidth =
      patch.width !== undefined
        ? clampWidthPct(patch.width)
        : patch.align === "full"
          ? 100
          : patch.align === "left" || patch.align === "right"
            ? selectedImageState?.width === 100
              ? 40
              : selectedImageState?.width ?? 40
            : selectedImageState?.width ?? 60;

    if (patch.width !== undefined && nextWidth < 98 && nextAlign === "full") {
      nextAlign = "center";
    }
    if (patch.align === "full") {
      nextWidth = 100;
    }

    const nextCaption =
      patch.caption !== undefined ? patch.caption : selectedImageState?.caption ?? "";

    fig.setAttribute("data-align", nextAlign);
    fig.setAttribute("data-width", String(nextWidth));
    fig.style.width = `${nextWidth}%`;

    let capEl = fig.querySelector("figcaption");
    if (nextCaption.trim()) {
      if (!capEl) {
        capEl = document.createElement("figcaption");
        fig.appendChild(capEl);
      }
      capEl.textContent = nextCaption;
    } else if (capEl) {
      capEl.remove();
    }

    const imgEl = fig.querySelector("img");
    if (imgEl && nextCaption.trim()) {
      imgEl.setAttribute("alt", nextCaption.trim());
    }

    setSelectedImageState((prev) =>
      prev
        ? {
            ...prev,
            align: nextAlign,
            width: nextWidth,
            caption: nextCaption,
          }
        : null
    );
    syncEditorBody();
  };

  const moveSelectedFigure = (direction: "up" | "down") => {
    const fig = selectedFigureRef.current;
    const editor = wordEditorRef.current;
    if (!fig || !editor || !editor.contains(fig)) return;
    if (direction === "up") {
      const prev = fig.previousElementSibling;
      if (prev && editor.contains(prev)) {
        editor.insertBefore(fig, prev);
      }
    } else {
      const next = fig.nextElementSibling;
      if (next && editor.contains(next)) {
        editor.insertBefore(fig, next.nextElementSibling);
      }
    }
    syncEditorBody();
    fig.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  const deleteSelectedFigure = () => {
    const fig = selectedFigureRef.current;
    if (fig) {
      fig.remove();
      selectedFigureRef.current = null;
      setSelectedImageState(null);
      setSelectedRect(null);
      syncEditorBody();
    }
  };

  const handleResizePointerDown = (
    side: "left" | "right",
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const fig = selectedFigureRef.current;
    const editor = wordEditorRef.current;
    if (!fig || !editor) return;

    const startX = e.clientX;
    const startWidthPx = fig.getBoundingClientRect().width;
    const containerWidthPx = editor.clientWidth || 700;
    const initialAlign = (fig.getAttribute("data-align") || "center") as AlignChoice;
    let latestPct = clampWidthPct((startWidthPx / containerWidthPx) * 100);
    setResizingLivePct(latestPct);

    const onMove = (moveEvent: PointerEvent) => {
      const rawDelta =
        side === "left" ? startX - moveEvent.clientX : moveEvent.clientX - startX;
      const effectiveDelta = initialAlign === "center" ? rawDelta * 2 : rawDelta;
      latestPct = clampWidthPct(((startWidthPx + effectiveDelta) / containerWidthPx) * 100);

      let activeAlign: AlignChoice = (fig.getAttribute("data-align") ||
        "center") as AlignChoice;
      if (activeAlign === "full" && latestPct < 96) {
        activeAlign = "center";
        fig.setAttribute("data-align", "center");
      }

      fig.style.width = `${latestPct}%`;
      fig.setAttribute("data-width", String(latestPct));
      setResizingLivePct(latestPct);
      measureSelectedFigureRect();
    };

    const onEnd = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      setResizingLivePct(null);
      const finalAlign = (fig.getAttribute("data-align") || "center") as AlignChoice;
      setSelectedImageState((prev) =>
        prev ? { ...prev, width: latestPct, align: finalAlign } : null
      );
      syncEditorBody();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  };

  const resolveDropAnchor = (clientY: number, clientX?: number): DropAnchor | null => {
    const editor = wordEditorRef.current;
    const frame = editorFrameRef.current;
    if (!editor || !frame) return null;

    const frameRect = frame.getBoundingClientRect();
    const relX =
      clientX !== undefined && frameRect.width > 0
        ? (clientX - frameRect.left) / frameRect.width
        : 0.2;
    const targetAlign: "left" | "center" | "right" =
      relX < 0.34 ? "left" : relX > 0.66 ? "right" : "center";

    const children = Array.from(editor.children) as HTMLElement[];
    if (children.length === 0) {
      return {
        element: null,
        position: "after",
        lineTop: 0,
        align: targetAlign,
      };
    }

    let bestEl: HTMLElement | null = null;
    let bestPos: "before" | "after" = "after";
    let minDistance = Number.POSITIVE_INFINITY;

    for (const child of children) {
      const r = child.getBoundingClientRect();
      if (clientY >= r.top && clientY <= r.bottom) {
        bestEl = child;
        bestPos = clientY < r.top + r.height / 2 ? "before" : "after";
        minDistance = 0;
        break;
      }
      const distTop = Math.abs(clientY - r.top);
      const distBottom = Math.abs(clientY - r.bottom);
      if (distTop < minDistance) {
        minDistance = distTop;
        bestEl = child;
        bestPos = "before";
      }
      if (distBottom < minDistance) {
        minDistance = distBottom;
        bestEl = child;
        bestPos = "after";
      }
    }

    if (!bestEl) return null;
    const bestRect = bestEl.getBoundingClientRect();
    const lineTop =
      bestPos === "before" ? bestRect.top - frameRect.top - 2 : bestRect.bottom - frameRect.top + 2;

    return {
      element: bestEl,
      position: bestPos,
      lineTop: Math.max(0, lineTop),
      align: targetAlign,
    };
  };

  const pumpUploadQueue = useCallback(() => {
    const syncQueueUi = () => {
      setUploadQueue([...uploadQueueRef.current]);
    };

    while (activeWorkersRef.current < 2) {
      const nextJob = uploadQueueRef.current.find((j) => j.status === "queued");
      if (!nextJob) break;

      nextJob.status = "uploading";
      activeWorkersRef.current += 1;
      syncQueueUi();

      void (async (job: UploadQueueJob) => {
        try {
          const payload = await prepareImagePayload(job.file);
          const res = await adminActions.uploadDocsMedia(payload);
          if (!res.ok || !res.mediaUrl) {
            throw new Error(res.error || "Upload failed");
          }

          const finalMediaUrl = res.mediaUrl;
          const resolvedFinalUrl = resolveMediaUrl(finalMediaUrl);

          const editor = wordEditorRef.current;
          if (editor) {
            const fig = editor.querySelector(
              `figure[data-eq-upload-id="${job.id}"]`
            ) as HTMLElement | null;
            if (fig) {
              fig.removeAttribute("data-eq-upload-id");
              const imgEl = fig.querySelector("img");
              if (imgEl) imgEl.setAttribute("src", resolvedFinalUrl);
              if (selectedFigureRef.current === fig) {
                setSelectedImageState((prev) =>
                  prev ? { ...prev, src: resolvedFinalUrl } : null
                );
              }
              const html = editor.innerHTML;
              setDraft((prev) => ({
                ...prev,
                coverImageUrl:
                  prev.coverImageUrl === job.blobUrl ? finalMediaUrl : prev.coverImageUrl,
                galleryImages: prev.galleryImages.map((g) =>
                  g.id === job.id || g.url === job.blobUrl
                    ? { ...g, url: finalMediaUrl }
                    : g
                ),
                content: html,
              }));
            } else {
              setDraft((prev) => ({
                ...prev,
                coverImageUrl:
                  prev.coverImageUrl === job.blobUrl ? finalMediaUrl : prev.coverImageUrl,
                galleryImages: prev.galleryImages.map((g) =>
                  g.id === job.id || g.url === job.blobUrl
                    ? { ...g, url: finalMediaUrl }
                    : g
                ),
                content: prev.content
                  .replaceAll(job.blobUrl, resolvedFinalUrl)
                  .replaceAll(` data-eq-upload-id="${job.id}"`, ""),
              }));
            }
          } else {
            setDraft((prev) => ({
              ...prev,
              coverImageUrl:
                prev.coverImageUrl === job.blobUrl ? finalMediaUrl : prev.coverImageUrl,
              galleryImages: prev.galleryImages.map((g) =>
                g.id === job.id || g.url === job.blobUrl
                  ? { ...g, url: finalMediaUrl }
                  : g
              ),
              content: prev.content
                .replaceAll(job.blobUrl, resolvedFinalUrl)
                .replaceAll(` data-eq-upload-id="${job.id}"`, ""),
            }));
          }

          setBodyHtmlSnapshot((prev) =>
            prev
              .replaceAll(job.blobUrl, resolvedFinalUrl)
              .replaceAll(` data-eq-upload-id="${job.id}"`, "")
          );

          job.status = "done";
          job.mediaUrl = finalMediaUrl;
          setTimeout(() => URL.revokeObjectURL(job.blobUrl), 3000);
        } catch (err) {
          job.status = "error";
          job.error = err instanceof Error ? err.message : "Upload failed";
        } finally {
          activeWorkersRef.current = Math.max(0, activeWorkersRef.current - 1);
          syncQueueUi();
          pumpUploadQueue();
        }
      })(nextJob);
    }

    const anyActive = uploadQueueRef.current.some(
      (j) => j.status === "queued" || j.status === "uploading"
    );
    const anyError = uploadQueueRef.current.some((j) => j.status === "error");

    if (!anyActive && pendingSaveStatusRef.current) {
      const targetStatus = pendingSaveStatusRef.current;
      pendingSaveStatusRef.current = null;
      setPendingSaveStatus(null);
      if (!anyError) {
        void submitFnRef.current?.(targetStatus);
      } else {
        setEditorBanner({
          tone: "error",
          text: "Some queued images failed uploading to Drive. Click Retry or Dismiss before saving.",
        });
      }
    }

    if (!anyActive && !anyError && uploadQueueRef.current.length > 0) {
      if (queueCleanupTimerRef.current) clearTimeout(queueCleanupTimerRef.current);
      queueCleanupTimerRef.current = setTimeout(() => {
        const stillIdleAndClean = uploadQueueRef.current.every((j) => j.status === "done");
        if (stillIdleAndClean) {
          uploadQueueRef.current = [];
          setUploadQueue([]);
        }
      }, 3500);
    }
  }, []);

  const enqueueImageUploads = (
    files: FileList | File[] | null,
    target: "cover" | "body" | "gallery",
    dropAnchor?: DropAnchor | null
  ) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (list.length === 0) return;

    if (queueCleanupTimerRef.current) {
      clearTimeout(queueCleanupTimerRef.current);
      queueCleanupTimerRef.current = null;
    }
    setEditorBanner(null);

    const picked = target === "cover" ? [list[0]] : list;
    const newJobs: UploadQueueJob[] = picked.map((file, idx) => ({
      id: createGalleryEntryId(idx),
      file,
      fileName: file.name,
      target,
      blobUrl: URL.createObjectURL(file),
      status: "queued",
    }));

    // 1. Show IMMEDIATELY in UI (0ms optimistic preview)
    if (target === "cover") {
      const coverJob = newJobs[0];
      setDraft((prev) => ({
        ...prev,
        coverImageUrl: coverJob.blobUrl,
        coverPosition: prev.coverPosition === "none" ? "top-banner" : prev.coverPosition,
      }));
    } else if (target === "gallery") {
      const instantGallery: DocsGalleryImage[] = newJobs.map((job) => ({
        id: job.id,
        url: job.blobUrl,
        caption: "",
        layout: "grid",
      }));
      setDraft((prev) => ({
        ...prev,
        coverImageUrl:
          !prev.coverImageUrl && prev.coverPosition !== "none"
            ? instantGallery[0].url
            : prev.coverImageUrl,
        galleryImages: [...prev.galleryImages, ...instantGallery],
      }));
    } else {
      const alignChoice = dropAnchor?.align || "left";
      const widthChoice = alignChoice === "center" ? 55 : 42;
      const insertedHtml = newJobs
        .map((job) =>
          buildFigureHtml(job.blobUrl, "", alignChoice, widthChoice, job.id)
        )
        .join("");
      if (insertedHtml) {
        insertHtmlAtCursor(insertedHtml, dropAnchor);
      }
    }

    // 2. Push to background Drive queue
    uploadQueueRef.current = [...uploadQueueRef.current, ...newJobs];
    setUploadQueue([...uploadQueueRef.current]);
    pumpUploadQueue();
  };

  const retryQueueJob = (jobId: string) => {
    const job = uploadQueueRef.current.find((j) => j.id === jobId);
    if (!job) return;
    job.status = "queued";
    job.error = undefined;
    setUploadQueue([...uploadQueueRef.current]);
    pumpUploadQueue();
  };

  const dismissQueueJob = (jobId: string) => {
    const job = uploadQueueRef.current.find((j) => j.id === jobId);
    if (job?.blobUrl) {
      setTimeout(() => URL.revokeObjectURL(job.blobUrl), 500);
    }
    uploadQueueRef.current = uploadQueueRef.current.filter((j) => j.id !== jobId);
    setUploadQueue([...uploadQueueRef.current]);
  };

  const handleCoverUpload = (files: FileList | null) => {
    enqueueImageUploads(files, "cover");
  };

  const uploadAndInsertImagesIntoWord = (
    files: FileList | File[] | null,
    alsoAddToGallery = false,
    dropAnchor?: DropAnchor | null
  ) => {
    enqueueImageUploads(files, alsoAddToGallery ? "gallery" : "body", dropAnchor);
  };

  const applyDriveItemsToTarget = (
    items: DriveMediaItem[],
    target: "cover" | "body" | "gallery"
  ) => {
    if (!items || items.length === 0) return;
    setEditorBanner(null);
    if (target === "cover") {
      const pickedUrl = items[0].proxyUrl;
      setDraft((prev) => ({
        ...prev,
        coverImageUrl: pickedUrl,
        coverPosition: prev.coverPosition === "none" ? "top-banner" : prev.coverPosition,
      }));
      return;
    }
    if (target === "gallery") {
      const added: DocsGalleryImage[] = items.map((item, idx) => ({
        id: createGalleryEntryId(idx),
        url: item.proxyUrl,
        caption: "",
        layout: "grid",
      }));
      setDraft((prev) => ({
        ...prev,
        coverImageUrl:
          !prev.coverImageUrl && prev.coverPosition !== "none"
            ? added[0].url
            : prev.coverImageUrl,
        galleryImages: [...prev.galleryImages, ...added],
      }));
      return;
    }
    const insertedHtml = items
      .map((item, idx) =>
        buildFigureHtml(
          resolveMediaUrl(item.proxyUrl),
          "",
          "left",
          42,
          createGalleryEntryId(idx)
        )
      )
      .join("");
    if (insertedHtml) {
      insertHtmlAtCursor(insertedHtml, null);
    }
  };

  const handleSubmit = async (overrideStatus?: DocsStatus) => {
    if (savingDoc) return;
    setEditorBanner(null);

    const pendingJobs = uploadQueueRef.current.filter(
      (j) => j.status === "queued" || j.status === "uploading"
    );
    if (pendingJobs.length > 0) {
      const nextTarget = overrideStatus ?? draft.status;
      pendingSaveStatusRef.current = nextTarget;
      setPendingSaveStatus(nextTarget);
      setEditorBanner({
        tone: "info",
        text: `Syncing ${pendingJobs.length} image(s) to Google Drive in background — saving automatically as soon as Drive finishes...`,
      });
      return;
    }

    const erroredJobs = uploadQueueRef.current.filter((j) => j.status === "error");
    if (erroredJobs.length > 0) {
      setEditorBanner({
        tone: "error",
        text: `${erroredJobs.length} queued image(s) failed Drive upload. Click Retry or Dismiss in the queue bar above before saving.`,
      });
      return;
    }

    const targetStatus = overrideStatus ?? draft.status;
    const isUpdate = draft.category === "Update";

    if (!isUpdate && (!draft.title.trim() || draft.title.trim().length < 2)) {
      setEditorBanner({
        tone: "error",
        text: "Please enter a document headline at the top of the page.",
      });
      return;
    }

    const latestRawHtml =
      !previewMode && wordEditorRef.current ? wordEditorRef.current.innerHTML : draft.content;
    const cleanHtml = normalizeWordHtmlForStorage(latestRawHtml);
    const plainBody = extractPlainTextFromHtml(cleanHtml);

    if (isUpdate) {
      if (
        !draft.coverImageUrl.trim() &&
        draft.galleryImages.length === 0 &&
        draft.summary.trim().length < 4 &&
        plainBody.length < 10 &&
        !cleanHtml.includes("<img")
      ) {
        setEditorBanner({
          tone: "error",
          text: "Upload at least 1 photo or write a caption for this Update.",
        });
        return;
      }
    } else {
      if (draft.summary.trim().length < 4) {
        setEditorBanner({
          tone: "error",
          text: "Please write a short 1-sentence Subtitle/Summary right below the headline.",
        });
        return;
      }
      if (plainBody.length < 10 && !cleanHtml.includes("<img")) {
        setEditorBanner({
          tone: "error",
          text: "Please write at least a short paragraph inside the document body.",
        });
        return;
      }
    }

    const cleanPayload = {
      category: draft.category,
      slug: (draft.slug.trim() || slugifyTitle(draft.title)).trim(),
      title: draft.title.trim(),
      summary: draft.summary.trim(),
      content: cleanHtml || "<p></p>",
      author: draft.author.trim() || "EQ14 Editorial Desk",
      tag: draft.tag.trim(),
      coverImageUrl: draft.coverImageUrl.trim(),
      coverPosition: draft.coverPosition,
      galleryImages: draft.galleryImages,
      publishedDate: draft.publishedDate || new Date().toISOString().slice(0, 10),
      status: targetStatus,
      featured: draft.featured,
      showInUpdates: draft.showInUpdates,
    };

    setSavingDoc(true);
    const result = editingId
      ? await adminActions.updateDocsItem(editingId, cleanPayload)
      : await adminActions.addDocsItem(cleanPayload);
    setSavingDoc(false);

    if (!result.ok) {
      setEditorBanner({
        tone: "error",
        text: result.error || "Failed saving to Google Sheets. Check backend status and retry.",
      });
      return;
    }

    if (result.doc?.id && !editingId) {
      setEditingId(result.doc.id);
    }
    setDraft((prev) => ({ ...prev, status: targetStatus, content: cleanHtml }));
    setEditorBanner({
      tone: "success",
      text: `${editingId ? "Saved changes to" : "Published"} "${cleanPayload.title || "Photo Update"}" (${targetStatus}) in Google Sheets & /docs!`,
    });
  };

  useEffect(() => {
    submitFnRef.current = handleSubmit;
  });

  const activeQueueJobs = useMemo(
    () => uploadQueue.filter((j) => j.status === "queued" || j.status === "uploading"),
    [uploadQueue]
  );
  const failedQueueJobs = useMemo(
    () => uploadQueue.filter((j) => j.status === "error"),
    [uploadQueue]
  );

  const wordCount = useMemo(() => {
    const text = extractPlainTextFromHtml(draft.content);
    return text ? text.split(/\s+/).filter(Boolean).length : 0;
  }, [draft.content]);

  const estReadMinutes = Math.max(1, Math.round(wordCount / 180));
  const guide = CATEGORY_GUIDE[draft.category];
  const resolvedCoverPreview = resolveMediaUrl(draft.coverImageUrl);

  // =========================================================================
  // UNIFIED MS WORD DOCUMENT EDITOR (ONE SCREEN — NO DRAWERS, NO DUPLICATES)
  // =========================================================================
  if (editorOpen) {
    return (
      <div className="flex min-h-[calc(100vh-5rem)] flex-col rounded-2xl border border-[var(--eq-border)] bg-slate-200/70 dark:bg-slate-900/70">
        {/* Hidden File Inputs (3 distinct targets only: Preview Image, Body Images, Gallery Photos) */}
        <input
          ref={coverInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          onChange={(e) => {
            void handleCoverUpload(e.target.files);
            e.target.value = "";
          }}
          className="hidden"
        />
        <input
          ref={inlineImgInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          onChange={(e) => {
            void uploadAndInsertImagesIntoWord(e.target.files, false);
            e.target.value = "";
          }}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          onChange={(e) => {
            void uploadAndInsertImagesIntoWord(e.target.files, true);
            e.target.value = "";
          }}
          className="hidden"
        />

        <DriveMediaPickerModal
          open={drivePickerTarget !== null}
          title={
            drivePickerTarget === "cover"
              ? "Choose Preview Photo from Google Drive"
              : drivePickerTarget === "gallery"
                ? "Choose Gallery Photo(s) from Google Drive"
                : "Insert Image(s) from Google Drive"
          }
          multiple={drivePickerTarget !== "cover"}
          mediaKind="image"
          onClose={() => setDrivePickerTarget(null)}
          onSelectExisting={(items) => {
            if (drivePickerTarget) applyDriveItemsToTarget(items, drivePickerTarget);
          }}
          onUploadFromComputer={() => {
            const target = drivePickerTarget;
            if (target === "cover") coverInputRef.current?.click();
            else if (target === "gallery") galleryInputRef.current?.click();
            else inlineImgInputRef.current?.click();
          }}
        />

        {/* MS WORD TOP BAR + FORMATTING RIBBON */}
        <header className="sticky top-0 z-30 rounded-t-2xl border-b border-slate-300 bg-[#f3f6fb] shadow-sm dark:border-slate-700 dark:bg-slate-900">
          {/* Row 1: Category, Document Title, Mode Toggle, Publish/Save */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/90 px-4 py-2.5 dark:border-slate-800">
            <div className="flex min-w-0 flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>All Docs</span>
              </button>

              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800">
                {(["Article", "Blog", "News", "Achievement", "Update"] as DocsCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        category: cat,
                        coverPosition:
                          !editingId && (cat === "Update" || cat === "Achievement")
                            ? "compact-inline"
                            : !editingId
                              ? "top-banner"
                              : prev.coverPosition,
                      }))
                    }
                    className={cn(
                      "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors",
                      draft.category === cat
                        ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!previewMode && wordEditorRef.current) {
                    const latest = wordEditorRef.current.innerHTML;
                    setBodyHtmlSnapshot(latest);
                    setDraft((prev) => ({ ...prev, content: latest }));
                  } else if (previewMode) {
                    setBodyHtmlSnapshot(draft.content);
                  }
                  setSelectedImageState(null);
                  setSelectedRect(null);
                  selectedFigureRef.current = null;
                  setPreviewMode((v) => !v);
                }}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold",
                  previewMode
                    ? "border-sky-600 bg-sky-600 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:border-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                )}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{previewMode ? "Back to Edit" : "Reader View"}</span>
              </button>

              {canWrite && (
                <>
                  <select
                    aria-label="Visibility"
                    value={draft.status}
                    onChange={(e) => setDraft({ ...draft, status: e.target.value as DocsStatus })}
                    className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="Published">Published</option>
                    <option value="Draft">Draft</option>
                    <option value="Archived">Archived</option>
                  </select>

                  <button
                    type="button"
                    disabled={savingDoc || Boolean(pendingSaveStatus)}
                    onClick={() => void handleSubmit()}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#185abd] px-3.5 text-xs font-semibold text-white shadow-xs hover:bg-[#134aa0] disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {pendingSaveStatus
                        ? `Syncing (${activeQueueJobs.length})...`
                        : savingDoc
                          ? "Saving..."
                          : editingId
                            ? "Save Changes"
                            : "Publish"}
                    </span>
                  </button>

                  {editingId && (
                    <button
                      type="button"
                      onClick={() => {
                        void (async () => {
                          if (!window.confirm(`Delete "${draft.title || "this document"}" permanently?`)) {
                            return;
                          }
                          const res = await adminActions.deleteDocsItem(editingId);
                          if (!res.ok) {
                            setEditorBanner({
                              tone: "error",
                              text: res.error || "Failed deleting document from Google Sheets.",
                            });
                            return;
                          }
                          clearUploadQueueState();
                          setEditorOpen(false);
                        })();
                      }}
                      title="Delete Document"
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-300 bg-white text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Row 2: MS Word Formatting Ribbon with Active Tool State */}
          {!previewMode && canWrite && (
            <div className="flex flex-wrap items-center gap-1 px-4 py-1.5 text-slate-700 dark:text-slate-200">
              <button
                type="button"
                title="Undo"
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("undo")}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded hover:bg-slate-200/80 dark:hover:bg-slate-800"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Redo"
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("redo")}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded hover:bg-slate-200/80 dark:hover:bg-slate-800"
              >
                <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-700" />

              <select
                aria-label="Text style"
                value={activeFormats.block}
                onMouseDown={() => captureSelection()}
                onChange={(e) => {
                  const tag = e.target.value as BlockStyleChoice;
                  execWordCommand("formatBlock", tag);
                }}
                className={cn(
                  "h-7 cursor-pointer rounded border px-2 text-xs font-semibold",
                  activeFormats.block !== "p"
                    ? "border-[#185abd] bg-sky-50 text-[#185abd]"
                    : "border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                )}
              >
                <option value="p">Normal Text</option>
                <option value="h1">Heading 1</option>
                <option value="h2">Heading 2</option>
                <option value="h3">Heading 3</option>
                <option value="blockquote">Quote</option>
              </select>

              <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-700" />

              <button
                type="button"
                title="Bold (Ctrl+B)"
                aria-pressed={activeFormats.bold}
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("bold")}
                className={cn(
                  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors",
                  activeFormats.bold
                    ? "bg-[#185abd] text-white shadow-xs"
                    : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                )}
              >
                <Bold className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Italic (Ctrl+I)"
                aria-pressed={activeFormats.italic}
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("italic")}
                className={cn(
                  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors",
                  activeFormats.italic
                    ? "bg-[#185abd] text-white shadow-xs"
                    : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                )}
              >
                <Italic className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Underline (Ctrl+U)"
                aria-pressed={activeFormats.underline}
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("underline")}
                className={cn(
                  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors",
                  activeFormats.underline
                    ? "bg-[#185abd] text-white shadow-xs"
                    : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                )}
              >
                <Underline className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Strikethrough"
                aria-pressed={activeFormats.strike}
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("strikeThrough")}
                className={cn(
                  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors",
                  activeFormats.strike
                    ? "bg-[#185abd] text-white shadow-xs"
                    : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                )}
              >
                <Strikethrough className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  title="Text Color"
                  onMouseDown={(e) => {
                    captureSelection();
                    e.preventDefault();
                  }}
                  onClick={() => {
                    setShowTextColorMenu((v) => !v);
                    setShowHighlightMenu(false);
                    setLinkPopoverOpen(false);
                  }}
                  className={cn(
                    "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded",
                    showTextColorMenu
                      ? "bg-[#185abd] text-white"
                      : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                  )}
                >
                  <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {showTextColorMenu && (
                  <div className="absolute top-8 left-0 z-40 flex gap-1 rounded-lg border border-slate-300 bg-white p-1.5 shadow-lg">
                    {["#0f172a", "#1e40af", "#0f766e", "#b45309", "#be123c", "#64748b"].map(
                      (col) => (
                        <button
                          key={col}
                          type="button"
                          aria-label={`Text color ${col}`}
                          onMouseDown={(e) => {
                            captureSelection();
                            e.preventDefault();
                          }}
                          onClick={() => {
                            execWordCommand("foreColor", col);
                            setShowTextColorMenu(false);
                          }}
                          className="h-5 w-5 cursor-pointer rounded-full border border-slate-200"
                          style={{ backgroundColor: col }}
                        />
                      )
                    )}
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  title="Highlight"
                  onMouseDown={(e) => {
                    captureSelection();
                    e.preventDefault();
                  }}
                  onClick={() => {
                    setShowHighlightMenu((v) => !v);
                    setShowTextColorMenu(false);
                    setLinkPopoverOpen(false);
                  }}
                  className={cn(
                    "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded",
                    showHighlightMenu
                      ? "bg-[#185abd] text-white"
                      : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                  )}
                >
                  <Highlighter className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {showHighlightMenu && (
                  <div className="absolute top-8 left-0 z-40 flex gap-1 rounded-lg border border-slate-300 bg-white p-1.5 shadow-lg">
                    {["transparent", "#fef08a", "#bae6fd", "#bbf7d0", "#fecdd3"].map((col) => (
                      <button
                        key={col}
                        type="button"
                        aria-label={`Highlight ${col}`}
                        onMouseDown={(e) => {
                          captureSelection();
                          e.preventDefault();
                        }}
                        onClick={() => {
                          execWordCommand("hiliteColor", col);
                          setShowHighlightMenu(false);
                        }}
                        className="h-5 w-5 cursor-pointer rounded border border-slate-300"
                        style={{
                          backgroundColor: col === "transparent" ? "#ffffff" : col,
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>

              <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-700" />

              <button
                type="button"
                title="Align Left"
                aria-pressed={activeFormats.align === "left"}
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("justifyLeft")}
                className={cn(
                  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors",
                  activeFormats.align === "left"
                    ? "bg-[#185abd] text-white shadow-xs"
                    : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                )}
              >
                <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Align Center"
                aria-pressed={activeFormats.align === "center"}
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("justifyCenter")}
                className={cn(
                  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors",
                  activeFormats.align === "center"
                    ? "bg-[#185abd] text-white shadow-xs"
                    : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                )}
              >
                <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Align Right"
                aria-pressed={activeFormats.align === "right"}
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("justifyRight")}
                className={cn(
                  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors",
                  activeFormats.align === "right"
                    ? "bg-[#185abd] text-white shadow-xs"
                    : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                )}
              >
                <AlignRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Justify"
                aria-pressed={activeFormats.align === "full"}
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("justifyFull")}
                className={cn(
                  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors",
                  activeFormats.align === "full"
                    ? "bg-[#185abd] text-white shadow-xs"
                    : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                )}
              >
                <AlignJustify className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-700" />

              <button
                type="button"
                title="Bullet List"
                aria-pressed={activeFormats.ul}
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("insertUnorderedList")}
                className={cn(
                  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors",
                  activeFormats.ul
                    ? "bg-[#185abd] text-white shadow-xs"
                    : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                )}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Numbered List"
                aria-pressed={activeFormats.ol}
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("insertOrderedList")}
                className={cn(
                  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors",
                  activeFormats.ol
                    ? "bg-[#185abd] text-white shadow-xs"
                    : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                )}
              >
                <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-700" />

              <button
                type="button"
                title="Quote Block"
                aria-pressed={activeFormats.block === "blockquote"}
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() =>
                  execWordCommand(
                    "formatBlock",
                    activeFormats.block === "blockquote" ? "p" : "blockquote"
                  )
                }
                className={cn(
                  "inline-flex h-7 cursor-pointer items-center gap-1 rounded px-2 text-xs font-medium transition-colors",
                  activeFormats.block === "blockquote"
                    ? "bg-[#185abd] text-white shadow-xs"
                    : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                )}
              >
                <Quote className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Quote</span>
              </button>

              <button
                type="button"
                title="Insert or Edit Hyperlink (Ctrl+K)"
                aria-pressed={Boolean(activeFormats.linkHref) || linkPopoverOpen}
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={openLinkEditor}
                className={cn(
                  "inline-flex h-7 cursor-pointer items-center gap-1 rounded px-2 text-xs font-semibold transition-colors",
                  activeFormats.linkHref || linkPopoverOpen
                    ? "bg-[#185abd] text-white shadow-xs"
                    : "hover:bg-slate-200/80 dark:hover:bg-slate-800"
                )}
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">
                  {activeFormats.linkHref ? "Edit Link" : "Link"}
                </span>
              </button>

              <button
                type="button"
                title="Horizontal Divider"
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("insertHorizontalRule")}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded px-2 text-xs font-medium hover:bg-slate-200/80 dark:hover:bg-slate-800"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                title="Clear Formatting on Selected Text"
                onMouseDown={(e) => {
                  captureSelection();
                  e.preventDefault();
                }}
                onClick={() => execWordCommand("removeFormat")}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded px-2 text-xs font-medium hover:bg-slate-200/80 dark:hover:bg-slate-800"
              >
                <RemoveFormatting className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-700" />

              <button
                type="button"
                onClick={() => setDrivePickerTarget("body")}
                className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md bg-sky-600/15 px-2.5 text-xs font-semibold text-sky-800 hover:bg-sky-600/25 dark:text-sky-300"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {activeQueueJobs.length > 0
                    ? `+ Insert Images (${activeQueueJobs.length} syncing)`
                    : "+ Insert Images"}
                </span>
              </button>
            </div>
          )}

          {/* Inline Hyperlink Inserter / Editor Bar */}
          {!previewMode && canWrite && linkPopoverOpen && (
            <div className="flex flex-wrap items-center gap-2 border-t border-sky-200 bg-sky-50/95 px-4 py-2 text-xs dark:border-sky-900 dark:bg-sky-950/75">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-[#185abd]" aria-hidden="true" />
              <span className="font-bold text-sky-950 dark:text-sky-100">
                {activeFormats.linkHref ? "Edit Link:" : "Insert Link:"}
              </span>
              <input
                type="text"
                value={linkTextInput}
                onChange={(e) => setLinkTextInput(e.target.value)}
                placeholder="Display text..."
                className="h-7 w-40 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-[#185abd] focus:outline-none"
              />
              <input
                type="url"
                value={linkUrlInput}
                onChange={(e) => setLinkUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyLinkFromPopover();
                  } else if (e.key === "Escape") {
                    setLinkPopoverOpen(false);
                  }
                }}
                placeholder="https://www.equation14.com/..."
                autoFocus
                className="h-7 min-w-[220px] flex-1 rounded-md border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-[#185abd] focus:outline-none"
              />
              <button
                type="button"
                onClick={applyLinkFromPopover}
                className="inline-flex h-7 cursor-pointer items-center rounded-md bg-[#185abd] px-3 font-semibold text-white hover:bg-[#134aa0]"
              >
                Apply Link
              </button>
              {linkUrlInput.trim() && linkUrlInput.trim() !== "https://" && (
                <a
                  href={normalizeLinkHref(linkUrlInput)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 font-medium text-slate-700 hover:border-[#185abd]"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  <span>Test</span>
                </a>
              )}
              {Boolean(activeFormats.linkHref) && (
                <button
                  type="button"
                  onClick={removeActiveLink}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-rose-300 bg-white px-2 font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Unlink className="h-3 w-3" aria-hidden="true" />
                  <span>Unlink</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setLinkPopoverOpen(false)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                aria-label="Close link bar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Contextual Image Controls Bar (shown ONLY when an image inside the paper is clicked) */}
          {!previewMode && canWrite && selectedImageState && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sky-200 bg-sky-50 px-4 py-1.5 text-xs dark:border-sky-900 dark:bg-sky-950/70">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-sky-900 dark:text-sky-200">Align:</span>
                {(
                  [
                    ["left", "Left", AlignLeft],
                    ["center", "Center", AlignCenter],
                    ["right", "Right", AlignRight],
                    ["full", "Full", Maximize2],
                  ] as const
                ).map(([al, lbl, Icon]) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => updateSelectedFigure({ align: al })}
                    className={cn(
                      "inline-flex h-7 cursor-pointer items-center gap-1 rounded px-2 font-semibold",
                      selectedImageState.align === al
                        ? "bg-[#185abd] text-white"
                        : "border border-slate-300 bg-white text-slate-700 hover:border-sky-600"
                    )}
                  >
                    <Icon className="h-3 w-3" aria-hidden="true" />
                    <span>{lbl}</span>
                  </button>
                ))}

                <span className="mx-1 h-4 w-px bg-slate-300" />
                <span className="font-bold text-sky-900 dark:text-sky-200">Scale:</span>
                <button
                  type="button"
                  title="Decrease size by 5%"
                  onClick={() =>
                    updateSelectedFigure({ width: selectedImageState.width - 5 })
                  }
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-slate-300 bg-white font-bold text-slate-700 hover:border-sky-600"
                >
                  -
                </button>
                <input
                  type="range"
                  aria-label="Scale image width percentage"
                  min={10}
                  max={100}
                  step={1}
                  value={resizingLivePct ?? selectedImageState.width}
                  onChange={(e) =>
                    updateSelectedFigure({ width: Number(e.target.value) })
                  }
                  className="h-1.5 w-24 cursor-pointer accent-[#185abd]"
                />
                <button
                  type="button"
                  title="Increase size by 5%"
                  onClick={() =>
                    updateSelectedFigure({ width: selectedImageState.width + 5 })
                  }
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-slate-300 bg-white font-bold text-slate-700 hover:border-sky-600"
                >
                  +
                </button>
                <span className="min-w-[38px] text-center font-mono text-[11px] font-bold text-sky-900 dark:text-sky-200">
                  {resizingLivePct ?? selectedImageState.width}%
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Photo caption..."
                  value={selectedImageState.caption}
                  onChange={(e) => updateSelectedFigure({ caption: e.target.value })}
                  className="h-7 w-36 rounded border border-slate-300 bg-white px-2 text-xs text-slate-800"
                />
                <button
                  type="button"
                  title="Move image above previous block"
                  onClick={() => moveSelectedFigure("up")}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:border-sky-600"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  title="Move image below next block"
                  onClick={() => moveSelectedFigure("down")}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:border-sky-600"
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      coverImageUrl: toPortableMediaUrl(selectedImageState.src),
                      coverPosition:
                        prev.coverPosition === "none" ? "top-banner" : prev.coverPosition,
                    }))
                  }
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 font-semibold text-slate-700 hover:border-sky-600"
                >
                  <Star className="h-3 w-3 text-amber-500" aria-hidden="true" />
                  <span>Set Preview</span>
                </button>
                <button
                  type="button"
                  onClick={deleteSelectedFigure}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-rose-300 bg-white px-2 font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          )}
        </header>

        {/* Background Drive Upload Queue Status Strip */}
        {uploadQueue.length > 0 && (
          <div className="mx-auto mt-3 w-full max-w-[860px] px-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-white px-4 py-2 text-xs shadow-xs dark:border-slate-700 dark:bg-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                {activeQueueJobs.length > 0 ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#185abd]" />
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      Background Drive Queue: {activeQueueJobs.length} uploading/queued (images already live on page)
                    </span>
                  </>
                ) : failedQueueJobs.length > 0 ? (
                  <span className="font-semibold text-rose-700">
                    Drive upload failed for {failedQueueJobs.length} photo(s)
                  </span>
                ) : (
                  <span className="font-semibold text-emerald-700">
                    ✓ All {uploadQueue.length} photo(s) saved to Google Drive
                  </span>
                )}
              </div>

              {failedQueueJobs.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {failedQueueJobs.map((job) => (
                    <span
                      key={job.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] text-rose-800"
                    >
                      <span className="max-w-[120px] truncate font-medium">
                        {job.fileName}: {job.error}
                      </span>
                      <button
                        type="button"
                        onClick={() => retryQueueJob(job.id)}
                        className="inline-flex cursor-pointer items-center gap-0.5 font-bold text-[#185abd] hover:underline"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissQueueJob(job.id)}
                        className="cursor-pointer font-bold text-rose-600 hover:underline"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Status / Upload Alert Strip */}
        {editorBanner && (
          <div className="mx-auto mt-3 w-full max-w-[860px] px-4">
            <div
              role="status"
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-xs",
                editorBanner.tone === "success"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : editorBanner.tone === "error"
                    ? "border-rose-300 bg-rose-50 text-rose-800"
                    : "border-sky-300 bg-sky-50 text-sky-800"
              )}
            >
              <span>{editorBanner.text}</span>
              <button
                type="button"
                onClick={() => setEditorBanner(null)}
                className="cursor-pointer underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* SAME-SCREEN PREVIEW IMAGE, DISPLAY OPTIONS & PAGE PAPER */}
        <div className="flex-1 overflow-y-auto px-3 py-5 sm:px-6">
          <div className="mx-auto max-w-[860px] space-y-4">
            {/* Quick Image-Only Mode Banner when Update is selected */}
            {!previewMode && canWrite && draft.category === "Update" && (
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50/90 px-4 py-3 text-xs text-emerald-950 shadow-xs">
                <div>
                  <p className="font-bold">
                    Image-Only Update Mode (No Article Required)
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-800">
                    Upload 1 or multiple images — title and text are optional. All uploaded photos animate one-by-one in the homepage &ldquo;Latest Updates&rdquo; showcase!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrivePickerTarget("gallery")}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-700 px-3 font-semibold text-white hover:bg-emerald-800"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>+ Add Update Image(s)</span>
                </button>
              </section>
            )}

            {/* UNIFIED PREVIEW IMAGE & DISPLAY LAYOUT CARD (DIRECTLY ON SAME EDITOR) */}
            {!previewMode && canWrite && (
              <section className="rounded-xl border border-slate-300/90 bg-white shadow-xs dark:border-slate-700 dark:bg-slate-800/90">
                <button
                  type="button"
                  onClick={() => setPreviewPanelOpen((v) => !v)}
                  className="flex w-full cursor-pointer items-center justify-between px-4 py-2.5 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <ImageIcon className="h-4 w-4 text-[#185abd]" aria-hidden="true" />
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      Preview Image &amp; Page Options
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                      Layout:{" "}
                      {COVER_POSITION_OPTIONS.find((o) => o.id === draft.coverPosition)?.label}
                    </span>
                    {resolvedCoverPreview ? (
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        • Photo Ready
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-500">• Optional</span>
                    )}
                  </div>
                  {previewPanelOpen ? (
                    <ChevronUp className="h-4 w-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-500" />
                  )}
                </button>

                {previewPanelOpen && (
                  <div className="border-t border-slate-200 p-4 dark:border-slate-700">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                      {/* Simple Single Preview Image Upload Box */}
                      <div className="space-y-2 md:col-span-4">
                        <span className="block text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                          Preview / Cover Image
                        </span>
                        {resolvedCoverPreview ? (
                          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={resolvedCoverPreview}
                              alt="Preview thumbnail"
                              onClick={() => setPreviewModalUrl(resolvedCoverPreview)}
                              className="h-28 w-full cursor-zoom-in object-cover"
                            />
                            <div className="flex items-center justify-between gap-1 border-t border-slate-200 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
                              <button
                                type="button"
                                onClick={() => setDrivePickerTarget("cover")}
                                className="cursor-pointer font-semibold text-[#185abd] hover:underline"
                              >
                                Change Photo
                              </button>
                              <button
                                type="button"
                                onClick={() => setPreviewModalUrl(resolvedCoverPreview)}
                                className="cursor-pointer font-medium text-slate-600 hover:underline dark:text-slate-300"
                              >
                                Zoom
                              </button>
                              <button
                                type="button"
                                onClick={() => setDraft({ ...draft, coverImageUrl: "" })}
                                className="cursor-pointer font-medium text-rose-600 hover:underline"
                              >
                                Clear
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDrivePickerTarget("cover")}
                            className="flex h-32 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-3 text-center transition-colors hover:border-[#185abd] hover:bg-sky-50/40 dark:border-slate-600 dark:bg-slate-900/50"
                          >
                            <Upload className="h-5 w-5 text-[#185abd]" aria-hidden="true" />
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Upload Preview Image
                            </span>
                            <span className="text-[10.5px] text-slate-500">
                              Shown on /docs card &amp; article header
                            </span>
                          </button>
                        )}
                      </div>

                      {/* Clear Visual Layout Selector + Compact Post Options */}
                      <div className="space-y-3 md:col-span-8">
                        <div>
                          <span className="block text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                            Preview Image Display Layout
                          </span>
                          <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {COVER_POSITION_OPTIONS.map((opt) => {
                              const active = draft.coverPosition === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setDraft({ ...draft, coverPosition: opt.id })}
                                  className={cn(
                                    "flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-all",
                                    active
                                      ? "border-[#185abd] bg-sky-50/80 ring-1 ring-[#185abd] dark:bg-sky-950/50"
                                      : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900"
                                  )}
                                >
                                  <PreviewLayoutIcon layout={opt.id} />
                                  <span className="min-w-0">
                                    <span className="block truncate text-[11.5px] font-bold text-slate-800 dark:text-slate-100">
                                      {opt.label}
                                    </span>
                                    <span className="block truncate text-[10px] text-slate-500">
                                      {opt.hint}
                                    </span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-2.5 text-xs dark:border-slate-700">
                          <label className="flex min-w-[200px] flex-1 items-center gap-2">
                            <span className="shrink-0 text-[11px] font-semibold text-slate-500">
                              URL Slug:
                            </span>
                            <input
                              type="text"
                              value={draft.slug}
                              onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                              placeholder={slugifyTitle(draft.title) || "auto-from-title"}
                              className="h-7 flex-1 rounded-md border border-slate-200 bg-slate-50 px-2 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            />
                          </label>

                          <label className="flex cursor-pointer items-center gap-1.5 text-[11.5px] font-medium text-slate-700 dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={draft.featured}
                              onChange={(e) =>
                                setDraft({ ...draft, featured: e.target.checked })
                              }
                            />
                            <span>Featured</span>
                          </label>

                          <label className="flex cursor-pointer items-center gap-1.5 text-[11.5px] font-medium text-slate-700 dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={draft.showInUpdates}
                              onChange={(e) =>
                                setDraft({ ...draft, showInUpdates: e.target.checked })
                              }
                            />
                            <span>Homepage Ticker</span>
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* WHITE MS WORD A4 PAPER CANVAS */}
            <div className="min-h-[860px] w-full rounded-md border border-slate-300/90 bg-white px-6 py-8 text-slate-900 shadow-[0_6px_30px_rgba(15,23,42,0.1)] sm:px-14 sm:py-12">
              {/* Header + Live Preview Image Layout inside Paper */}
              <div
                className={cn(
                  "gap-6",
                  resolvedCoverPreview &&
                    (draft.coverPosition === "left-split" ||
                      draft.coverPosition === "right-split")
                    ? "grid grid-cols-1 md:grid-cols-12 md:items-center"
                    : "space-y-4"
                )}
              >
                {resolvedCoverPreview && draft.coverPosition === "left-split" && (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 md:col-span-5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolvedCoverPreview}
                      alt={draft.title || "Preview"}
                      onClick={() => setPreviewModalUrl(resolvedCoverPreview)}
                      className="h-56 w-full cursor-zoom-in object-cover"
                    />
                  </div>
                )}

                <div
                  className={cn(
                    resolvedCoverPreview &&
                      (draft.coverPosition === "left-split" ||
                        draft.coverPosition === "right-split")
                      ? "md:col-span-7"
                      : ""
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                        CATEGORY_META[draft.category].badge
                      )}
                    >
                      {draft.category}
                    </span>
                    <span>·</span>
                    {previewMode ? (
                      <>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" aria-hidden="true" />
                          {draft.publishedDate}
                        </span>
                        <span>·</span>
                        <span>{draft.author || "EQ14 Editorial Desk"}</span>
                        {draft.tag && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-slate-700">{draft.tag}</span>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <input
                          aria-label="Published Date"
                          type="date"
                          value={draft.publishedDate}
                          onChange={(e) => setDraft({ ...draft, publishedDate: e.target.value })}
                          className="rounded border border-transparent bg-transparent px-1 py-0.5 text-xs text-slate-600 hover:border-slate-300 focus:border-sky-600 focus:outline-none"
                        />
                        <span>·</span>
                        <input
                          aria-label={guide.authorLabel}
                          type="text"
                          value={draft.author}
                          onChange={(e) => setDraft({ ...draft, author: e.target.value })}
                          placeholder={guide.authorLabel}
                          className="w-36 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-xs text-slate-700 hover:border-slate-300 focus:border-sky-600 focus:outline-none"
                        />
                        <span>·</span>
                        <input
                          aria-label="Topic Tag"
                          type="text"
                          value={draft.tag}
                          onChange={(e) => setDraft({ ...draft, tag: e.target.value })}
                          placeholder="Topic / Tag..."
                          className="w-36 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-xs font-medium text-sky-700 hover:border-slate-300 focus:border-sky-600 focus:outline-none"
                        />
                      </>
                    )}
                  </div>

                  {previewMode ? (
                    <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                      {draft.title.trim() || "Untitled Document"}
                    </h1>
                  ) : (
                    <input
                      aria-label="Document Title"
                      type="text"
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      placeholder={guide.titlePlaceholder}
                      className="mt-3 w-full border-0 bg-transparent p-0 text-2xl font-bold tracking-tight text-slate-900 placeholder:text-slate-300 focus:outline-none sm:text-3xl"
                    />
                  )}

                  {previewMode ? (
                    draft.summary.trim() ? (
                      <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700">
                        {draft.summary}
                      </p>
                    ) : null
                  ) : (
                    <textarea
                      aria-label="Short Summary / Subtitle"
                      rows={2}
                      value={draft.summary}
                      onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                      placeholder={guide.summaryPlaceholder}
                      className="mt-2.5 w-full resize-none rounded-lg border border-transparent bg-slate-50/70 px-3 py-2 text-sm leading-relaxed text-slate-700 placeholder:text-slate-400 hover:border-slate-200 focus:border-sky-500 focus:bg-white focus:outline-none"
                    />
                  )}
                </div>

                {resolvedCoverPreview && draft.coverPosition === "right-split" && (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 md:col-span-5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolvedCoverPreview}
                      alt={draft.title || "Preview"}
                      onClick={() => setPreviewModalUrl(resolvedCoverPreview)}
                      className="h-56 w-full cursor-zoom-in object-cover"
                    />
                  </div>
                )}
              </div>

              {/* Top Banner / Hero Wide / Full Fit Preview Image rendered cleanly on Paper */}
              {resolvedCoverPreview &&
                draft.coverPosition !== "none" &&
                draft.coverPosition !== "left-split" &&
                draft.coverPosition !== "right-split" && (
                  <div
                    className={cn(
                      "mt-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50",
                      draft.coverPosition === "hero-wide"
                        ? "h-80"
                        : draft.coverPosition === "compact-inline"
                          ? "p-2"
                          : "h-60"
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolvedCoverPreview}
                      alt={draft.title || "Preview image"}
                      onClick={() => setPreviewModalUrl(resolvedCoverPreview)}
                      className={cn(
                        "w-full cursor-zoom-in",
                        draft.coverPosition === "compact-inline"
                          ? "max-h-[420px] object-contain"
                          : "h-full object-cover"
                      )}
                    />
                  </div>
                )}

              <hr className="my-6 border-slate-200" />

              {/* WYSIWYG MS Word Body Paper + Floating Interactive Drag & Resize Overlay */}
              {previewMode ? (
                <div
                  className="msword-canvas min-h-[420px]"
                  dangerouslySetInnerHTML={{
                    __html: markdownToWordHtml(draft.content, resolveMediaUrl),
                  }}
                />
              ) : (
                <div ref={editorFrameRef} className="relative">
                  {wordCount === 0 && !draft.content.includes("<img") && (
                    <p className="pointer-events-none absolute top-0 left-0 text-[15px] leading-relaxed text-slate-300">
                      {guide.bodyPlaceholder}
                    </p>
                  )}

                  {/* Floating MS Word Mini-Toolbar above highlighted text */}
                  {canWrite &&
                    activeFormats.hasSelection &&
                    activeFormats.selectionRect &&
                    !selectedImageState &&
                    !linkPopoverOpen && (
                      <div
                        className="absolute z-20 flex items-center gap-0.5 rounded-xl border border-slate-700 bg-slate-900 px-1.5 py-1 text-white shadow-xl"
                        style={{
                          top: activeFormats.selectionRect.top,
                          left: activeFormats.selectionRect.left,
                        }}
                      >
                        <button
                          type="button"
                          title="Bold"
                          onMouseDown={(e) => {
                            captureSelection();
                            e.preventDefault();
                          }}
                          onClick={() => execWordCommand("bold")}
                          className={cn(
                            "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-xs",
                            activeFormats.bold ? "bg-[#185abd] text-white" : "hover:bg-slate-700"
                          )}
                        >
                          <Bold className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Italic"
                          onMouseDown={(e) => {
                            captureSelection();
                            e.preventDefault();
                          }}
                          onClick={() => execWordCommand("italic")}
                          className={cn(
                            "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-xs",
                            activeFormats.italic ? "bg-[#185abd] text-white" : "hover:bg-slate-700"
                          )}
                        >
                          <Italic className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Underline"
                          onMouseDown={(e) => {
                            captureSelection();
                            e.preventDefault();
                          }}
                          onClick={() => execWordCommand("underline")}
                          className={cn(
                            "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-xs",
                            activeFormats.underline
                              ? "bg-[#185abd] text-white"
                              : "hover:bg-slate-700"
                          )}
                        >
                          <Underline className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Toggle Heading 2"
                          onMouseDown={(e) => {
                            captureSelection();
                            e.preventDefault();
                          }}
                          onClick={() =>
                            execWordCommand(
                              "formatBlock",
                              activeFormats.block === "h2" ? "p" : "h2"
                            )
                          }
                          className={cn(
                            "inline-flex h-7 cursor-pointer items-center justify-center rounded-lg px-2 text-[11px] font-bold",
                            activeFormats.block === "h2"
                              ? "bg-[#185abd] text-white"
                              : "hover:bg-slate-700"
                          )}
                        >
                          H2
                        </button>
                        <button
                          type="button"
                          title="Highlight Yellow"
                          onMouseDown={(e) => {
                            captureSelection();
                            e.preventDefault();
                          }}
                          onClick={() => execWordCommand("hiliteColor", "#fef08a")}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg hover:bg-slate-700"
                        >
                          <Highlighter className="h-3.5 w-3.5 text-amber-300" />
                        </button>
                        <button
                          type="button"
                          title={activeFormats.linkHref ? "Edit Link" : "Insert Link (Ctrl+K)"}
                          onMouseDown={(e) => {
                            captureSelection();
                            e.preventDefault();
                          }}
                          onClick={openLinkEditor}
                          className={cn(
                            "inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-semibold",
                            activeFormats.linkHref
                              ? "bg-[#185abd] text-white"
                              : "hover:bg-slate-700"
                          )}
                        >
                          <Link2 className="h-3.5 w-3.5" />
                          <span>{activeFormats.linkHref ? "Edit" : "Link"}</span>
                        </button>
                        <button
                          type="button"
                          title="Clear Formatting"
                          onMouseDown={(e) => {
                            captureSelection();
                            e.preventDefault();
                          }}
                          onClick={() => execWordCommand("removeFormat")}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg hover:bg-slate-700"
                        >
                          <RemoveFormatting className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                  {/* 2D Drop insertion indicator line (shows Up/Down + Left/Center/Right wrap zone) */}
                  {dropGuide !== null && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute right-0 left-0 z-20 flex items-center"
                      style={{ top: dropGuide.top }}
                    >
                      <span className="h-2.5 w-2.5 rounded-full bg-[#185abd]" />
                      <span className="h-0.5 flex-1 bg-[#185abd]" />
                      <span
                        className={cn(
                          "rounded-full bg-[#185abd] px-2 py-0.5 text-[10px] font-bold text-white shadow",
                          dropGuide.align === "left"
                            ? "order-first mr-2"
                            : dropGuide.align === "right"
                              ? "ml-2"
                              : "mx-auto"
                        )}
                      >
                        Drop:{" "}
                        {dropGuide.align === "left"
                          ? "Left Wrap"
                          : dropGuide.align === "right"
                            ? "Right Wrap"
                            : "Center"}
                      </span>
                    </div>
                  )}

                  {/* Interactive Drag & Resize Handle Overlay over selected image */}
                  {canWrite && selectedImageState && selectedRect && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute z-10 rounded-xl border-2 border-[#185abd]"
                      style={{
                        top: selectedRect.top,
                        left: selectedRect.left,
                        width: selectedRect.width,
                        height: selectedRect.height,
                      }}
                    >
                      {/* Top-left Drag Pill */}
                      <div className="pointer-events-auto absolute -top-3.5 left-2 flex items-center gap-1 rounded-full bg-[#185abd] px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow">
                        <span
                          draggable
                          onDragStart={(e) => {
                            if (!selectedFigureRef.current) return;
                            draggedFigureRef.current = selectedFigureRef.current;
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("application/x-eq14-figure", "1");
                          }}
                          onDragEnd={() => {
                            draggedFigureRef.current = null;
                            setDropGuide(null);
                            requestAnimationFrame(() => measureSelectedFigureRect());
                          }}
                          className="inline-flex cursor-grab items-center gap-1 active:cursor-grabbing"
                          title="Drag Left, Right, Up, or Down anywhere in document"
                        >
                          <GripVertical className="h-3 w-3" />
                          <span>Drag anywhere</span>
                        </span>
                      </div>

                      {/* Bottom-Left Resize Handle (always available to scale) */}
                      <button
                        type="button"
                        title="Drag corner to scale image size"
                        onPointerDown={(e) => handleResizePointerDown("left", e)}
                        className="pointer-events-auto absolute -bottom-2 -left-2 h-4 w-4 cursor-nesw-resize rounded-sm border-2 border-white bg-[#185abd] shadow"
                      />

                      {/* Bottom-Right Resize Handle (always available to scale) */}
                      <button
                        type="button"
                        title="Drag corner to scale image size"
                        onPointerDown={(e) => handleResizePointerDown("right", e)}
                        className="pointer-events-auto absolute -right-2 -bottom-2 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-white bg-[#185abd] shadow"
                      />

                      {/* Live Width % Readout while scaling */}
                      {resizingLivePct !== null && (
                        <span className="absolute right-3 bottom-3 rounded-md bg-slate-900/85 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                          {resizingLivePct}%
                        </span>
                      )}
                    </div>
                  )}

                  <div
                    ref={wordEditorRef}
                    contentEditable={canWrite}
                    suppressContentEditableWarning
                    onInput={syncEditorBody}
                    onMouseUp={captureSelection}
                    onKeyUp={captureSelection}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
                        e.preventDefault();
                        openLinkEditor();
                        return;
                      }
                      if (e.key === "Escape") {
                        setLinkPopoverOpen(false);
                        setShowTextColorMenu(false);
                        setShowHighlightMenu(false);
                        return;
                      }
                      // Pressing Space at the end of a Link exits <a> so next words stay normal text
                      if (e.key === " " && activeAnchorRef.current) {
                        const sel = window.getSelection();
                        const editor = wordEditorRef.current;
                        const anchor = activeAnchorRef.current;
                        if (sel && editor && sel.rangeCount > 0 && editor.contains(anchor)) {
                          const r = sel.getRangeAt(0);
                          if (r.collapsed) {
                            const endRange = document.createRange();
                            endRange.selectNodeContents(anchor);
                            endRange.collapse(false);
                            if (
                              r.compareBoundaryPoints(Range.END_TO_END, endRange) === 0
                            ) {
                              e.preventDefault();
                              const spaceNode = document.createTextNode(" ");
                              anchor.parentNode?.insertBefore(spaceNode, anchor.nextSibling);
                              const nextRange = document.createRange();
                              nextRange.setStart(spaceNode, 1);
                              nextRange.collapse(true);
                              sel.removeAllRanges();
                              sel.addRange(nextRange);
                              syncEditorBody();
                              inspectSelectionAndFormats();
                            }
                          }
                        }
                      }
                    }}
                    onClick={(e) => {
                      const target = e.target as HTMLElement | null;
                      const fig = target?.closest("figure") as HTMLElement | null;
                      selectFigureElement(fig);
                      captureSelection();
                    }}
                    onDragStart={(e) => {
                      const target = e.target as HTMLElement | null;
                      const fig = target?.closest("figure") as HTMLElement | null;
                      if (!fig) return;
                      draggedFigureRef.current = fig;
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("application/x-eq14-figure", "1");
                    }}
                    onDragEnd={() => {
                      draggedFigureRef.current = null;
                      setDropGuide(null);
                      requestAnimationFrame(() => measureSelectedFigureRect());
                    }}
                    onDragOver={(e) => {
                      const hasFiles = e.dataTransfer?.types?.includes("Files");
                      const hasInternalFig =
                        Boolean(draggedFigureRef.current) ||
                        e.dataTransfer?.types?.includes("application/x-eq14-figure");
                      if (!hasFiles && !hasInternalFig) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = hasFiles ? "copy" : "move";
                      const anchor = resolveDropAnchor(e.clientY, e.clientX);
                      setDropGuide(
                        anchor ? { top: anchor.lineTop, align: anchor.align } : null
                      );
                    }}
                    onDragLeave={(e) => {
                      if (
                        e.currentTarget &&
                        !e.currentTarget.contains(e.relatedTarget as Node | null)
                      ) {
                        setDropGuide(null);
                      }
                    }}
                    onDrop={(e) => {
                      setDropGuide(null);
                      const editor = wordEditorRef.current;
                      if (!editor) return;

                      // Case 1: Internal image drag-and-drop move inside editor (2D: Up/Down + Left/Center/Right)
                      const movingFig = draggedFigureRef.current;
                      if (movingFig && editor.contains(movingFig)) {
                        e.preventDefault();
                        const anchor = resolveDropAnchor(e.clientY, e.clientX);
                        if (anchor) {
                          if (
                            anchor.element &&
                            anchor.element !== movingFig &&
                            !movingFig.contains(anchor.element)
                          ) {
                            if (anchor.position === "before") {
                              editor.insertBefore(movingFig, anchor.element);
                            } else {
                              editor.insertBefore(movingFig, anchor.element.nextElementSibling);
                            }
                          }
                          movingFig.setAttribute("data-align", anchor.align);
                          const currWidth = clampWidthPct(
                            Number(
                              movingFig.getAttribute("data-width") ||
                                parseFloat(movingFig.style.width || "42")
                            )
                          );
                          if (
                            (anchor.align === "left" || anchor.align === "right") &&
                            currWidth > 75
                          ) {
                            movingFig.setAttribute("data-width", "42");
                            movingFig.style.width = "42%";
                          }
                          if (editor.lastElementChild === movingFig) {
                            editor.insertAdjacentHTML("beforeend", "<p><br/></p>");
                          }
                          selectFigureElement(movingFig);
                          syncEditorBody();
                        }
                        draggedFigureRef.current = null;
                        return;
                      }

                      // Case 2: External desktop image file drop directly at 2D pointer position
                      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
                        const imgs = Array.from(e.dataTransfer.files).filter((f) =>
                          f.type.startsWith("image/")
                        );
                        if (imgs.length > 0) {
                          e.preventDefault();
                          const anchor = resolveDropAnchor(e.clientY, e.clientX);
                          void uploadAndInsertImagesIntoWord(imgs, false, anchor);
                        }
                      }
                    }}
                    onPaste={(e) => {
                      const items = Array.from(e.clipboardData?.items || []);
                      const imageFiles = items
                        .filter((it) => it.kind === "file" && it.type.startsWith("image/"))
                        .map((it) => it.getAsFile())
                        .filter((f): f is File => Boolean(f));
                      if (imageFiles.length > 0) {
                        e.preventDefault();
                        void uploadAndInsertImagesIntoWord(imageFiles, false);
                      }
                    }}
                    className="msword-canvas min-h-[460px]"
                  />
                </div>
              )}

              {/* Simple Optional Gallery Section (Same Page — Zero Duplicate Upload Controls) */}
              {(draft.galleryImages.length > 0 || !previewMode) && (
                <section className="clear-both mt-10 border-t border-slate-200 pt-6">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800">
                        Bottom Photo Gallery ({draft.galleryImages.length})
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Optional grid of additional photos displayed at the end of this post.
                      </p>
                    </div>
                    {!previewMode && canWrite && (
                      <button
                        type="button"
                        onClick={() => setDrivePickerTarget("gallery")}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:border-[#185abd] hover:text-[#185abd]"
                      >
                        <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>+ Add Gallery Photos</span>
                      </button>
                    )}
                  </div>

                  {draft.galleryImages.length > 0 && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {draft.galleryImages.map((g, idx) => {
                        const src = resolveMediaUrl(g.url);
                        return (
                          <figure
                            key={g.id}
                            className={cn(
                              "overflow-hidden rounded-xl border border-slate-200 bg-slate-50",
                              g.layout === "full-width" && "sm:col-span-2"
                            )}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={src}
                              alt={g.caption || "Gallery photo"}
                              onClick={() => setPreviewModalUrl(src)}
                              className={cn(
                                "w-full cursor-zoom-in object-cover",
                                g.layout === "full-width" ? "max-h-96" : "h-48"
                              )}
                            />
                            {previewMode ? (
                              g.caption ? (
                                <figcaption className="border-t border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600">
                                  {g.caption}
                                </figcaption>
                              ) : null
                            ) : (
                              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 bg-white p-2 text-xs">
                                <input
                                  type="text"
                                  placeholder="Caption..."
                                  value={g.caption || ""}
                                  onChange={(e) =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      galleryImages: prev.galleryImages.map((item) =>
                                        item.id === g.id
                                          ? { ...item, caption: e.target.value }
                                          : item
                                      ),
                                    }))
                                  }
                                  className="h-7 min-w-[120px] flex-1 rounded border border-slate-200 px-2 text-xs"
                                />
                                <select
                                  aria-label="Gallery card width"
                                  value={g.layout === "full-width" ? "full-width" : "grid"}
                                  onChange={(e) =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      galleryImages: prev.galleryImages.map((item) =>
                                        item.id === g.id
                                          ? { ...item, layout: e.target.value as GalleryLayout }
                                          : item
                                      ),
                                    }))
                                  }
                                  className="h-7 rounded border border-slate-200 px-1.5 text-[11px] font-semibold"
                                >
                                  {GALLERY_LAYOUT_OPTIONS.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  aria-label="Move photo left"
                                  onClick={() =>
                                    setDraft((prev) => {
                                      const copy = [...prev.galleryImages];
                                      [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                                      return { ...prev, galleryImages: copy };
                                    })
                                  }
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-slate-200 disabled:opacity-40"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === draft.galleryImages.length - 1}
                                  aria-label="Move photo right"
                                  onClick={() =>
                                    setDraft((prev) => {
                                      const copy = [...prev.galleryImages];
                                      [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                                      return { ...prev, galleryImages: copy };
                                    })
                                  }
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-slate-200 disabled:opacity-40"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Remove gallery photo"
                                  onClick={() =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      galleryImages: prev.galleryImages.filter(
                                        (item) => item.id !== g.id
                                      ),
                                    }))
                                  }
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-rose-200 text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </figure>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </div>
          </div>
        </div>

        {/* MS WORD BOTTOM STATUS BAR (Live Word Count + Active Selection Format Indicator) */}
        <footer className="flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-slate-300 bg-[#185abd] px-4 py-1.5 text-[11.5px] font-medium text-white dark:border-slate-700">
          <div className="flex flex-wrap items-center gap-4">
            <span>{draft.category}</span>
            <span>{wordCount} words</span>
            <span>{estReadMinutes} min read</span>
            {!previewMode && (
              <span className="rounded bg-white/15 px-2 py-0.5 text-[11px] font-semibold">
                Tools Active:{" "}
                {[
                  activeFormats.block === "h1"
                    ? "Heading 1"
                    : activeFormats.block === "h2"
                      ? "Heading 2"
                      : activeFormats.block === "h3"
                        ? "Heading 3"
                        : activeFormats.block === "blockquote"
                          ? "Quote"
                          : "Normal Text",
                  activeFormats.bold ? "Bold" : null,
                  activeFormats.italic ? "Italic" : null,
                  activeFormats.underline ? "Underline" : null,
                  activeFormats.strike ? "Strike" : null,
                  activeFormats.ul ? "Bullets" : null,
                  activeFormats.ol ? "Numbered" : null,
                  activeFormats.align !== "left" ? `Align ${activeFormats.align}` : null,
                  activeFormats.linkHref ? "Link" : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </div>
          {editingId && (
            <a
              href={`https://www.equation14.com/docs/${encodeURIComponent(
                draft.slug || editingId
              )}/`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 underline-offset-2 hover:underline"
            >
              <span>View on /docs</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </footer>

        {/* Image Fullscreen Preview Lightbox */}
        {previewModalUrl && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setPreviewModalUrl(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          >
            <button
              type="button"
              aria-label="Close preview"
              onClick={() => setPreviewModalUrl(null)}
              className="absolute top-4 right-4 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewModalUrl}
              alt="Full preview"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85vh] max-w-full rounded-xl object-contain shadow-2xl"
            />
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // PUBLICATIONS LIST MODE
  // =========================================================================
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="adm-card flex flex-col gap-3 rounded-2xl border p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setCategoryTab(tab)}
                aria-pressed={categoryTab === tab}
                className={cn(
                  "min-h-[38px] cursor-pointer rounded-xl border px-3.5 text-xs font-semibold transition-all",
                  categoryTab === tab
                    ? "adm-pill-active"
                    : "adm-surface-muted adm-text-muted hover:border-[var(--eq-accent)]"
                )}
              >
                {tab}{" "}
                <span className="font-mono-num ml-1 opacity-75">
                  ({countsByCategory[tab] ?? 0})
                </span>
              </button>
            ))}
          </div>

          {canWrite && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openCreate("Update")}
                className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span>+ Post Image Only</span>
              </button>
              <button
                type="button"
                onClick={() => openCreate("Article")}
                className="adm-btn-primary inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold"
              >
                <Plus className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
                <span>Publish New Doc</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2.5 border-t border-[var(--eq-border)] pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              aria-hidden="true"
              className="adm-text-subtle pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search articles, blogs, news, achievements..."
              aria-label="Search docs"
              className="adm-surface-muted h-9 w-full rounded-xl border pr-3 pl-9 text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="adm-text-subtle text-[11px] font-semibold uppercase">Status:</span>
            {(["All", "Published", "Draft", "Archived"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                aria-pressed={statusFilter === st}
                className={cn(
                  "cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all",
                  statusFilter === st
                    ? "adm-pill-active"
                    : "adm-surface-muted adm-text-muted hover:border-[var(--eq-accent)]"
                )}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={
            docs.length === 0
              ? "No Docs published in Google Sheets yet"
              : "No Docs match your active filters"
          }
          description="Open the MS Word-style Document Editor to write Articles, Blogs, News, Achievements, or Photo Updates directly to /docs."
          action={
            canWrite ? (
              <button
                type="button"
                onClick={() => openCreate()}
                className="adm-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold"
              >
                <Plus className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
                <span>Create First Document</span>
              </button>
            ) : null
          }
        />
      ) : (
        <div className="grid auto-rows-fr grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const catMeta = CATEGORY_META[item.category] ?? CATEGORY_META.Article;
            const CatIcon = catMeta.icon;
            const coverSrc = resolveMediaUrl(item.coverImageUrl);
            const galleryCount = item.galleryImages?.length ?? 0;
            return (
              <article
                key={item.id}
                className="adm-card adm-card-interactive flex h-full flex-col justify-between overflow-hidden rounded-2xl border"
              >
                <div>
                  {coverSrc && (
                    <div className="relative h-36 w-full overflow-hidden border-b border-[var(--eq-border)] bg-slate-900/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverSrc}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                      {galleryCount > 0 && (
                        <span className="absolute right-2 bottom-2 rounded-lg bg-black/70 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                          +{galleryCount} gallery
                        </span>
                      )}
                    </div>
                  )}

                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                            catMeta.badge
                          )}
                        >
                          <CatIcon className="h-3 w-3" aria-hidden="true" />
                          <span>{item.category}</span>
                        </span>
                        <StatusBadge status={item.status} />
                      </div>

                      {canWrite && (
                        <button
                          type="button"
                          onClick={() =>
                            void adminActions.updateDocsItem(item.id, { featured: !item.featured })
                          }
                          title={
                            item.featured
                              ? "Remove highlight (Starred)"
                              : "Highlight / Star this doc"
                          }
                          aria-label={item.featured ? "Remove from featured" : "Pin as featured"}
                          className={cn(
                            "inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border",
                            item.featured
                              ? "border-amber-500/40 bg-amber-500/15 text-amber-500"
                              : "adm-surface-muted adm-text-subtle hover:border-[var(--eq-accent)]"
                          )}
                        >
                          <Star
                            className="h-3.5 w-3.5"
                            fill={item.featured ? "currentColor" : "none"}
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </div>

                    <h3 className="mt-3 line-clamp-2 text-sm font-bold leading-snug">
                      {item.title.trim() || "Photo Update"}
                    </h3>
                    {item.summary.trim() && (
                      <p className="adm-text-muted mt-1.5 line-clamp-2 text-xs leading-relaxed">
                        {item.summary}
                      </p>
                    )}

                    <div className="adm-text-subtle mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                      <span>{item.publishedDate || "Today"}</span>
                      <span>·</span>
                      <span>{item.author}</span>
                      {item.tag && (
                        <>
                          <span>·</span>
                          <span className="font-medium">{item.tag}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--eq-border)] px-4 py-3">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:border-[var(--eq-accent)]"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    <span>{canWrite ? "Open Document" : "View"}</span>
                  </button>

                  {canWrite && (
                    <select
                      aria-label={`Change status for ${item.title}`}
                      value={item.status}
                      onChange={(e) =>
                        void adminActions.updateDocsItem(item.id, {
                          status: e.target.value as DocsStatus,
                        })
                      }
                      className="adm-surface-muted h-8 rounded-lg border px-2 text-[11px] font-semibold"
                    >
                      <option value="Published">Published</option>
                      <option value="Draft">Draft</option>
                      <option value="Archived">Archived</option>
                    </select>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
