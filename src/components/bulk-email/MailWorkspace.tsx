"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Eye,
  Inbox,
  LayoutTemplate,
  Loader2,
  Mail,
  Monitor,
  Paperclip,
  PenSquare,
  Phone,
  RefreshCw,
  Search,
  Send,
  Settings,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { BulkEmailSender } from "@/components/bulk-email/BulkEmailSender";
import {
  buildDesignedHtmlEmail,
  buildSandboxedEmailHtml,
  formatFileSize,
  readFilesAsAttachments,
  STARTER_HTML_TEMPLATES,
  type HtmlLayoutDesignInput,
} from "@/components/bulk-email/emailTemplates";
import { adminActions, useAdminState, usePermission } from "@/lib/adminStore";
import { cn, formatShortDate } from "@/lib/utils";
import type {
  EmailAttachmentInput,
  EmailQueueItem,
  EmailQueueStats,
  EmailTemplateRecord,
  EventStatus,
  FacultyStatus,
  GeneralInquiryStatus,
  ImapInboxMessage,
  InquiryStatus,
} from "@/types/admin";

type FolderKey = "inbox" | "queue" | "templates" | "sent" | "rejected";
type InboxSourceFilter = "all" | "unread" | "imap" | "contact" | "training" | "event" | "faculty";

interface UnifiedInboxEntry {
  key: string;
  source: "imap" | "contact" | "training" | "event" | "faculty";
  sourceId: string;
  senderName: string;
  senderEmail: string;
  senderPhone?: string;
  companyOrOrg?: string;
  subject: string;
  snippet: string;
  body: string;
  status: string;
  notes: string;
  unread: boolean;
  createdAt: string;
  metaPairs: Array<{ label: string; value: string }>;
}

const EMPTY_STATS: EmailQueueStats = {
  total: 0,
  sent: 0,
  queued: 0,
  rejected: 0,
  remaining: 0,
};

const CONTACT_STATUSES: GeneralInquiryStatus[] = ["New", "Replied", "Archived"];
const TRAINING_STATUSES: InquiryStatus[] = [
  "New",
  "In Review",
  "Proposal Sent",
  "Confirmed",
  "Archived",
];
const EVENT_STATUSES: EventStatus[] = [
  "New",
  "Scoping",
  "Venue Hold",
  "Confirmed",
  "Archived",
];
const FACULTY_STATUSES: FacultyStatus[] = [
  "Pending Review",
  "Shortlisted",
  "Interviewed",
  "Onboarded",
  "Declined",
];

function initialsFrom(name: string, email: string): string {
  const source = (name || email || "E").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function sourceBadgeLabel(source: UnifiedInboxEntry["source"]): string {
  switch (source) {
    case "imap":
      return "Mailbox";
    case "contact":
      return "Contact";
    case "training":
      return "Training";
    case "event":
      return "Event";
    case "faculty":
      return "Faculty";
  }
}

function sourceBadgeTone(source: UnifiedInboxEntry["source"]): string {
  switch (source) {
    case "imap":
      return "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300";
    case "contact":
      return "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300";
    case "training":
      return "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300";
    case "event":
      return "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300";
    case "faculty":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
}

function statusPillTone(status: string): string {
  const s = status.toLowerCase();
  if (s === "new" || s === "unread" || s === "pending review") {
    return "bg-[var(--eq-accent-soft)] text-[var(--eq-accent)]";
  }
  if (s === "replied" || s === "confirmed" || s === "onboarded" || s === "sent") {
    return "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
  }
  if (s === "archived" || s === "declined" || s === "rejected" || s === "failed") {
    return "bg-rose-500/12 text-rose-700 dark:text-rose-300";
  }
  return "adm-surface-muted adm-text-muted";
}

function normalizeMessageBody(text: string): {
  mainParagraphs: string[];
  signatureLines: string[];
  quotedText: string;
} {
  let raw = String(text || "");

  // Fallback client-side MIME extraction if an older unparsed nested part slipped through
  if (raw.includes("Content-Type:") && raw.includes("--")) {
    const plainIdx = raw.search(/Content-Type:\s*text\/plain/i);
    if (plainIdx >= 0) {
      const sepMatch = /\r?\n\r?\n/.exec(raw.slice(plainIdx));
      if (sepMatch) {
        const afterHeader = raw.slice(plainIdx + sepMatch.index + sepMatch[0].length);
        const linesAfter = afterHeader.split(/\r?\n/);
        const endLineIdx = linesAfter.findIndex(
          (l) => l.trim().startsWith("--") && l.trim().length > 10
        );
        raw = (endLineIdx >= 0 ? linesAfter.slice(0, endLineIdx) : linesAfter).join("\n");
      }
    }
  }

  // Decode residual quoted-printable soft breaks and common hex artifacts
  raw = raw
    .replace(/=\r?\n/g, "")
    .replace(/=20(?=\s|$)/g, " ")
    .replace(/=09/g, "  ")
    .replace(/=3D/gi, "=");

  const cleanedLines: string[] = [];
  let skipBoundaryContinuation = false;
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (/^--[-A-Za-z0-9'()+_.,/:=?]+(?:--)?$/.test(trimmed)) {
      skipBoundaryContinuation = false;
      continue;
    }
    if (/^(Content-Type|Content-Transfer-Encoding|Content-Disposition|MIME-Version):/i.test(trimmed)) {
      skipBoundaryContinuation = true;
      continue;
    }
    if (skipBoundaryContinuation && /^(boundary|charset)=/i.test(trimmed)) {
      continue;
    }
    skipBoundaryContinuation = false;
    cleanedLines.push(line);
  }

  const normalized = cleanedLines
    .join("\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Separate quoted reply chain if present (supports multi-line "On ..., \nwrote:")
  let mainText = normalized;
  let quotedText = "";
  const linesForQuote = normalized.split("\n");
  for (let i = 1; i < linesForQuote.length; i += 1) {
    const curr = linesForQuote[i].trim();
    const prev = linesForQuote[i - 1].trim();
    const isOrigHeader = /^-{3,}\s*Original Message\s*-{3,}$/i.test(curr);
    const isSingleLineWrote = /^On .{8,180}wrote:$/i.test(curr);
    const isWrappedWrote = /^wrote:$/i.test(curr) && /^On .{8,180}$/i.test(prev);
    if (isOrigHeader || isSingleLineWrote || isWrappedWrote) {
      const cutIdx = isWrappedWrote ? i - 1 : i;
      if (cutIdx >= 1) {
        mainText = linesForQuote.slice(0, cutIdx).join("\n").trim();
        quotedText = linesForQuote.slice(cutIdx).join("\n").trim();
        break;
      }
    }
  }

  // Detect common email sign-off ("Thanks & regards", "Warm regards", "Best regards")
  const allLines = mainText.split("\n");
  let sigIdx = -1;
  for (let i = 1; i < allLines.length; i += 1) {
    const t = allLines[i].trim();
    if (/^(thanks\s*(?:&|and)?\s*regards|warm\s*regards|best\s*regards|kind\s*regards|sincerely|regards)\b/i.test(t)) {
      sigIdx = i;
      break;
    }
  }

  if (sigIdx > 0 && allLines.length - sigIdx <= 8) {
    const bodyPart = allLines.slice(0, sigIdx).join("\n").trim();
    const signatureLines = allLines
      .slice(sigIdx)
      .map((l) => l.trim())
      .filter(Boolean);
    return {
      mainParagraphs: bodyPart
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean),
      signatureLines,
      quotedText,
    };
  }

  return {
    mainParagraphs: mainText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean),
    signatureLines: [],
    quotedText,
  };
}

export function MailWorkspace() {
  const state = useAdminState();
  const canReadMessages = usePermission("messages:read");
  const canWriteMessages = usePermission("messages:write");
  const canReadInquiries = usePermission("inquiries:read");
  const canWriteInquiries = usePermission("inquiries:write");
  const canReadEvents = usePermission("events:read");
  const canWriteEvents = usePermission("events:write");
  const canReadFaculty = usePermission("faculty:read");
  const canWriteFaculty = usePermission("faculty:write");
  const canReadSettings = usePermission("settings:read");

  const [folder, setFolder] = useState<FolderKey>("inbox");
  const [composeOpen, setComposeOpen] = useState(false);
  const [composePresetMode, setComposePresetMode] = useState<"single" | "upload" | undefined>(
    undefined
  );
  const [composeSeed, setComposeSeed] = useState<{
    nonce: number;
    subject: string;
    body: string;
  }>({ nonce: 0, subject: "", body: "" });
  const [inboxSourceFilter, setInboxSourceFilter] = useState<InboxSourceFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  // Saved HTML Templates & Visual Studio state
  const [savedTemplates, setSavedTemplates] = useState<EmailTemplateRecord[]>([]);
  const [tplId, setTplId] = useState<string | undefined>(undefined);
  const [tplName, setTplName] = useState("Corporate Training Brief");
  const [tplCategory, setTplCategory] = useState("Training");
  const [tplSubject, setTplSubject] = useState(STARTER_HTML_TEMPLATES[0].subject);
  const [tplHtmlBody, setTplHtmlBody] = useState(STARTER_HTML_TEMPLATES[0].htmlBody);
  const [tplTab, setTplTab] = useState<"preview" | "design" | "html">("preview");
  const [tplViewport, setTplViewport] = useState<"desktop" | "mobile">("desktop");
  const [tplBusy, setTplBusy] = useState(false);
  const [tplFeedback, setTplFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [tplDesign, setTplDesign] = useState<HtmlLayoutDesignInput>({
    accentColor: "#0369a1",
    eyebrow: "EQ14 CORPORATE ADVISORY",
    headline: "Executive Capability & AI Programs for {{company}}",
    greeting: "Hello {{first_name}},",
    intro:
      "We partner with {{company}} to design high-impact corporate training workshops, leadership labs, and customised offsites.",
    highlightsText:
      "Role-based skill diagnostics & KPIs\nApplied AI workflows & case simulations\nPost-program executive impact debrief",
    ctaLabel: "Schedule a 15-Minute Discovery Call",
    ctaUrl: "https://www.equation14.com/contact",
    signOff: "Warm regards,\nTeam EQ14 · www.equation14.com",
  });

  // Live IMAP Inbox state
  const [imapMessages, setImapMessages] = useState<ImapInboxMessage[]>([]);
  const [imapConnected, setImapConnected] = useState(false);
  const [imapNotice, setImapNotice] = useState("");
  const [imapLoading, setImapLoading] = useState(true);

  // Queue state
  const [queueItems, setQueueItems] = useState<EmailQueueItem[]>([]);
  const [queueStats, setQueueStats] = useState<EmailQueueStats>(EMPTY_STATS);
  const [workerRunning, setWorkerRunning] = useState(false);
  const [queueBusy, setQueueBusy] = useState(false);

  // Inline Reply + Attachments + Note Edit state
  const replyAttachRef = useRef<HTMLInputElement>(null);
  const [replySubject, setReplySubject] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [replyAttachments, setReplyAttachments] = useState<EmailAttachmentInput[]>([]);
  const [sendingReply, setSendingReply] = useState(false);
  const [replyFeedback, setReplyFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [showQuotedThread, setShowQuotedThread] = useState(false);

  // AI Draft inline editing
  const [draftSubject, setDraftSubject] = useState("");
  const [draftBody, setDraftBody] = useState("");

  const syncMailboxAndQueue = async (withImap = true) => {
    const queuePromise = adminActions.fetchEmailQueue();
    const imapPromise = withImap ? adminActions.fetchEmailInbox(25) : null;
    if (withImap) setImapLoading(true);

    const qRes = await queuePromise;
    if (qRes.ok) {
      setQueueItems(qRes.items || []);
      setQueueStats(qRes.stats || EMPTY_STATS);
      setWorkerRunning(Boolean(qRes.workerRunning));
    }

    if (imapPromise) {
      const iRes = await imapPromise;
      setImapLoading(false);
      if (iRes.ok) {
        setImapMessages(iRes.messages || []);
        setImapConnected(Boolean(iRes.connected));
        setImapNotice(iRes.notice || "");
      }
    }
  };

  useEffect(() => {
    let active = true;
    adminActions.fetchEmailQueue().then((res) => {
      if (!active || !res.ok) return;
      setQueueItems(res.items || []);
      setQueueStats(res.stats || EMPTY_STATS);
      setWorkerRunning(Boolean(res.workerRunning));
    });
    adminActions.fetchEmailTemplates().then((res) => {
      if (!active || !res.ok) return;
      setSavedTemplates(res.templates || []);
    });
    adminActions.fetchEmailInbox(25).then((res) => {
      if (!active) return;
      setImapLoading(false);
      if (res.ok) {
        setImapMessages(res.messages || []);
        setImapConnected(Boolean(res.connected));
        setImapNotice(res.notice || "");
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!workerRunning) return;
    const id = setInterval(() => {
      adminActions.fetchEmailQueue().then((res) => {
        if (!res.ok) return;
        setQueueItems(res.items || []);
        setQueueStats(res.stats || EMPTY_STATS);
        setWorkerRunning(Boolean(res.workerRunning));
      });
    }, 2500);
    return () => clearInterval(id);
  }, [workerRunning]);

  // Unified Inbox Feed: Live IMAP Mailbox + Website Contact, Training, Events & Faculty Inquiries
  const unifiedInbox = useMemo<UnifiedInboxEntry[]>(() => {
    const entries: UnifiedInboxEntry[] = [];

    for (const msg of imapMessages) {
      entries.push({
        key: `imap:${msg.id}`,
        source: "imap",
        sourceId: msg.id,
        senderName: msg.fromName || msg.fromEmail,
        senderEmail: msg.fromEmail,
        subject: msg.subject,
        snippet: msg.snippet,
        body: msg.body,
        status: msg.unread ? "Unread" : "Read",
        notes: "",
        unread: msg.unread,
        createdAt: msg.receivedAt,
        metaPairs: [
          ...(msg.to ? [{ label: "To", value: msg.to }] : []),
          { label: "Source", value: "Live IMAP Mailbox" },
        ],
      });
    }

    if (canReadMessages) {
      for (const item of state.generalInquiries) {
        entries.push({
          key: `contact:${item.id}`,
          source: "contact",
          sourceId: item.id,
          senderName: item.fullName,
          senderEmail: item.email,
          senderPhone: item.phone,
          subject: `Contact Message from ${item.fullName}`,
          snippet: item.message.replace(/\s+/g, " ").slice(0, 140),
          body: item.message || "(No message body)",
          status: item.status,
          notes: item.notes || "",
          unread: item.status === "New",
          createdAt: item.createdAt,
          metaPairs: [
            ...(item.phone ? [{ label: "Phone", value: item.phone }] : []),
            { label: "ID", value: item.id },
          ],
        });
      }
    }

    if (canReadInquiries) {
      for (const item of state.trainingInquiries) {
        const subjectLine = `${item.trainingRequired || "Corporate Training"} — ${
          item.company || item.fullName
        }`;
        entries.push({
          key: `training:${item.id}`,
          source: "training",
          sourceId: item.id,
          senderName: item.fullName,
          senderEmail: item.email,
          senderPhone: item.phone,
          companyOrOrg: item.company,
          subject: subjectLine,
          snippet:
            item.message ||
            `${item.topics || item.trainingRequired} · ${item.trainingMode} · ${item.location || ""}`,
          body:
            item.message ||
            `Request for ${item.trainingRequired} (${item.trainingMode})${
              item.topics ? ` covering ${item.topics}` : ""
            }.`,
          status: item.status,
          notes: item.notes || "",
          unread: item.status === "New",
          createdAt: item.createdAt,
          metaPairs: [
            ...(item.company ? [{ label: "Company", value: item.company }] : []),
            ...(item.designation ? [{ label: "Role", value: item.designation }] : []),
            ...(item.trainingMode ? [{ label: "Mode", value: item.trainingMode }] : []),
            ...(item.employees ? [{ label: "Team Size", value: item.employees }] : []),
            ...(item.location ? [{ label: "Location", value: item.location }] : []),
            ...(item.topics ? [{ label: "Topics", value: item.topics }] : []),
          ],
        });
      }
    }

    if (canReadEvents) {
      for (const item of state.eventInquiries) {
        entries.push({
          key: `event:${item.id}`,
          source: "event",
          sourceId: item.id,
          senderName: item.fullName,
          senderEmail: item.email,
          senderPhone: item.phone,
          companyOrOrg: item.company,
          subject: `${item.eventType || "Corporate Event"} — ${item.company || item.fullName}`,
          snippet:
            item.message ||
            `${item.eventType} · ${item.attendees || "Group"} · ${item.location || ""}`,
          body:
            item.message ||
            `Corporate Canvas request for ${item.eventType} (${item.attendees || "attendees TBD"}) at ${
              item.location || "location TBD"
            }.`,
          status: item.status,
          notes: item.notes || "",
          unread: item.status === "New",
          createdAt: item.createdAt,
          metaPairs: [
            ...(item.company ? [{ label: "Company", value: item.company }] : []),
            ...(item.eventType ? [{ label: "Event Type", value: item.eventType }] : []),
            ...(item.attendees ? [{ label: "Attendees", value: item.attendees }] : []),
            ...(item.preferredDate ? [{ label: "Date", value: item.preferredDate }] : []),
            ...(item.location ? [{ label: "Location", value: item.location }] : []),
            ...(item.budgetRange ? [{ label: "Budget", value: item.budgetRange }] : []),
          ],
        });
      }
    }

    if (canReadFaculty) {
      for (const item of state.resourceApplications) {
        entries.push({
          key: `faculty:${item.id}`,
          source: "faculty",
          sourceId: item.id,
          senderName: item.fullName,
          senderEmail: item.email,
          senderPhone: item.mobile,
          companyOrOrg: item.currentOrganization,
          subject: `${item.engagementType} Application — ${item.expertise || item.fullName}`,
          snippet:
            item.bio ||
            `${item.currentDesignation} · ${item.totalExperience} · ${item.expertise}`,
          body:
            item.bio ||
            `${item.engagementType} application (${item.trainingMode}) with expertise in ${item.expertise}.`,
          status: item.status,
          notes: item.notes || "",
          unread: item.status === "Pending Review",
          createdAt: item.createdAt,
          metaPairs: [
            ...(item.currentOrganization ? [{ label: "Org", value: item.currentOrganization }] : []),
            ...(item.currentDesignation ? [{ label: "Role", value: item.currentDesignation }] : []),
            ...(item.expertise ? [{ label: "Expertise", value: item.expertise }] : []),
            ...(item.totalExperience ? [{ label: "Experience", value: item.totalExperience }] : []),
            ...(item.currentLocation ? [{ label: "Location", value: item.currentLocation }] : []),
          ],
        });
      }
    }

    return entries.sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  }, [
    imapMessages,
    state.generalInquiries,
    state.trainingInquiries,
    state.eventInquiries,
    state.resourceApplications,
    canReadMessages,
    canReadInquiries,
    canReadEvents,
    canReadFaculty,
  ]);

  const unreadInboxCount = useMemo(
    () => unifiedInbox.filter((e) => e.unread).length,
    [unifiedInbox]
  );

  const filteredInbox = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedInbox.filter((entry) => {
      if (inboxSourceFilter === "unread" && !entry.unread) return false;
      if (
        inboxSourceFilter !== "all" &&
        inboxSourceFilter !== "unread" &&
        entry.source !== inboxSourceFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        entry.senderName.toLowerCase().includes(q) ||
        entry.senderEmail.toLowerCase().includes(q) ||
        entry.subject.toLowerCase().includes(q) ||
        (entry.companyOrOrg || "").toLowerCase().includes(q) ||
        entry.body.toLowerCase().includes(q)
      );
    });
  }, [unifiedInbox, inboxSourceFilter, searchQuery]);

  const folderQueueItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return queueItems.filter((item) => {
      if (folder === "queue" && item.status !== "queued" && item.status !== "sending") return false;
      if (folder === "sent" && item.status !== "sent") return false;
      if (folder === "rejected" && item.status !== "rejected" && item.status !== "failed") {
        return false;
      }
      if (!q) return true;
      return (
        item.recipientEmail.toLowerCase().includes(q) ||
        item.recipientName.toLowerCase().includes(q) ||
        item.company.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q)
      );
    });
  }, [queueItems, folder, searchQuery]);

  const activeInboxEntry = useMemo(() => {
    if (folder !== "inbox" || composeOpen) return null;
    return (
      filteredInbox.find((e) => e.key === selectedKey) || filteredInbox[0] || null
    );
  }, [folder, composeOpen, filteredInbox, selectedKey]);

  const combinedTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: Array<{
      key: string;
      id?: string;
      name: string;
      category: string;
      subject: string;
      htmlBody: string;
      accentColor: string;
      isCustom: boolean;
    }> = [
      ...savedTemplates.map((t) => ({
        key: `tpl:${t.id}`,
        id: t.id,
        name: t.name,
        category: t.category || "Custom",
        subject: t.subject,
        htmlBody: t.htmlBody,
        accentColor: t.accentColor || "#0369a1",
        isCustom: true,
      })),
      ...STARTER_HTML_TEMPLATES.map((t) => ({
        key: `tpl:${t.id}`,
        id: undefined,
        name: t.name,
        category: t.category,
        subject: t.subject,
        htmlBody: t.htmlBody,
        accentColor: t.accentColor,
        isCustom: false,
      })),
    ];
    if (!q) return list;
    return list.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q)
    );
  }, [savedTemplates, searchQuery]);

  const activeQueueItem = useMemo(() => {
    if (folder === "inbox" || folder === "templates" || composeOpen) return null;
    return (
      folderQueueItems.find((i) => `q:${i.id}` === selectedKey) ||
      folderQueueItems[0] ||
      null
    );
  }, [folder, composeOpen, folderQueueItems, selectedKey]);

  const selectInboxEntry = (entry: UnifiedInboxEntry) => {
    setComposeOpen(false);
    setSelectedKey(entry.key);
    setMobileShowDetail(true);
    setShowQuotedThread(false);
    setReplySubject(entry.subject.startsWith("Re:") ? entry.subject : `Re: ${entry.subject}`);
    setReplyBody("");
    setReplyAttachments([]);
    setReplyFeedback(null);
    setNoteDraft(entry.notes || "");
  };

  const selectQueueItem = (item: EmailQueueItem) => {
    setComposeOpen(false);
    setSelectedKey(`q:${item.id}`);
    setMobileShowDetail(true);
    setDraftSubject(item.subject);
    setDraftBody(item.body);
    setReplyFeedback(null);
  };

  const openCompose = (
    presetMode?: "single" | "upload",
    prefill?: { subject?: string; body?: string }
  ) => {
    setComposePresetMode(presetMode);
    if (prefill) {
      setComposeSeed((prev) => ({
        nonce: prev.nonce + 1,
        subject: prefill.subject || "",
        body: prefill.body || "",
      }));
    } else {
      setComposeSeed((prev) => ({
        nonce: prev.nonce + 1,
        subject: "",
        body: "",
      }));
    }
    setComposeOpen(true);
    setMobileShowDetail(true);
  };

  const canModifyEntry = (entry: UnifiedInboxEntry) => {
    if (entry.source === "contact") return canWriteMessages;
    if (entry.source === "training") return canWriteInquiries;
    if (entry.source === "event") return canWriteEvents;
    if (entry.source === "faculty") return canWriteFaculty;
    return false;
  };

  const handleUpdateInboxEntry = (
    entry: UnifiedInboxEntry,
    patch: { status?: string; notes?: string }
  ) => {
    if (entry.source === "contact") {
      adminActions.updateGeneralInquiry(entry.sourceId, {
        status: patch.status as GeneralInquiryStatus | undefined,
        notes: patch.notes,
      });
    } else if (entry.source === "training") {
      adminActions.updateTrainingInquiry(entry.sourceId, {
        status: patch.status as InquiryStatus | undefined,
        notes: patch.notes,
      });
    } else if (entry.source === "event") {
      adminActions.updateEventInquiry(entry.sourceId, {
        status: patch.status as EventStatus | undefined,
        notes: patch.notes,
      });
    } else if (entry.source === "faculty") {
      adminActions.updateFacultyApplication(entry.sourceId, {
        status: patch.status as FacultyStatus | undefined,
        notes: patch.notes,
      });
    }
  };

  const handleDeleteInboxEntry = (entry: UnifiedInboxEntry) => {
    if (entry.source === "contact") adminActions.deleteGeneralInquiry(entry.sourceId);
    else if (entry.source === "training") adminActions.deleteTrainingInquiry(entry.sourceId);
    else if (entry.source === "event") adminActions.deleteEventInquiry(entry.sourceId);
    else if (entry.source === "faculty") adminActions.deleteFacultyApplication(entry.sourceId);
    setSelectedKey(null);
    setMobileShowDetail(false);
  };

  const handleSendReply = async () => {
    if (!activeInboxEntry) return;
    const toEmail = activeInboxEntry.senderEmail.trim();
    if (!toEmail) {
      setReplyFeedback({ tone: "error", text: "No email address on this inquiry." });
      return;
    }
    const cleanSub =
      replySubject.trim() ||
      (activeInboxEntry.subject.startsWith("Re:")
        ? activeInboxEntry.subject
        : `Re: ${activeInboxEntry.subject}`);
    if (!replyBody.trim()) {
      setReplyFeedback({ tone: "error", text: "Write a reply message before sending." });
      return;
    }

    setSendingReply(true);
    setReplyFeedback(null);

    const res = await adminActions.sendEmails({
      mode: "single",
      recipientEmails: [toEmail],
      subject: cleanSub,
      body: replyBody.trim(),
      attachments: replyAttachments,
    });

    setSendingReply(false);
    if (!res.ok || (res.sentCount ?? 0) === 0) {
      const firstErr = res.details?.find((d) => !d.success && d.error)?.error;
      setReplyFeedback({
        tone: "error",
        text: firstErr || res.error || "Failed to send reply. Check Mail Settings.",
      });
      return;
    }

    // Automatically mark inquiry as replied / in progress when replying from Inbox
    if (canModifyEntry(activeInboxEntry)) {
      const stampedNote = [
        activeInboxEntry.notes,
        `[Replied via Mail on ${new Date().toLocaleDateString("en-IN")}]: ${cleanSub}`,
      ]
        .filter(Boolean)
        .join("\n");
      const nextStatus =
        activeInboxEntry.source === "contact"
          ? "Replied"
          : activeInboxEntry.source === "training" && activeInboxEntry.status === "New"
            ? "In Review"
            : activeInboxEntry.source === "event" && activeInboxEntry.status === "New"
              ? "Scoping"
              : activeInboxEntry.status;
      handleUpdateInboxEntry(activeInboxEntry, { status: nextStatus, notes: stampedNote });
      setNoteDraft(stampedNote);
    }

    setReplyBody("");
    setReplyAttachments([]);
    setReplyFeedback({ tone: "success", text: `Reply sent to ${toEmail}.` });
    void syncMailboxAndQueue(false);
  };

  const statusOptionsFor = (source: UnifiedInboxEntry["source"]): string[] => {
    if (source === "contact") return CONTACT_STATUSES;
    if (source === "training") return TRAINING_STATUSES;
    if (source === "event") return EVENT_STATUSES;
    if (source === "faculty") return FACULTY_STATUSES;
    return [];
  };

  const activeSubjectValue =
    activeQueueItem && selectedKey === `q:${activeQueueItem.id}`
      ? draftSubject
      : activeQueueItem?.subject || "";
  const activeBodyValue =
    activeQueueItem && selectedKey === `q:${activeQueueItem.id}`
      ? draftBody
      : activeQueueItem?.body || "";

  const activeReplySubject =
    activeInboxEntry && selectedKey === activeInboxEntry.key
      ? replySubject
      : activeInboxEntry
        ? activeInboxEntry.subject.startsWith("Re:")
          ? activeInboxEntry.subject
          : `Re: ${activeInboxEntry.subject}`
        : "";
  const activeNoteDraft =
    activeInboxEntry && selectedKey === activeInboxEntry.key
      ? noteDraft
      : activeInboxEntry?.notes || "";

  return (
    <div className="adm-card flex min-h-[540px] flex-col overflow-hidden rounded-2xl border border-[var(--eq-border-strong)] shadow-sm lg:h-[calc(100vh-7.5rem)]">
      {/* Top Mailbox Bar */}
      <div className="adm-surface-muted flex flex-wrap items-center justify-between gap-3 border-b border-[var(--eq-border)] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="adm-accent-soft inline-flex h-8 w-8 items-center justify-center rounded-lg">
            <Mail className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-sm font-bold tracking-tight">Mail &amp; Unified Inbox</h1>
            <p className="adm-text-subtle text-[11px]">
              {imapConnected
                ? "Live IMAP Inbox + Website Inquiries & AI Queue"
                : "Website Inquiries + AI Outreach Queue"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void syncMailboxAndQueue(true)}
            disabled={imapLoading}
            className="adm-card inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold hover:border-[var(--eq-accent)]"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", imapLoading && "animate-spin")} aria-hidden="true" />
            <span>Sync</span>
          </button>

          {canReadSettings && (
            <Link
              href="/settings"
              className="adm-card inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold hover:border-[var(--eq-accent)]"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Settings</span>
            </Link>
          )}
        </div>
      </div>

      {/* 3-Pane Split Body */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[176px_280px_minmax(0,1fr)] xl:grid-cols-[192px_312px_minmax(0,1fr)]">
        {/* LEFT PANE: Folders + Compose CTA + Live Stats */}
        <aside className="flex flex-col justify-between border-b border-[var(--eq-border)] bg-[var(--eq-surface-muted)]/40 p-3.5 lg:border-r lg:border-b-0">
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => openCompose("single")}
              className="adm-btn-primary inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold shadow-sm"
            >
              <PenSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Compose</span>
            </button>

            <nav aria-label="Mail folders" className="grid grid-cols-2 gap-1 lg:grid-cols-1">
              {(
                [
                  {
                    key: "inbox",
                    label: "Inbox",
                    icon: Inbox,
                    count: unifiedInbox.length,
                    badgeHighlight: unreadInboxCount > 0 ? `${unreadInboxCount} new` : String(unifiedInbox.length),
                  },
                  {
                    key: "queue",
                    label: "AI Queue",
                    icon: Sparkles,
                    count: queueStats.queued,
                    badgeHighlight: String(queueStats.queued),
                  },
                  {
                    key: "templates",
                    label: "Templates",
                    icon: LayoutTemplate,
                    count: savedTemplates.length + STARTER_HTML_TEMPLATES.length,
                    badgeHighlight: String(savedTemplates.length + STARTER_HTML_TEMPLATES.length),
                  },
                  {
                    key: "sent",
                    label: "Sent",
                    icon: Send,
                    count: queueStats.sent,
                    badgeHighlight: String(queueStats.sent),
                  },
                  {
                    key: "rejected",
                    label: "Rejected",
                    icon: XCircle,
                    count: queueStats.rejected,
                    badgeHighlight: String(queueStats.rejected),
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = folder === item.key && !composeOpen;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setFolder(item.key);
                      setComposeOpen(false);
                      setSelectedKey(null);
                      setMobileShowDetail(false);
                    }}
                    className={cn(
                      "flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-colors",
                      active
                        ? "adm-pill-active"
                        : "adm-text-muted hover:bg-[var(--eq-accent-soft)]/50 hover:text-[var(--eq-ink)]"
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    <span
                      className={cn(
                        "font-mono-num rounded-full px-1.5 py-0.5 text-[10px]",
                        active ? "bg-white/20" : "adm-surface-muted"
                      )}
                    >
                      {item.badgeHighlight}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Compact Live Queue Counters */}
          <div className="adm-surface-muted mt-3 hidden rounded-xl border p-3 text-[11px] lg:block">
            <p className="adm-text-subtle font-bold tracking-wider uppercase">Queue Stats</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div>
                <span className="adm-text-subtle block text-[10px]">Sent</span>
                <strong className="font-mono-num text-emerald-600">{queueStats.sent}</strong>
              </div>
              <div>
                <span className="adm-text-subtle block text-[10px]">In Queue</span>
                <strong className="font-mono-num text-sky-600">{queueStats.queued}</strong>
              </div>
              <div>
                <span className="adm-text-subtle block text-[10px]">Rejected</span>
                <strong className="font-mono-num text-rose-600">{queueStats.rejected}</strong>
              </div>
              <div>
                <span className="adm-text-subtle block text-[10px]">Remaining</span>
                <strong className="font-mono-num">{queueStats.remaining}</strong>
              </div>
            </div>
          </div>
        </aside>

        {/* MIDDLE PANE: Thread / Queue List */}
        <section
          className={cn(
            "flex min-h-0 flex-col border-b border-[var(--eq-border)] lg:border-r lg:border-b-0",
            mobileShowDetail && "hidden lg:flex"
          )}
        >
          {/* Search + Source Filter Bar */}
          <div className="space-y-2.5 border-b border-[var(--eq-border)] px-3.5 py-3">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="adm-text-subtle pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  folder === "inbox"
                    ? "Search inbox..."
                    : folder === "templates"
                      ? "Search templates..."
                      : "Search queue..."
                }
                className="adm-surface-muted h-9 w-full rounded-xl border pr-3 pl-8.5 text-xs outline-none focus:border-[var(--eq-accent)]"
              />
            </div>

            {folder === "inbox" ? (
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "unread", label: `Unread (${unreadInboxCount})` },
                    ...(imapConnected ? [{ id: "imap" as const, label: "Mailbox" }] : []),
                    ...(canReadMessages ? [{ id: "contact" as const, label: "Contact" }] : []),
                    ...(canReadInquiries ? [{ id: "training" as const, label: "Training" }] : []),
                    ...(canReadEvents ? [{ id: "event" as const, label: "Events" }] : []),
                    ...(canReadFaculty ? [{ id: "faculty" as const, label: "Faculty" }] : []),
                  ] satisfies Array<{ id: InboxSourceFilter; label: string }>
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setInboxSourceFilter(chip.id)}
                    className={cn(
                      "cursor-pointer whitespace-nowrap rounded-lg px-2 py-0.5 text-[10.5px] font-semibold transition-colors",
                      inboxSourceFilter === chip.id
                        ? "adm-pill-active"
                        : "adm-surface-muted adm-text-subtle hover:text-[var(--eq-ink)]"
                    )}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            ) : folder === "queue" ? (
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap gap-1.5">
                  {queueStats.queued > 0 && (
                    <>
                      <button
                        type="button"
                        disabled={queueBusy || workerRunning}
                        onClick={async () => {
                          setQueueBusy(true);
                          const res = await adminActions.approveEmailQueue({});
                          setQueueBusy(false);
                          if (res.ok) {
                            setQueueItems(res.items || []);
                            setQueueStats(res.stats || EMPTY_STATS);
                            setWorkerRunning(Boolean(res.workerRunning));
                          } else if (res.error) {
                            setReplyFeedback({ tone: "error", text: res.error });
                          }
                        }}
                        className="adm-btn-primary inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2.5 text-[11px] font-bold disabled:opacity-50"
                      >
                        <Send className="h-3 w-3" aria-hidden="true" />
                        <span>Send All ({queueStats.queued})</span>
                      </button>
                      <button
                        type="button"
                        disabled={queueBusy}
                        onClick={async () => {
                          setQueueBusy(true);
                          const res = await adminActions.rejectEmailQueue();
                          setQueueBusy(false);
                          if (res.ok) {
                            setQueueItems(res.items || []);
                            setQueueStats(res.stats || EMPTY_STATS);
                          }
                        }}
                        className="adm-surface-muted inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-semibold text-rose-600"
                      >
                        <span>Reject All</span>
                      </button>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => openCompose("upload")}
                  className="adm-accent-text cursor-pointer text-[11px] font-semibold hover:underline"
                >
                  + AI CSV/Excel
                </button>
              </div>
            ) : folder === "templates" ? (
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="adm-text-subtle font-semibold">
                  {combinedTemplates.length} HTML design{combinedTemplates.length === 1 ? "" : "s"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTplId(undefined);
                    setTplName("New Custom Campaign");
                    setTplCategory("Custom");
                    setTplSubject("Executive Capability Partnership — {{company}}");
                    setTplHtmlBody(buildDesignedHtmlEmail(tplDesign));
                    setTplTab("design");
                    setTplFeedback(null);
                    setSelectedKey("tpl:new");
                    setMobileShowDetail(true);
                  }}
                  className="adm-accent-text cursor-pointer font-bold hover:underline"
                >
                  + Design New
                </button>
              </div>
            ) : (
              (queueStats.sent > 0 || queueStats.rejected > 0) && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={queueBusy}
                    onClick={async () => {
                      setQueueBusy(true);
                      const res = await adminActions.clearEmailQueueHistory();
                      setQueueBusy(false);
                      if (res.ok) {
                        setQueueItems(res.items || []);
                        setQueueStats(res.stats || EMPTY_STATS);
                      }
                    }}
                    className="adm-text-subtle hover:text-rose-600 cursor-pointer text-[11px] font-semibold"
                  >
                    Clear {folder} history
                  </button>
                </div>
              )
            )}
          </div>

          {/* Scrollable Thread List */}
          <div className="min-h-0 flex-1 divide-y divide-[var(--eq-border)] overflow-y-auto">
            {folder === "inbox" ? (
              filteredInbox.length === 0 ? (
                <div className="p-8 text-center text-xs">
                  <p className="adm-text-subtle">No messages in Inbox for this filter.</p>
                  {!imapConnected && imapNotice && (
                    <p className="adm-text-subtle mt-2 text-[11px]">{imapNotice}</p>
                  )}
                </div>
              ) : (
                filteredInbox.map((entry) => {
                  const selected = activeInboxEntry?.key === entry.key && !composeOpen;
                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => selectInboxEntry(entry)}
                      className={cn(
                        "group flex w-full cursor-pointer items-start gap-3 border-l-[3px] px-4 py-3.5 text-left transition-all",
                        selected
                          ? "border-l-[var(--eq-accent)] bg-[var(--eq-accent-soft)]/65"
                          : "border-l-transparent hover:bg-[var(--eq-surface-muted)]"
                      )}
                    >
                      <div className="relative mt-0.5 shrink-0">
                        <span
                          className={cn(
                            "inline-flex h-9 w-9 items-center justify-center rounded-xl text-[11px] font-bold tracking-tight",
                            selected
                              ? "bg-[var(--eq-accent)] text-white"
                              : "adm-surface-muted adm-text-muted border border-[var(--eq-border)]"
                          )}
                        >
                          {initialsFrom(entry.senderName, entry.senderEmail)}
                        </span>
                        {entry.unread && (
                          <span
                            aria-label="Unread"
                            className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--eq-surface)] bg-[var(--eq-accent)]"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={cn(
                              "truncate text-[13px] leading-tight",
                              entry.unread ? "font-bold text-[var(--eq-ink)]" : "font-semibold"
                            )}
                          >
                            {entry.senderName}
                          </span>
                          <span className="font-mono-num adm-text-subtle shrink-0 text-[10.5px]">
                            {formatShortDate(entry.createdAt)}
                          </span>
                        </div>

                        <p
                          className={cn(
                            "mt-1 line-clamp-1 text-xs leading-snug",
                            entry.unread ? "font-semibold text-[var(--eq-ink)]" : "adm-text-muted font-medium"
                          )}
                        >
                          {entry.subject}
                        </p>

                        <p className="adm-text-subtle mt-0.5 line-clamp-1 text-[11.5px] leading-snug">
                          {entry.snippet || "No preview text"}
                        </p>

                        <div className="mt-2 flex items-center gap-1.5 text-[10px]">
                          <span
                            className={cn(
                              "rounded-md border px-1.5 py-0.5 font-semibold whitespace-nowrap",
                              sourceBadgeTone(entry.source)
                            )}
                          >
                            {sourceBadgeLabel(entry.source)}
                          </span>
                          <span
                            className={cn(
                              "rounded-md px-1.5 py-0.5 font-semibold whitespace-nowrap",
                              statusPillTone(entry.status)
                            )}
                          >
                            {entry.status}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )
            ) : folder === "templates" ? (
              combinedTemplates.length === 0 ? (
                <div className="p-8 text-center text-xs">
                  <p className="adm-text-subtle">No matching templates.</p>
                </div>
              ) : (
                combinedTemplates.map((tpl) => {
                  const active = selectedKey === tpl.key && !composeOpen;
                  return (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => {
                        setComposeOpen(false);
                        setSelectedKey(tpl.key);
                        setTplId(tpl.id);
                        setTplName(tpl.name);
                        setTplCategory(tpl.category);
                        setTplSubject(tpl.subject);
                        setTplHtmlBody(tpl.htmlBody);
                        setTplTab("preview");
                        setTplFeedback(null);
                        setMobileShowDetail(true);
                      }}
                      className={cn(
                        "block w-full cursor-pointer border-l-[3px] px-4 py-3 text-left transition-colors",
                        active
                          ? "border-l-[var(--eq-accent)] bg-[var(--eq-accent-soft)]/65"
                          : "border-l-transparent hover:bg-[var(--eq-surface-muted)]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: tpl.accentColor }}
                          />
                          <span className="truncate text-xs font-bold">{tpl.name}</span>
                        </span>
                        <span
                          className={cn(
                            "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold",
                            tpl.isCustom
                              ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                              : "adm-surface-muted adm-text-subtle border border-[var(--eq-border)]"
                          )}
                        >
                          {tpl.isCustom ? "Saved" : "Starter"}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-medium">{tpl.subject}</p>
                      <p className="adm-text-subtle mt-0.5 text-[10.5px]">{tpl.category}</p>
                    </button>
                  );
                })
              )
            ) : folderQueueItems.length === 0 ? (
              <div className="p-8 text-center text-xs">
                <p className="adm-text-subtle">No messages in {folder}.</p>
                {folder === "queue" && (
                  <button
                    type="button"
                    onClick={() => openCompose("upload")}
                    className="adm-btn-primary mt-3 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Upload Excel / CSV for AI</span>
                  </button>
                )}
              </div>
            ) : (
              folderQueueItems.map((item) => {
                const selected = activeQueueItem?.id === item.id && !composeOpen;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectQueueItem(item)}
                    className={cn(
                      "block w-full cursor-pointer px-4 py-3 text-left transition-colors",
                      selected
                        ? "bg-[var(--eq-accent-soft)] border-l-2 border-[var(--eq-accent)]"
                        : "hover:bg-[var(--eq-surface-muted)]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">
                        {item.recipientName || item.recipientEmail}
                      </span>
                      <span className="adm-text-subtle shrink-0 text-[10.5px]">
                        {formatShortDate(item.sentAt || item.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-medium">{item.subject}</p>
                    <p className="adm-text-subtle mt-0.5 truncate text-[11px]">
                      {item.error || item.company || item.recipientEmail}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-semibold capitalize",
                          item.status === "sent" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                          (item.status === "queued" || item.status === "sending") &&
                            "bg-sky-500/15 text-sky-700 dark:text-sky-300",
                          (item.status === "rejected" || item.status === "failed") &&
                            "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        )}
                      >
                        {item.status === "queued"
                          ? item.approved
                            ? "Queued"
                            : "Awaiting Approval"
                          : item.status}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT PANE: Compose / Message Reader + Reply / Queue Detail */}
        <section
          className={cn(
            "flex min-h-0 flex-col overflow-y-auto bg-[var(--eq-surface-muted)]/30 p-3 sm:p-4",
            !mobileShowDetail && "hidden lg:flex"
          )}
        >
          {mobileShowDetail && (
            <button
              type="button"
              onClick={() => {
                setComposeOpen(false);
                setMobileShowDetail(false);
              }}
              className="adm-surface-muted mb-3 inline-flex h-8 w-fit cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold lg:hidden"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to List</span>
            </button>
          )}

          {composeOpen ? (
            <BulkEmailSender
              key={`${composePresetMode || "default"}-${composeSeed.nonce}`}
              variant="embedded"
              hideWorkspaceChrome
              initialRecipientMode={composePresetMode}
              initialSubject={composeSeed.subject}
              initialBody={composeSeed.body}
              savedTemplates={savedTemplates}
              onTemplatesChanged={(next) => setSavedTemplates(next)}
              onQueueUpdated={(payload) => {
                if (payload.stats) setQueueStats(payload.stats);
                if (payload.items) setQueueItems(payload.items);
                setWorkerRunning(Boolean(payload.workerRunning));
              }}
              allLeads={state.crmLeads}
              currentUserEmail={state.currentUser?.email || ""}
            />
          ) : folder === "templates" ? (
            /* VISUAL HTML TEMPLATE STUDIO — pinned header/footer so all actions stay visible at 100% zoom */
            <div className="adm-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--eq-border-strong)] shadow-sm">
              {/* Compact Pinned Studio Header */}
              <div className="adm-surface-muted flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--eq-border)] px-4 py-2.5">
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold">HTML Email Template Designer</h2>
                  <p className="adm-text-subtle truncate text-[11px]">
                    Supports <code className="font-mono">{"{{first_name}}"}</code>,{" "}
                    <code className="font-mono">{"{{company}}"}</code> merge tags
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openCompose("single", { subject: tplSubject, body: tplHtmlBody })}
                    className="adm-card inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold hover:border-[var(--eq-accent)]"
                  >
                    <PenSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Use in Compose</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCompose("upload", { subject: tplSubject, body: tplHtmlBody })}
                    className="adm-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-bold"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bulk Excel / CSV</span>
                  </button>
                </div>
              </div>

              {/* Scrollable Editor / Preview Middle */}
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 sm:p-4 text-xs">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1.1fr_0.7fr_1.4fr]">
                  <div>
                    <label className="adm-text-subtle mb-1 block font-semibold">Template Name</label>
                    <input
                      type="text"
                      value={tplName}
                      onChange={(e) => setTplName(e.target.value)}
                      placeholder="Template title..."
                      className="adm-surface-muted h-8 w-full rounded-lg border px-2.5 text-xs font-semibold outline-none"
                    />
                  </div>
                  <div>
                    <label className="adm-text-subtle mb-1 block font-semibold">Category</label>
                    <input
                      type="text"
                      value={tplCategory}
                      onChange={(e) => setTplCategory(e.target.value)}
                      placeholder="Training / Events"
                      className="adm-surface-muted h-8 w-full rounded-lg border px-2.5 text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="adm-text-subtle mb-1 block font-semibold">Email Subject Line</label>
                    <input
                      type="text"
                      value={tplSubject}
                      onChange={(e) => setTplSubject(e.target.value)}
                      placeholder="Subject line..."
                      className="adm-surface-muted h-8 w-full rounded-lg border px-2.5 text-xs font-medium outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[var(--eq-border)] py-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { key: "preview", label: "Live Preview", icon: Eye },
                        { key: "design", label: "Visual Card Builder", icon: LayoutTemplate },
                        { key: "html", label: "HTML Source", icon: PenSquare },
                      ] as const
                    ).map((t) => {
                      const Icon = t.icon;
                      return (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => setTplTab(t.key)}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold",
                            tplTab === t.key ? "adm-pill-active" : "adm-surface-muted adm-text-subtle"
                          )}
                        >
                          <Icon className="h-3 w-3" aria-hidden="true" />
                          <span>{t.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {tplTab === "preview" && (
                    <div className="flex items-center gap-1 rounded-md border border-[var(--eq-border)] p-0.5">
                      <button
                        type="button"
                        onClick={() => setTplViewport("desktop")}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold",
                          tplViewport === "desktop" ? "adm-pill-active" : "adm-text-subtle"
                        )}
                      >
                        <Monitor className="h-3 w-3" aria-hidden="true" />
                        <span>Desktop</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTplViewport("mobile")}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold",
                          tplViewport === "mobile" ? "adm-pill-active" : "adm-text-subtle"
                        )}
                      >
                        <Smartphone className="h-3 w-3" aria-hidden="true" />
                        <span>Mobile</span>
                      </button>
                    </div>
                  )}
                </div>

                {tplTab === "preview" && (
                  <div
                    className={cn(
                      "mx-auto overflow-hidden rounded-xl border border-[var(--eq-border)] bg-white",
                      tplViewport === "mobile" ? "max-w-[390px]" : "w-full"
                    )}
                  >
                    <iframe
                      title="Template preview"
                      sandbox=""
                      srcDoc={buildSandboxedEmailHtml(tplHtmlBody)}
                      className="h-72 w-full bg-white xl:h-80"
                    />
                  </div>
                )}

                {tplTab === "design" && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div>
                        <label className="adm-text-subtle mb-1 block font-semibold">Accent Color</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={tplDesign.accentColor}
                            onChange={(e) =>
                              setTplDesign((prev) => ({ ...prev, accentColor: e.target.value }))
                            }
                            className="h-8 w-10 cursor-pointer rounded-lg border border-[var(--eq-border)]"
                          />
                          <input
                            type="text"
                            value={tplDesign.accentColor}
                            onChange={(e) =>
                              setTplDesign((prev) => ({ ...prev, accentColor: e.target.value }))
                            }
                            className="adm-surface-muted h-8 flex-1 rounded-lg border px-2 font-mono text-xs"
                          />
                        </div>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="adm-text-subtle mb-1 block font-semibold">Eyebrow</label>
                        <input
                          type="text"
                          value={tplDesign.eyebrow}
                          onChange={(e) =>
                            setTplDesign((prev) => ({ ...prev, eyebrow: e.target.value }))
                          }
                          className="adm-surface-muted h-8 w-full rounded-lg border px-2.5 text-xs"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="adm-text-subtle mb-1 block font-semibold">Headline</label>
                        <input
                          type="text"
                          value={tplDesign.headline}
                          onChange={(e) =>
                            setTplDesign((prev) => ({ ...prev, headline: e.target.value }))
                          }
                          className="adm-surface-muted h-8 w-full rounded-lg border px-2.5 text-xs font-semibold"
                        />
                      </div>
                      <div>
                        <label className="adm-text-subtle mb-1 block font-semibold">Greeting</label>
                        <input
                          type="text"
                          value={tplDesign.greeting}
                          onChange={(e) =>
                            setTplDesign((prev) => ({ ...prev, greeting: e.target.value }))
                          }
                          className="adm-surface-muted h-8 w-full rounded-lg border px-2.5 text-xs"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="adm-text-subtle mb-1 block font-semibold">Body Copy</label>
                        <textarea
                          rows={3}
                          value={tplDesign.intro}
                          onChange={(e) =>
                            setTplDesign((prev) => ({ ...prev, intro: e.target.value }))
                          }
                          className="adm-surface-muted w-full rounded-lg border p-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="adm-text-subtle mb-1 block font-semibold">Highlight Bullets (one per line)</label>
                        <textarea
                          rows={3}
                          value={tplDesign.highlightsText}
                          onChange={(e) =>
                            setTplDesign((prev) => ({ ...prev, highlightsText: e.target.value }))
                          }
                          className="adm-surface-muted w-full rounded-lg border p-2 text-xs"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        value={tplDesign.ctaLabel}
                        onChange={(e) =>
                          setTplDesign((prev) => ({ ...prev, ctaLabel: e.target.value }))
                        }
                        placeholder="CTA Button Text"
                        className="adm-surface-muted h-8 rounded-lg border px-2.5 text-xs"
                      />
                      <input
                        type="url"
                        value={tplDesign.ctaUrl}
                        onChange={(e) =>
                          setTplDesign((prev) => ({ ...prev, ctaUrl: e.target.value }))
                        }
                        placeholder="https://www.equation14.com/contact"
                        className="adm-surface-muted h-8 rounded-lg border px-2.5 font-mono text-xs"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setTplHtmlBody(buildDesignedHtmlEmail(tplDesign));
                          setTplTab("preview");
                        }}
                        className="adm-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold"
                      >
                        <LayoutTemplate className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Generate HTML &amp; Preview</span>
                      </button>
                    </div>
                  </div>
                )}

                {tplTab === "html" && (
                  <textarea
                    rows={10}
                    value={tplHtmlBody}
                    onChange={(e) => setTplHtmlBody(e.target.value)}
                    className="adm-surface-muted h-64 w-full resize-y rounded-xl border p-3 font-mono text-xs leading-relaxed outline-none xl:h-72"
                  />
                )}
              </div>

              {/* Pinned Bottom Action Bar — always visible without zooming out */}
              <div className="adm-surface-muted flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--eq-border)] px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  {tplId && (
                    <button
                      type="button"
                      disabled={tplBusy}
                      onClick={async () => {
                        setTplBusy(true);
                        const res = await adminActions.deleteEmailTemplate(tplId);
                        setTplBusy(false);
                        if (res.ok) {
                          setSavedTemplates(res.templates || []);
                          setTplId(undefined);
                          setTplFeedback({ tone: "success", text: "Saved template removed." });
                        }
                      }}
                      className="adm-card inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  )}
                  {tplFeedback && (
                    <span
                      className={cn(
                        "truncate text-xs font-semibold",
                        tplFeedback.tone === "error" ? "text-rose-600" : "text-emerald-600"
                      )}
                    >
                      {tplFeedback.text}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={tplBusy}
                  onClick={async () => {
                    if (!tplName.trim() || !tplSubject.trim() || !tplHtmlBody.trim()) {
                      setTplFeedback({
                        tone: "error",
                        text: "Name, Subject, and HTML body are required to save.",
                      });
                      return;
                    }
                    setTplBusy(true);
                    const res = await adminActions.saveEmailTemplate({
                      id: tplId,
                      name: tplName.trim(),
                      category: tplCategory.trim() || "Custom",
                      subject: tplSubject.trim(),
                      htmlBody: tplHtmlBody.trim(),
                      accentColor: tplDesign.accentColor,
                    });
                    setTplBusy(false);
                    if (!res.ok) {
                      setTplFeedback({ tone: "error", text: res.error || "Failed to save template." });
                      return;
                    }
                    if (res.templates) setSavedTemplates(res.templates);
                    if (res.template) setTplId(res.template.id);
                    setTplFeedback({ tone: "success", text: "Template saved." });
                  }}
                  className="adm-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold disabled:opacity-50"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tplId ? "Update Template" : "Save Template"}</span>
                </button>
              </div>
            </div>
          ) : activeInboxEntry ? (
            /* INBOX MESSAGE READER & MANAGER */
            <div className="w-full space-y-4">
              {/* Clean Executive Letter Card */}
              <article className="adm-card overflow-hidden rounded-2xl border border-[var(--eq-border-strong)] shadow-sm">
                {/* Subject + Action Top Band */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--eq-border)] bg-[var(--eq-surface-muted)]/50 px-6 py-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-md border px-2 py-0.5 text-[10.5px] font-semibold",
                          sourceBadgeTone(activeInboxEntry.source)
                        )}
                      >
                        {sourceBadgeLabel(activeInboxEntry.source)}
                      </span>
                      <span className="font-mono-num adm-text-subtle text-[11px]">
                        {formatShortDate(activeInboxEntry.createdAt)}
                      </span>
                    </div>
                    <h2 className="text-[18px] font-bold tracking-tight leading-snug text-[var(--eq-ink)]">
                      {activeInboxEntry.subject}
                    </h2>
                  </div>

                  {/* Status Control + Delete */}
                  <div className="flex shrink-0 items-center gap-2">
                    {activeInboxEntry.source !== "imap" && canModifyEntry(activeInboxEntry) ? (
                      <>
                        <select
                          aria-label="Update message status"
                          value={activeInboxEntry.status}
                          onChange={(e) =>
                            handleUpdateInboxEntry(activeInboxEntry, { status: e.target.value })
                          }
                          className="adm-card h-8 cursor-pointer rounded-lg border px-2.5 text-xs font-semibold outline-none focus:border-[var(--eq-accent)]"
                        >
                          {statusOptionsFor(activeInboxEntry.source).map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          aria-label="Delete message"
                          title="Delete message"
                          onClick={() => handleDeleteInboxEntry(activeInboxEntry)}
                          className="adm-card inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border text-rose-600 transition-colors hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    ) : (
                      <span
                        className={cn(
                          "rounded-lg px-2.5 py-1 text-[11px] font-semibold",
                          statusPillTone(activeInboxEntry.status)
                        )}
                      >
                        {activeInboxEntry.status}
                      </span>
                    )}
                  </div>
                </div>

                {/* Sender Profile & Clean Inline Metadata Pills */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--eq-border)] px-6 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="adm-accent-soft inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold">
                      {initialsFrom(activeInboxEntry.senderName, activeInboxEntry.senderEmail)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[var(--eq-ink)]">
                          {activeInboxEntry.senderName}
                        </span>
                        {activeInboxEntry.senderEmail && (
                          <span className="adm-surface-muted adm-text-muted rounded-md border px-2 py-0.5 font-mono text-[11px]">
                            {activeInboxEntry.senderEmail}
                          </span>
                        )}
                      </div>
                      {activeInboxEntry.senderPhone && (
                        <p className="adm-text-subtle mt-1 flex items-center gap-1 font-mono text-[11px]">
                          <Phone className="h-3 w-3" aria-hidden="true" />
                          <span>{activeInboxEntry.senderPhone}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {activeInboxEntry.metaPairs.length > 0 && (
                  <div className="adm-surface-muted/40 flex flex-wrap gap-x-6 gap-y-2 border-b border-[var(--eq-border)] px-6 py-2.5 text-xs">
                    {activeInboxEntry.metaPairs.map((m) => (
                      <div key={`${m.label}-${m.value}`} className="flex items-baseline gap-1.5 min-w-0">
                        <span className="adm-text-subtle text-[10px] font-bold tracking-wider uppercase">
                          {m.label}:
                        </span>
                        <span className="break-words font-medium text-[var(--eq-ink)]">
                          {m.value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Crisp Formatted Letter Body */}
                {(() => {
                  const parsed = normalizeMessageBody(activeInboxEntry.body);
                  return (
                    <div className="px-6 py-6">
                      <div className="max-w-[66ch] space-y-3.5 text-[14.5px] leading-[1.75] text-[var(--eq-ink)]">
                        {parsed.mainParagraphs.length > 0 ? (
                          parsed.mainParagraphs.map((para, idx) => (
                            <p key={idx} className="whitespace-pre-wrap break-words">
                              {para}
                            </p>
                          ))
                        ) : (
                          <p className="adm-text-subtle italic">(Empty message body)</p>
                        )}
                      </div>

                      {parsed.signatureLines.length > 0 && (
                        <div className="mt-5 max-w-[66ch] space-y-0.5 border-t border-dashed border-[var(--eq-border)] pt-3.5 text-[13px] leading-relaxed adm-text-muted">
                          {parsed.signatureLines.map((sigLine, idx) => (
                            <p key={idx} className={idx === 1 ? "font-semibold text-[var(--eq-ink)]" : ""}>
                              {sigLine}
                            </p>
                          ))}
                        </div>
                      )}

                      {parsed.quotedText && (
                        <div className="mt-4">
                          <button
                            type="button"
                            onClick={() => setShowQuotedThread((v) => !v)}
                            className="adm-surface-muted adm-text-subtle hover:text-[var(--eq-ink)] cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold"
                          >
                            {showQuotedThread ? "Hide previous thread" : "··· Show previous thread"}
                          </button>
                          {showQuotedThread && (
                            <pre className="adm-surface-muted adm-text-subtle mt-2.5 rounded-xl border p-3.5 font-sans text-xs leading-relaxed whitespace-pre-wrap break-words">
                              {parsed.quotedText}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </article>

              {/* Clean Internal Notes */}
              {activeInboxEntry.source !== "imap" && canModifyEntry(activeInboxEntry) && (
                <div className="adm-card space-y-2.5 rounded-2xl border p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="adm-text-subtle text-[10.5px] font-bold tracking-wider uppercase">
                      Internal Notes
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateInboxEntry(activeInboxEntry, { notes: activeNoteDraft })
                      }
                      className="adm-accent-text cursor-pointer font-semibold hover:underline"
                    >
                      Save Note
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={activeNoteDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedKey(activeInboxEntry.key);
                      setNoteDraft(val);
                      if (selectedKey !== activeInboxEntry.key) {
                        setReplySubject(activeReplySubject);
                      }
                    }}
                    placeholder="Add team follow-up notes..."
                    className="adm-surface-muted w-full rounded-xl border p-2.5 text-xs outline-none focus:border-[var(--eq-accent)]"
                  />
                </div>
              )}

              {/* Direct Reply Composer Card */}
              {activeInboxEntry.senderEmail && (
                <div className="adm-card space-y-3 rounded-2xl border p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--eq-border)] pb-2.5 text-xs">
                    <span className="font-bold">
                      Reply to {activeInboxEntry.senderName}
                    </span>
                    <span className="adm-text-subtle font-mono text-[11px]">
                      {activeInboxEntry.senderEmail}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={activeReplySubject}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedKey(activeInboxEntry.key);
                      setReplySubject(val);
                      if (selectedKey !== activeInboxEntry.key) {
                        setNoteDraft(activeNoteDraft);
                      }
                    }}
                    placeholder="Subject..."
                    className="adm-surface-muted h-10 w-full rounded-xl border px-3 text-xs font-semibold outline-none focus:border-[var(--eq-accent)]"
                  />
                  <textarea
                    rows={4}
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Write your reply..."
                    className="adm-surface-muted w-full rounded-xl border p-3 text-xs leading-relaxed outline-none focus:border-[var(--eq-accent)]"
                  />

                  {replyAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {replyAttachments.map((att, idx) => (
                        <span
                          key={`${att.filename}-${idx}`}
                          className="adm-surface-muted inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium"
                        >
                          <Paperclip className="h-3 w-3 text-[var(--eq-accent)]" aria-hidden="true" />
                          <span className="max-w-44 truncate">{att.filename}</span>
                          <span className="adm-text-subtle font-mono text-[10px]">
                            {formatFileSize(att.size)}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${att.filename}`}
                            onClick={() =>
                              setReplyAttachments((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="adm-text-subtle ml-0.5 cursor-pointer hover:text-rose-600"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {replyFeedback && (
                    <div
                      className={cn(
                        "flex items-center gap-1.5 text-xs font-medium",
                        replyFeedback.tone === "success" ? "text-emerald-600" : "text-rose-600"
                      )}
                    >
                      {replyFeedback.tone === "success" ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{replyFeedback.text}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <input
                        ref={replyAttachRef}
                        type="file"
                        multiple
                        onChange={async (e) => {
                          const res = await readFilesAsAttachments(e.target.files, replyAttachments);
                          e.target.value = "";
                          if (res.added.length > 0) {
                            setReplyAttachments((prev) => [...prev, ...res.added]);
                          }
                          if (res.error) {
                            setReplyFeedback({ tone: "error", text: res.error });
                          }
                        }}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => replyAttachRef.current?.click()}
                        className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
                      >
                        <Paperclip className="h-3.5 w-3.5 text-[var(--eq-accent)]" aria-hidden="true" />
                        <span>Attach Files ({replyAttachments.length}/5)</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={sendingReply}
                      onClick={() => void handleSendReply()}
                      className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-xs font-bold disabled:opacity-50"
                    >
                      {sendingReply ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{sendingReply ? "Sending..." : "Send Reply"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : activeQueueItem ? (
            /* AI QUEUE / SENT / REJECTED READER & APPROVAL EDITOR */
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--eq-border)] pb-4">
                <div>
                  <h2 className="text-base font-bold">{activeQueueItem.subject}</h2>
                  <p className="mt-1 text-xs">
                    <span className="font-semibold">
                      {activeQueueItem.recipientName || activeQueueItem.recipientEmail}
                    </span>{" "}
                    <span className="adm-text-subtle font-mono">
                      &lt;{activeQueueItem.recipientEmail}&gt;
                    </span>
                  </p>
                  {activeQueueItem.contextSummary && (
                    <p className="adm-text-subtle mt-1 text-[11px]">
                      AI Context: {activeQueueItem.contextSummary}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeQueueItem.status === "queued" && (
                    <>
                      <button
                        type="button"
                        disabled={queueBusy}
                        onClick={async () => {
                          setQueueBusy(true);
                          await adminActions.updateEmailQueueItem(activeQueueItem.id, {
                            subject: activeSubjectValue,
                            body: activeBodyValue,
                          });
                          const res = await adminActions.approveEmailQueue({
                            ids: [activeQueueItem.id],
                          });
                          setQueueBusy(false);
                          if (res.ok) {
                            setQueueItems(res.items || []);
                            setQueueStats(res.stats || EMPTY_STATS);
                            setWorkerRunning(Boolean(res.workerRunning));
                          } else if (res.error) {
                            setReplyFeedback({ tone: "error", text: res.error });
                          }
                        }}
                        className="adm-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-bold disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve &amp; Send</span>
                      </button>
                      <button
                        type="button"
                        disabled={queueBusy}
                        onClick={async () => {
                          setQueueBusy(true);
                          const res = await adminActions.rejectEmailQueue([activeQueueItem.id]);
                          setQueueBusy(false);
                          if (res.ok) {
                            setQueueItems(res.items || []);
                            setQueueStats(res.stats || EMPTY_STATS);
                          }
                        }}
                        className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold text-rose-600"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    aria-label="Delete item"
                    onClick={async () => {
                      setQueueBusy(true);
                      const res = await adminActions.deleteEmailQueueItem(activeQueueItem.id);
                      setQueueBusy(false);
                      if (res.ok) {
                        setQueueItems(res.items || []);
                        setQueueStats(res.stats || EMPTY_STATS);
                        setSelectedKey(null);
                      }
                    }}
                    className="adm-surface-muted inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {activeQueueItem.error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600">
                  {activeQueueItem.error}
                </div>
              )}

              {replyFeedback && (
                <div
                  className={cn(
                    "rounded-xl border p-3 text-xs font-medium",
                    replyFeedback.tone === "error"
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-600"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                  )}
                >
                  {replyFeedback.text}
                </div>
              )}

              {activeQueueItem.status === "queued" ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={activeSubjectValue}
                    onChange={(e) => {
                      setSelectedKey(`q:${activeQueueItem.id}`);
                      setDraftSubject(e.target.value);
                      setDraftBody(activeBodyValue);
                    }}
                    className="adm-surface-muted h-10 w-full rounded-xl border px-3 text-sm font-semibold"
                  />
                  <textarea
                    rows={12}
                    value={activeBodyValue}
                    onChange={(e) => {
                      setSelectedKey(`q:${activeQueueItem.id}`);
                      setDraftSubject(activeSubjectValue);
                      setDraftBody(e.target.value);
                    }}
                    className="adm-surface-muted w-full rounded-xl border p-3.5 text-sm leading-relaxed"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={queueBusy}
                      onClick={async () => {
                        setQueueBusy(true);
                        const res = await adminActions.updateEmailQueueItem(activeQueueItem.id, {
                          subject: activeSubjectValue,
                          body: activeBodyValue,
                        });
                        setQueueBusy(false);
                        if (res.ok) {
                          setQueueItems(res.items || []);
                          setQueueStats(res.stats || EMPTY_STATS);
                          setReplyFeedback({ tone: "success", text: "Draft updated." });
                        }
                      }}
                      className="adm-card h-9 cursor-pointer rounded-xl border px-4 text-xs font-semibold"
                    >
                      Save Edits
                    </button>
                  </div>
                </div>
              ) : /<[a-z][\w:-]*(?:\s|>)/i.test(activeQueueItem.body) ? (
                <div className="overflow-hidden rounded-xl border border-[var(--eq-border)] bg-white">
                  <iframe
                    title="Sent HTML message preview"
                    sandbox=""
                    srcDoc={buildSandboxedEmailHtml(activeQueueItem.body)}
                    className="h-80 w-full bg-white"
                  />
                </div>
              ) : (
                <div className="adm-card rounded-xl border p-4 text-sm leading-relaxed whitespace-pre-wrap">
                  {activeQueueItem.body}
                </div>
              )}
            </div>
          ) : (
            /* Empty Selection State */
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <span className="adm-accent-soft inline-flex h-12 w-12 items-center justify-center rounded-2xl">
                <Mail className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="mt-3 text-sm font-bold">Select a message or compose</h2>
              <p className="adm-text-subtle mt-1 max-w-sm text-xs">
                Read incoming emails and inquiries, manage their status or notes, reply directly, or upload Excel/CSV contacts for AI drafts.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openCompose("single")}
                  className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold"
                >
                  <PenSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>New Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCompose("upload")}
                  className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-4 text-xs font-semibold"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--eq-accent)]" aria-hidden="true" />
                  <span>AI Draft from Excel/CSV</span>
                </button>
              </div>
              {!imapConnected && imapNotice && (
                <p className="adm-text-subtle mt-4 max-w-md text-[11px]">{imapNotice}</p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
