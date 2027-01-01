"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  Bold,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Eye,
  Heading2,
  Italic,
  LayoutTemplate,
  Link2,
  List,
  Loader2,
  Monitor,
  MousePointerClick,
  Paperclip,
  PenLine,
  RefreshCw,
  Search,
  Send,
  Settings,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  buildDesignedHtmlEmail,
  buildSandboxedEmailHtml,
  formatFileSize,
  insertHtmlSnippet,
  readFilesAsAttachments,
  STARTER_HTML_TEMPLATES,
  type FormatSnippetAction,
  type HtmlLayoutDesignInput,
} from "@/components/bulk-email/emailTemplates";
import { adminActions, useAdminState } from "@/lib/adminStore";
import { cn } from "@/lib/utils";
import type {
  AiDraftContactInput,
  CrmLeadRecord,
  EmailAttachmentInput,
  EmailConfig,
  EmailQueueItem,
  EmailQueueStats,
  EmailTemplateRecord,
  OauthConfig,
  SmtpConfig,
} from "@/types/admin";

interface BulkEmailSenderProps {
  open?: boolean;
  onClose?: () => void;
  variant?: "modal" | "embedded";
  hideWorkspaceChrome?: boolean;
  initialRecipientMode?: RecipientMode;
  initialSubject?: string;
  initialBody?: string;
  savedTemplates?: EmailTemplateRecord[];
  onTemplatesChanged?: (templates: EmailTemplateRecord[]) => void;
  onQueueUpdated?: (payload: {
    stats?: EmailQueueStats;
    items?: EmailQueueItem[];
    workerRunning?: boolean;
  }) => void;
  leadIds?: string[];
  allLeads: CrmLeadRecord[];
  currentUserEmail: string;
}

interface SpreadsheetSheet {
  name: string;
  headers: string[];
  rows: Record<string, string>[];
}

interface EmailSendDetail {
  email: string;
  success: boolean;
  error?: string;
}

type RecipientMode = "single" | "crm" | "upload" | "manual";
type WorkspaceView = "compose" | "queue";
type QueueFilter = "all" | "queued" | "sent" | "rejected";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEFAULT_SMTP: SmtpConfig = {
  host: "smtp.zoho.com",
  port: 465,
  secure: true,
  username: "",
  password: "",
  fromName: "EQ14",
  fromEmail: "",
};

const DEFAULT_OAUTH: OauthConfig = {
  provider: "zoho",
  clientId: "",
  clientSecret: "",
  redirectUri: "",
  refreshToken: "",
  fromName: "EQ14",
  fromEmail: "",
};

const EMPTY_STATS: EmailQueueStats = {
  total: 0,
  sent: 0,
  queued: 0,
  rejected: 0,
  remaining: 0,
};

function buildInitialConfig(stored?: EmailConfig): EmailConfig {
  return {
    mode: stored?.mode === "oauth" ? "oauth" : "smtp",
    rateLimitSeconds: stored?.rateLimitSeconds ?? 20,
    smtp: { ...DEFAULT_SMTP, ...(stored?.smtp || {}) },
    oauth: { ...DEFAULT_OAUTH, ...(stored?.oauth || {}) },
  };
}

function parseExcelWorkbook(workbook: XLSX.WorkBook): SpreadsheetSheet[] {
  const sheets: SpreadsheetSheet[] = [];
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
    });
    if (!Array.isArray(matrix) || matrix.length === 0) continue;

    const rawHeaders = (matrix[0] || []).map((cell) => String(cell ?? "").trim());
    if (rawHeaders.every((h) => !h)) continue;

    const rows: Record<string, string>[] = [];
    for (let r = 1; r < matrix.length; r += 1) {
      const cells = Array.isArray(matrix[r]) ? matrix[r] : [];
      const row: Record<string, string> = {};
      let hasAnyValue = false;
      for (let c = 0; c < rawHeaders.length; c += 1) {
        const headerKey = rawHeaders[c];
        if (!headerKey) continue;
        const val = String(cells[c] ?? "").trim();
        if (val) {
          row[headerKey] = val;
          hasAnyValue = true;
        }
      }
      if (hasAnyValue) rows.push(row);
    }

    if (rows.length > 0) {
      sheets.push({ name, headers: rawHeaders, rows });
    }
  }
  return sheets;
}

function pickHeader(headers: string[], aliases: string[]): string {
  for (const alias of aliases) {
    const match = headers.find((h) => h.toLowerCase() === alias);
    if (match) return match;
  }
  for (const alias of aliases) {
    const match = headers.find((h) => h.toLowerCase().includes(alias));
    if (match) return match;
  }
  return "";
}

function extractContactsFromSheet(sheet: SpreadsheetSheet): AiDraftContactInput[] {
  const hEmail = pickHeader(sheet.headers, ["email", "email address", "e-mail", "mail"]);
  const hName = pickHeader(sheet.headers, ["full name", "fullname", "contact name", "name", "person"]);
  const hCompany = pickHeader(sheet.headers, ["company", "company name", "organisation", "organization", "org", "firm"]);
  const hRole = pickHeader(sheet.headers, ["role", "designation", "title", "job title", "position"]);
  const hIndustry = pickHeader(sheet.headers, ["industry", "sector", "domain", "category"]);
  const hCity = pickHeader(sheet.headers, ["city", "location", "address", "state", "region"]);
  const hNotes = pickHeader(sheet.headers, ["notes", "note", "requirement", "topic", "remarks", "comment", "interest"]);

  const mappedKeys = new Set(
    [hEmail, hName, hCompany, hRole, hIndustry, hCity, hNotes].filter(Boolean)
  );
  const seen = new Set<string>();
  const contacts: AiDraftContactInput[] = [];

  for (const row of sheet.rows) {
    const emailCandidates = hEmail ? [row[hEmail] || ""] : Object.values(row);
    let foundEmail = "";
    for (const rawVal of emailCandidates) {
      const parts = String(rawVal || "")
        .split(/[,;\s]+/)
        .map((p) => p.trim().toLowerCase())
        .filter(Boolean);
      const valid = parts.find((p) => EMAIL_REGEX.test(p));
      if (valid) {
        foundEmail = valid;
        break;
      }
    }

    if (!foundEmail || seen.has(foundEmail)) continue;
    seen.add(foundEmail);

    const extraFields: Record<string, string> = {};
    for (const [key, val] of Object.entries(row)) {
      if (!mappedKeys.has(key) && val && Object.keys(extraFields).length < 4) {
        extraFields[key] = String(val).slice(0, 120);
      }
    }

    contacts.push({
      email: foundEmail,
      name: hName ? row[hName] || "" : "",
      company: hCompany ? row[hCompany] || "" : "",
      role: hRole ? row[hRole] || "" : "",
      industry: hIndustry ? row[hIndustry] || "" : "",
      city: hCity ? row[hCity] || "" : "",
      notes: hNotes ? row[hNotes] || "" : "",
      extraFields: Object.keys(extraFields).length > 0 ? extraFields : undefined,
    });
  }

  return contacts;
}

export function BulkEmailSender({
  open = true,
  onClose,
  variant = "modal",
  hideWorkspaceChrome = false,
  initialRecipientMode,
  initialSubject,
  initialBody,
  savedTemplates: externalTemplates,
  onTemplatesChanged,
  onQueueUpdated,
  leadIds,
  allLeads,
  currentUserEmail,
}: BulkEmailSenderProps) {
  const state = useAdminState();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const bodyInputRef = useRef<HTMLTextAreaElement>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>("compose");
  const [recipientMode, setRecipientMode] = useState<RecipientMode>(
    initialRecipientMode || (leadIds && leadIds.length > 0 ? "crm" : "single")
  );
  const [singleEmail, setSingleEmail] = useState("");
  const [manualText, setManualText] = useState("");

  // Excel / CSV Bulk & AI Draft state
  const [uploadedContacts, setUploadedContacts] = useState<AiDraftContactInput[]>([]);
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [importError, setImportError] = useState("");
  const [aiGoal, setAiGoal] = useState("");
  const [aiTone, setAiTone] = useState<"professional" | "concise" | "warm">("professional");
  const [autoSend, setAutoSend] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [templateQueueBusy, setTemplateQueueBusy] = useState(false);

  const [crmScope, setCrmScope] = useState<"selected" | "all">(
    leadIds && leadIds.length > 0 ? "selected" : "all"
  );
  const [crmSearch, setCrmSearch] = useState("");
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>(leadIds || []);
  const [syncedLeadIds, setSyncedLeadIds] = useState<string[] | undefined>(leadIds);

  const [subject, setSubject] = useState(initialSubject || "");
  const [body, setBody] = useState(initialBody || "");
  const [composerTab, setComposerTab] = useState<"write" | "design" | "preview">("write");
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [selectedTemplateLabel, setSelectedTemplateLabel] = useState("HTML Template");

  // Visual HTML Card Designer state
  const [designInput, setDesignInput] = useState<HtmlLayoutDesignInput>({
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

  // Saved Custom Templates & Save Drawer
  const [localTemplates, setLocalTemplates] = useState<EmailTemplateRecord[]>(
    externalTemplates || []
  );
  const [showSaveTemplateBox, setShowSaveTemplateBox] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState("");
  const [saveTemplateCategory, setSaveTemplateCategory] = useState("Custom");
  const [savingTemplate, setSavingTemplate] = useState(false);

  // File Attachments
  const [attachments, setAttachments] = useState<EmailAttachmentInput[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  const [emailConfigOverride, setEmailConfigOverride] = useState<EmailConfig | null>(null);
  const [ratePerMinuteOverride, setRatePerMinuteOverride] = useState<number | null>(null);
  const [showOverride, setShowOverride] = useState(false);

  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [jobProgress, setJobProgress] = useState<{
    processed: number;
    total: number;
    sent: number;
    failed: number;
  } | null>(null);
  const [sendResults, setSendResults] = useState<EmailSendDetail[]>([]);

  // Persistent Mail Queue state
  const [queueItems, setQueueItems] = useState<EmailQueueItem[]>([]);
  const [queueStats, setQueueStats] = useState<EmailQueueStats>(EMPTY_STATS);
  const [workerRunning, setWorkerRunning] = useState(false);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("all");
  const [editingDraft, setEditingDraft] = useState<EmailQueueItem | null>(null);
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [queueBusy, setQueueBusy] = useState(false);

  const savedTemplates = externalTemplates ?? localTemplates;

  useEffect(() => {
    if (externalTemplates) return;
    let active = true;
    adminActions.fetchEmailTemplates().then((res) => {
      if (active && res.ok && res.templates) {
        setLocalTemplates(res.templates);
      }
    });
    return () => {
      active = false;
    };
  }, [externalTemplates]);

  if (leadIds !== syncedLeadIds) {
    setSyncedLeadIds(leadIds);
    if (leadIds && leadIds.length > 0) {
      setSelectedLeadIds(leadIds);
      setCrmScope("selected");
      setRecipientMode("crm");
    }
  }

  const emailConfig = useMemo(
    () => emailConfigOverride ?? buildInitialConfig(state.settings.emailConfig),
    [emailConfigOverride, state.settings.emailConfig]
  );
  const ratePerMinute =
    ratePerMinuteOverride ?? state.settings.emailConfig?.rateLimitSeconds ?? 20;

  // Initial queue load (embedded Mail Studio)
  useEffect(() => {
    if (variant !== "embedded") return;
    let active = true;
    adminActions.fetchEmailQueue().then((res) => {
      if (!active || !res.ok) return;
      setQueueItems(res.items || []);
      setQueueStats(res.stats || EMPTY_STATS);
      setWorkerRunning(Boolean(res.workerRunning));
    });
    return () => {
      active = false;
    };
  }, [variant]);

  // Poll queue live while background auto/approved worker is running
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

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, []);

  const leadsWithEmail = useMemo(
    () => allLeads.filter((l) => EMAIL_REGEX.test(String(l.email || "").trim())),
    [allLeads]
  );

  const filteredCrmLeads = useMemo(() => {
    const q = crmSearch.trim().toLowerCase();
    if (!q) return leadsWithEmail;
    return leadsWithEmail.filter(
      (l) =>
        l.fullName.toLowerCase().includes(q) ||
        l.company.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q)
    );
  }, [leadsWithEmail, crmSearch]);

  const manualEmails = useMemo(() => {
    const tokens = manualText
      .split(/[\n,;]+/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const seen = new Set<string>();
    const valid: string[] = [];
    for (const token of tokens) {
      if (EMAIL_REGEX.test(token) && !seen.has(token)) {
        seen.add(token);
        valid.push(token);
      }
    }
    return valid;
  }, [manualText]);

  const crmTargetLeads = useMemo(() => {
    if (crmScope === "all") return leadsWithEmail;
    const picked = new Set(selectedLeadIds);
    return leadsWithEmail.filter((l) => picked.has(l.id));
  }, [crmScope, leadsWithEmail, selectedLeadIds]);

  const activeRecipients = useMemo(() => {
    if (recipientMode === "single") {
      const clean = singleEmail.trim().toLowerCase();
      return EMAIL_REGEX.test(clean) ? [clean] : [];
    }
    if (recipientMode === "upload") return uploadedContacts.map((c) => c.email);
    if (recipientMode === "crm") {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const lead of crmTargetLeads) {
        const clean = String(lead.email || "").trim().toLowerCase();
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          out.push(clean);
        }
      }
      return out;
    }
    return manualEmails;
  }, [recipientMode, singleEmail, uploadedContacts, crmTargetLeads, manualEmails]);

  const recipientVariablesMap = useMemo(() => {
    const out: Record<string, { name?: string; company?: string; role?: string }> = {};
    if (recipientMode === "crm") {
      for (const lead of crmTargetLeads) {
        const clean = String(lead.email || "").trim().toLowerCase();
        if (clean) {
          out[clean] = {
            name: lead.fullName || "",
            company: lead.company || "",
          };
        }
      }
    } else if (recipientMode === "upload") {
      for (const c of uploadedContacts) {
        if (c.email) {
          out[c.email.toLowerCase()] = {
            name: c.name || "",
            company: c.company || "",
            role: c.role || "",
          };
        }
      }
    }
    return out;
  }, [recipientMode, crmTargetLeads, uploadedContacts]);

  const samplePreviewContact = useMemo<Partial<AiDraftContactInput> | null>(() => {
    if (recipientMode === "upload" && uploadedContacts.length > 0) {
      return uploadedContacts[0];
    }
    if (recipientMode === "crm" && crmTargetLeads.length > 0) {
      const lead = crmTargetLeads[0];
      return { email: lead.email, name: lead.fullName, company: lead.company };
    }
    if (recipientMode === "single" && singleEmail.trim()) {
      return { email: singleEmail.trim(), name: "", company: "" };
    }
    return null;
  }, [recipientMode, uploadedContacts, crmTargetLeads, singleEmail]);

  const activeLeadIds = useMemo(() => {
    if (recipientMode === "crm") return crmTargetLeads.map((l) => l.id);
    return [];
  }, [recipientMode, crmTargetLeads]);

  const filteredQueueItems = useMemo(() => {
    if (queueFilter === "queued") {
      return queueItems.filter((i) => i.status === "queued" || i.status === "sending");
    }
    if (queueFilter === "sent") {
      return queueItems.filter((i) => i.status === "sent");
    }
    if (queueFilter === "rejected") {
      return queueItems.filter((i) => i.status === "rejected" || i.status === "failed");
    }
    return queueItems;
  }, [queueItems, queueFilter]);

  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const handleClose = () => {
    stopPolling();
    setSendError(null);
    onClose?.();
  };

  const applyQueueResponse = (res: {
    stats?: EmailQueueStats;
    items?: EmailQueueItem[];
    workerRunning?: boolean;
  }) => {
    if (res.stats) setQueueStats(res.stats);
    if (res.items) setQueueItems(res.items);
    setWorkerRunning(Boolean(res.workerRunning));
    onQueueUpdated?.(res);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".xlsx") && !lower.endsWith(".xls") && !lower.endsWith(".csv")) {
      setImportError("Use an .xlsx, .xls, or .csv file.");
      return;
    }

    setImportError("");
    setStatusNotice(null);
    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      try {
        const result = loadEvent.target?.result;
        if (!(result instanceof ArrayBuffer)) {
          setImportError("Could not read file.");
          return;
        }
        const workbook = XLSX.read(new Uint8Array(result), { type: "array" });
        const sheets = parseExcelWorkbook(workbook);
        const contacts = sheets.length > 0 ? extractContactsFromSheet(sheets[0]) : [];
        if (contacts.length === 0) {
          setImportError("No valid email rows found.");
          setUploadedContacts([]);
          return;
        }
        setUploadedContacts(contacts);
        setUploadedFileName(file.name);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : "Failed to parse spreadsheet.");
      }
    };
    reader.onerror = () => setImportError("Failed reading file.");
    reader.readAsArrayBuffer(file);
  };

  const handleAttachFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    setAttachmentError(null);
    const result = await readFilesAsAttachments(files, attachments);
    e.target.value = "";
    if (result.added.length > 0) {
      setAttachments((prev) => [...prev, ...result.added]);
    }
    if (result.error) {
      setAttachmentError(result.error);
    }
  };

  const applySnippetToBody = (action: FormatSnippetAction) => {
    const el = bodyInputRef.current;
    const start = el ? el.selectionStart : body.length;
    const end = el ? el.selectionEnd : body.length;
    const { nextValue, caretPos } = insertHtmlSnippet(body, action, start, end);
    setBody(nextValue);
    requestAnimationFrame(() => {
      if (bodyInputRef.current) {
        bodyInputRef.current.focus();
        bodyInputRef.current.setSelectionRange(caretPos, caretPos);
      }
    });
  };

  const insertMergeTag = (tag: string) => {
    const el = bodyInputRef.current;
    const start = el ? el.selectionStart : body.length;
    const end = el ? el.selectionEnd : body.length;
    const nextValue = `${body.slice(0, start)}${tag}${body.slice(end)}`;
    setBody(nextValue);
    const nextCaret = start + tag.length;
    requestAnimationFrame(() => {
      if (bodyInputRef.current) {
        bodyInputRef.current.focus();
        bodyInputRef.current.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleApplyVisualDesign = () => {
    const renderedHtml = buildDesignedHtmlEmail(designInput);
    setBody(renderedHtml);
    if (!subject.trim() && designInput.headline.trim()) {
      setSubject(designInput.headline.trim());
    }
    setComposerTab("preview");
    setStatusNotice("HTML email design generated — switch to HTML / Write to fine-tune or Send directly.");
  };

  const handleSaveCurrentAsTemplate = async () => {
    if (!saveTemplateName.trim()) {
      setSendError("Enter a template name before saving.");
      return;
    }
    if (!subject.trim() || !body.trim()) {
      setSendError("Add both Subject and Body before saving a template.");
      return;
    }
    setSavingTemplate(true);
    setSendError(null);
    const res = await adminActions.saveEmailTemplate({
      name: saveTemplateName.trim(),
      category: saveTemplateCategory.trim() || "Custom",
      subject: subject.trim(),
      htmlBody: body.trim(),
      accentColor: designInput.accentColor,
    });
    setSavingTemplate(false);
    if (!res.ok) {
      setSendError(res.error || "Could not save template.");
      return;
    }
    if (res.templates) {
      setLocalTemplates(res.templates);
      onTemplatesChanged?.(res.templates);
    }
    setSelectedTemplateLabel(saveTemplateName.trim());
    setSaveTemplateName("");
    setShowSaveTemplateBox(false);
    setStatusNotice("Template saved and ready to reuse across Single & Bulk Excel/CSV campaigns.");
  };

  const handleQueueBulkTemplateFromSheet = async () => {
    if (uploadedContacts.length === 0) {
      setImportError("Upload an Excel or CSV file first.");
      return;
    }
    if (!subject.trim() || !body.trim()) {
      setSendError("Select or design an HTML template (Subject + Body) below before bulk queueing.");
      return;
    }

    setTemplateQueueBusy(true);
    setSendError(null);
    setStatusNotice(null);

    const clampedRate = Math.max(1, Math.min(60, Math.round(ratePerMinute || 20)));
    const res = await adminActions.queueTemplateEmails({
      contacts: uploadedContacts,
      subject: subject.trim(),
      body: body.trim(),
      templateName: selectedTemplateLabel || "HTML Template",
      sourceFile: uploadedFileName,
      autoSend,
      config: { ...emailConfig, rateLimitSeconds: clampedRate },
      sendRatePerMinute: clampedRate,
      attachments,
    });

    setTemplateQueueBusy(false);

    if (!res.ok) {
      setSendError(res.error || "Failed to queue bulk template messages.");
      return;
    }

    applyQueueResponse(res);
    if (!hideWorkspaceChrome) {
      setWorkspaceView("queue");
      setQueueFilter("queued");
    }

    if (res.warning) {
      setSendError(res.warning);
    } else if (autoSend && res.autoSendStarted) {
      setStatusNotice(
        `Queued ${res.createdCount} personalized HTML emails — auto-sending now.`
      );
    } else {
      setStatusNotice(
        `Queued ${res.createdCount} personalized HTML emails from your template — approve in AI Queue to dispatch.`
      );
    }
  };

  const handleAiDraftFromSheet = async () => {
    if (uploadedContacts.length === 0) {
      setImportError("Upload an Excel or CSV file first.");
      return;
    }

    setAiGenerating(true);
    setSendError(null);
    setStatusNotice(null);

    const clampedRate = Math.max(1, Math.min(60, Math.round(ratePerMinute || 20)));
    const res = await adminActions.generateAiEmailDrafts({
      contacts: uploadedContacts,
      campaignGoal: aiGoal.trim(),
      tone: aiTone,
      sourceFile: uploadedFileName,
      autoSend,
      config: { ...emailConfig, rateLimitSeconds: clampedRate },
      sendRatePerMinute: clampedRate,
      attachments,
    });

    setAiGenerating(false);

    if (!res.ok) {
      setSendError(res.error || "Failed to generate AI drafts.");
      return;
    }

    applyQueueResponse(res);
    if (!hideWorkspaceChrome) {
      setWorkspaceView("queue");
      setQueueFilter("queued");
    }

    if (res.warning) {
      setSendError(res.warning);
    } else if (autoSend && res.autoSendStarted) {
      setStatusNotice(
        `AI drafted ${res.createdCount} personalized emails & auto-send started.`
      );
    } else {
      setStatusNotice(
        `AI drafted ${res.createdCount} personalized emails into Queue — awaiting your permission to send.`
      );
    }
  };

  const handleApproveQueue = async (ids?: string[]) => {
    setQueueBusy(true);
    setSendError(null);
    setStatusNotice(null);
    const clampedRate = Math.max(1, Math.min(60, Math.round(ratePerMinute || 20)));
    const res = await adminActions.approveEmailQueue({
      ids,
      config: { ...emailConfig, rateLimitSeconds: clampedRate },
      sendRatePerMinute: clampedRate,
    });
    setQueueBusy(false);

    if (!res.ok) {
      setSendError(res.error || "Could not approve queue items.");
      return;
    }
    applyQueueResponse(res);
    setStatusNotice(`Approved ${res.approvedCount ?? 0} email(s) — sending now.`);
  };

  const handleRejectQueue = async (ids?: string[]) => {
    setQueueBusy(true);
    setSendError(null);
    const res = await adminActions.rejectEmailQueue(ids);
    setQueueBusy(false);
    if (!res.ok) {
      setSendError(res.error || "Could not reject items.");
      return;
    }
    applyQueueResponse(res);
  };

  const handleSaveDraftEdit = async () => {
    if (!editingDraft) return;
    setQueueBusy(true);
    const res = await adminActions.updateEmailQueueItem(editingDraft.id, {
      subject: editSubject.trim(),
      body: editBody.trim(),
    });
    setQueueBusy(false);
    if (!res.ok) {
      setSendError(res.error || "Failed to update draft.");
      return;
    }
    applyQueueResponse(res);
    setEditingDraft(null);
  };

  const handleSendEmails = async () => {
    if (activeRecipients.length === 0) {
      setSendError("Enter or select at least one valid recipient email.");
      return;
    }
    if (!subject.trim()) {
      setSendError("Subject cannot be empty.");
      return;
    }
    if (!body.trim()) {
      setSendError("Message body cannot be empty.");
      return;
    }

    stopPolling();
    setIsSending(true);
    setSendError(null);
    setStatusNotice(null);
    setSendResults([]);
    setJobProgress({
      processed: 0,
      total: activeRecipients.length,
      sent: 0,
      failed: 0,
    });

    try {
      const clampedRate = Math.max(1, Math.min(60, Math.round(ratePerMinute || 20)));
      const res = await adminActions.sendEmails({
        mode: recipientMode === "single" ? "single" : "bulk",
        config: { ...emailConfig, rateLimitSeconds: clampedRate },
        recipientEmails: activeRecipients,
        subject: subject.trim(),
        body: body.trim(),
        leadIds: activeLeadIds,
        sendRatePerMinute: clampedRate,
        attachments,
        recipientVariables: recipientVariablesMap,
      });

      if (!res.ok) {
        setIsSending(false);
        setSendError(res.error || "Failed to send email.");
        setSendResults(res.details || []);
        setJobProgress(null);
        return;
      }

      if (res.queued && res.jobId) {
        const jobId = res.jobId;
        setJobProgress({
          processed: res.processedCount ?? 0,
          total: res.totalCount ?? activeRecipients.length,
          sent: res.sentCount ?? 0,
          failed: res.failedCount ?? 0,
        });

        pollTimerRef.current = setInterval(async () => {
          const poll = await adminActions.getEmailJobStatus(jobId);
          if (!poll.ok) {
            stopPolling();
            setIsSending(false);
            setSendError(poll.error || "Lost connection while checking dispatch.");
            return;
          }
          setJobProgress({
            processed: poll.processedCount ?? 0,
            total: poll.totalCount ?? activeRecipients.length,
            sent: poll.sentCount ?? 0,
            failed: poll.failedCount ?? 0,
          });
          if (poll.details) setSendResults(poll.details);

          if (poll.status === "completed" || poll.status === "failed") {
            stopPolling();
            setIsSending(false);
            if (poll.status === "failed" && poll.error) setSendError(poll.error);
          }
        }, 2000);
        return;
      }

      setIsSending(false);
      setJobProgress({
        processed: activeRecipients.length,
        total: activeRecipients.length,
        sent: res.sentCount ?? 0,
        failed: res.failedCount ?? 0,
      });
      setSendResults(res.details || []);
      if ((res.failedCount ?? 0) > 0 && (res.sentCount ?? 0) === 0) {
        const firstErr = res.details?.find((d) => !d.success && d.error)?.error;
        setSendError(firstErr || "Delivery failed. Check Mail Settings.");
      }
    } catch (error) {
      stopPolling();
      setIsSending(false);
      setJobProgress(null);
      setSendError(error instanceof Error ? error.message : "Network error.");
    }
  };

  if (variant === "modal" && !open) {
    return null;
  }

  const smtpConfigured = Boolean(
    emailConfig.smtp?.host && emailConfig.smtp?.username && emailConfig.smtp?.password
  );
  const oauthConfigured = Boolean(
    emailConfig.oauth?.clientId &&
      emailConfig.oauth?.clientSecret &&
      emailConfig.oauth?.refreshToken
  );
  const transportReady =
    emailConfig.mode === "smtp" ? smtpConfigured : oauthConfigured;

  const senderEmail =
    emailConfig.mode === "smtp"
      ? emailConfig.smtp?.fromEmail || emailConfig.smtp?.username || state.settings.contactEmail
      : emailConfig.oauth?.fromEmail || state.settings.contactEmail;

  const senderName =
    emailConfig.mode === "smtp"
      ? emailConfig.smtp?.fromName || "EQ14"
      : emailConfig.oauth?.fromName || "EQ14";

  const previewDoc = buildSandboxedEmailHtml(body, samplePreviewContact);

  const composeWindow = (
    <div className="space-y-3">
      {/* Compact Mail Queue Stats Bar (Standalone Embedded Mode) */}
      {variant === "embedded" && !hideWorkspaceChrome && (
        <div className="adm-card flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3 font-medium">
            <button
              type="button"
              onClick={() => {
                setWorkspaceView("queue");
                setQueueFilter("sent");
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 hover:underline"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>Sent:</span>
              <strong className="font-mono-num">{queueStats.sent}</strong>
            </button>
            <button
              type="button"
              onClick={() => {
                setWorkspaceView("queue");
                setQueueFilter("queued");
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 hover:underline"
            >
              <span className="h-2 w-2 rounded-full bg-sky-500" />
              <span>In Queue:</span>
              <strong className="font-mono-num">{queueStats.queued}</strong>
            </button>
            <button
              type="button"
              onClick={() => {
                setWorkspaceView("queue");
                setQueueFilter("rejected");
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 hover:underline"
            >
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              <span>Rejected:</span>
              <strong className="font-mono-num">{queueStats.rejected}</strong>
            </button>
            <span className="adm-text-subtle inline-flex items-center gap-1.5">
              <span>Remaining:</span>
              <strong className="font-mono-num text-[var(--eq-ink)]">{queueStats.remaining}</strong>
            </span>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[var(--eq-border)] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setWorkspaceView("compose")}
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 font-semibold",
                workspaceView === "compose" ? "adm-pill-active" : "adm-text-subtle"
              )}
            >
              Compose
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceView("queue")}
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 font-semibold",
                workspaceView === "queue" ? "adm-pill-active" : "adm-text-subtle"
              )}
            >
              AI Queue ({queueStats.total})
            </button>
          </div>
        </div>
      )}

      {workspaceView === "queue" && variant === "embedded" ? (
        /* CLEAN MAIL OUTBOX / AI DRAFT PERMISSION QUEUE */
        <div className="adm-card overflow-hidden rounded-2xl border border-[var(--eq-border-strong)] shadow-sm">
          <div className="adm-surface-muted flex flex-wrap items-center justify-between gap-2 border-b border-[var(--eq-border)] px-5 py-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold">AI Draft &amp; Outbox Queue</span>
              {workerRunning && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-sky-700 dark:text-sky-300">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Sending
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {queueStats.queued > 0 && (
                <>
                  <button
                    type="button"
                    disabled={queueBusy || workerRunning}
                    onClick={() => void handleApproveQueue()}
                    className="adm-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-bold disabled:opacity-50"
                  >
                    <Send className="h-3 w-3" aria-hidden="true" />
                    <span>Approve &amp; Send ({queueStats.queued})</span>
                  </button>
                  <button
                    type="button"
                    disabled={queueBusy}
                    onClick={() => void handleRejectQueue()}
                    className="adm-card inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/10"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    <span>Reject Pending</span>
                  </button>
                </>
              )}

              {(queueStats.sent > 0 || queueStats.rejected > 0) && (
                <button
                  type="button"
                  disabled={queueBusy}
                  onClick={async () => {
                    setQueueBusy(true);
                    const res = await adminActions.clearEmailQueueHistory();
                    setQueueBusy(false);
                    if (res.ok) applyQueueResponse(res);
                  }}
                  className="adm-card adm-text-subtle inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-medium hover:text-[var(--eq-ink)]"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>Clear Finished</span>
                </button>
              )}

              <button
                type="button"
                aria-label="Refresh queue"
                onClick={async () => {
                  const res = await adminActions.fetchEmailQueue();
                  if (res.ok) applyQueueResponse(res);
                }}
                className="adm-card inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Clean Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--eq-border)] px-5 py-2 text-[11px]">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All (${queueStats.total})` },
                  { id: "queued", label: `In Queue (${queueStats.queued})` },
                  { id: "sent", label: `Sent (${queueStats.sent})` },
                  { id: "rejected", label: `Rejected (${queueStats.rejected})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setQueueFilter(tab.id)}
                  className={cn(
                    "cursor-pointer rounded-md px-2.5 py-1 font-semibold",
                    queueFilter === tab.id ? "adm-pill-active" : "adm-text-subtle"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setWorkspaceView("compose")}
              className="adm-accent-text cursor-pointer font-semibold hover:underline"
            >
              + New AI / Manual Mail
            </button>
          </div>

          {sendError && (
            <div className="border-b border-[var(--eq-border)] bg-rose-500/10 px-5 py-2.5 text-xs font-medium text-rose-600">
              {sendError}
            </div>
          )}
          {statusNotice && !sendError && (
            <div className="border-b border-[var(--eq-border)] bg-emerald-500/10 px-5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {statusNotice}
            </div>
          )}

          {/* Queue List */}
          {filteredQueueItems.length === 0 ? (
            <div className="px-5 py-12 text-center text-xs">
              <p className="adm-text-subtle">
                No emails in this view. Upload an Excel / CSV in Compose to let AI create personalized drafts.
              </p>
              <button
                type="button"
                onClick={() => {
                  setWorkspaceView("compose");
                  setRecipientMode("upload");
                }}
                className="adm-btn-primary mt-3 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload Excel / CSV for AI Drafts</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--eq-border)]">
              {filteredQueueItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs hover:bg-[var(--eq-accent-soft)]/30"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDraft(item);
                      setEditSubject(item.subject);
                      setEditBody(item.body);
                    }}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">
                        {item.recipientName || item.recipientEmail}
                      </span>
                      {item.company && (
                        <span className="adm-text-subtle text-[11px]">· {item.company}</span>
                      )}
                      <span className="adm-text-subtle font-mono text-[11px]">
                        &lt;{item.recipientEmail}&gt;
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-medium">{item.subject}</p>
                    <p className="adm-text-subtle mt-0.5 truncate text-[11px]">
                      {item.error || item.contextSummary || item.body.replace(/<[^>]+>/g, " ").slice(0, 90)}
                    </p>
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={cn(
                        "rounded-md px-2 py-0.5 text-[10.5px] font-semibold capitalize",
                        item.status === "sent" &&
                          "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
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

                    {item.status === "queued" && (
                      <>
                        <button
                          type="button"
                          title="Approve & Send this email"
                          disabled={queueBusy}
                          onClick={() => void handleApproveQueue([item.id])}
                          className="adm-surface-muted inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border text-emerald-600 hover:border-emerald-500"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          title="Reject this email"
                          disabled={queueBusy}
                          onClick={() => void handleRejectQueue([item.id])}
                          className="adm-surface-muted inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border text-rose-600 hover:border-rose-500"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Inline Draft Preview / Edit Drawer */}
          {editingDraft && (
            <div className="adm-surface-muted space-y-3 border-t border-[var(--eq-border)] p-5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold">
                    Draft for {editingDraft.recipientName || editingDraft.recipientEmail}
                  </p>
                  <p className="adm-text-subtle font-mono text-[11px]">
                    {editingDraft.recipientEmail}
                    {editingDraft.contextSummary ? ` · ${editingDraft.contextSummary}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingDraft(null)}
                  className="adm-card rounded-md border p-1"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <input
                type="text"
                value={editSubject}
                onChange={(e) => setEditSubject(e.target.value)}
                className="adm-card h-9 w-full rounded-lg border px-3 text-xs font-semibold"
              />
              <textarea
                rows={7}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                className="adm-card w-full rounded-lg border p-3 text-xs leading-relaxed"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={queueBusy}
                    onClick={() => void handleSaveDraftEdit()}
                    className="adm-card cursor-pointer rounded-lg border px-3 py-1.5 font-semibold"
                  >
                    Save Draft
                  </button>
                  {editingDraft.status === "queued" && (
                    <button
                      type="button"
                      disabled={queueBusy}
                      onClick={async () => {
                        await handleSaveDraftEdit();
                        await handleApproveQueue([editingDraft.id]);
                      }}
                      className="adm-btn-primary cursor-pointer rounded-lg px-3 py-1.5 font-semibold"
                    >
                      Save &amp; Send
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  disabled={queueBusy}
                  onClick={async () => {
                    const res = await adminActions.deleteEmailQueueItem(editingDraft.id);
                    if (res.ok) applyQueueResponse(res);
                    setEditingDraft(null);
                  }}
                  className="cursor-pointer font-semibold text-rose-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* CLEAN MAIL COMPOSE WINDOW */
        <div className="adm-card overflow-hidden rounded-2xl border border-[var(--eq-border-strong)] shadow-sm">
          {/* Window Title Bar */}
          <div className="adm-surface-muted flex items-center justify-between gap-3 border-b border-[var(--eq-border)] px-5 py-3">
            <span className="text-xs font-bold tracking-wide">New Message</span>
            <div className="flex items-center gap-2">
              {!transportReady && (
                <Link
                  href="/settings"
                  className="rounded-md border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
                >
                  Setup Credentials
                </Link>
              )}
              <button
                type="button"
                onClick={() => setShowOverride((v) => !v)}
                className="adm-text-subtle hover:text-[var(--eq-ink)] inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showOverride ? "Hide Sender" : emailConfig.mode.toUpperCase()}</span>
              </button>
              {variant === "modal" && onClose && (
                <button
                  type="button"
                  aria-label="Close composer"
                  onClick={handleClose}
                  className="adm-text-subtle hover:text-[var(--eq-ink)] ml-1 cursor-pointer rounded-md p-1"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {showOverride && (
            <div className="adm-surface-muted space-y-2.5 border-b border-[var(--eq-border)] px-5 py-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="adm-text-subtle font-semibold">Session Sender Override</span>
                <div className="flex gap-1.5">
                  {(["smtp", "oauth"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        setEmailConfigOverride((prev) => ({
                          ...(prev ?? buildInitialConfig(state.settings.emailConfig)),
                          mode: m,
                        }))
                      }
                      className={cn(
                        "cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-semibold uppercase",
                        emailConfig.mode === m ? "adm-pill-active" : "adm-card"
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {emailConfig.mode === "smtp" ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                  <input
                    type="text"
                    value={emailConfig.smtp?.host || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEmailConfigOverride((prev) => {
                        const base = prev ?? buildInitialConfig(state.settings.emailConfig);
                        return { ...base, smtp: { ...DEFAULT_SMTP, ...(base.smtp || {}), host: val } };
                      });
                    }}
                    onBlur={(e) => {
                      const raw = e.target.value.trim().toLowerCase();
                      if (!raw.includes("://") && raw !== "gmail.com") return;
                      let host = raw.replace(/^[a-z0-9+.-]+:\/\//i, "").split("/")[0].split(":")[0];
                      if (host.startsWith("www.")) host = host.slice(4);
                      if (host === "gmail.com" || host === "mail.google.com") host = "smtp.gmail.com";
                      setEmailConfigOverride((prev) => {
                        const base = prev ?? buildInitialConfig(state.settings.emailConfig);
                        return { ...base, smtp: { ...DEFAULT_SMTP, ...(base.smtp || {}), host } };
                      });
                    }}
                    placeholder="smtp.zoho.com"
                    className="adm-card h-8 rounded-lg border px-2.5 text-xs"
                  />
                  <input
                    type="number"
                    value={emailConfig.smtp?.port ?? 465}
                    onChange={(e) => {
                      const port = Math.max(1, Math.min(65535, Number(e.target.value) || 465));
                      setEmailConfigOverride((prev) => {
                        const base = prev ?? buildInitialConfig(state.settings.emailConfig);
                        return { ...base, smtp: { ...DEFAULT_SMTP, ...(base.smtp || {}), port } };
                      });
                    }}
                    placeholder="465"
                    className="adm-card h-8 rounded-lg border px-2.5 text-xs"
                  />
                  <input
                    type="text"
                    value={emailConfig.smtp?.username || ""}
                    onChange={(e) => {
                      const username = e.target.value;
                      setEmailConfigOverride((prev) => {
                        const base = prev ?? buildInitialConfig(state.settings.emailConfig);
                        return { ...base, smtp: { ...DEFAULT_SMTP, ...(base.smtp || {}), username } };
                      });
                    }}
                    placeholder="Username"
                    className="adm-card h-8 rounded-lg border px-2.5 text-xs"
                  />
                  <input
                    type="password"
                    value={emailConfig.smtp?.password || ""}
                    onChange={(e) => {
                      const password = e.target.value;
                      setEmailConfigOverride((prev) => {
                        const base = prev ?? buildInitialConfig(state.settings.emailConfig);
                        return { ...base, smtp: { ...DEFAULT_SMTP, ...(base.smtp || {}), password } };
                      });
                    }}
                    placeholder="Password"
                    className="adm-card h-8 rounded-lg border px-2.5 text-xs"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                  <select
                    value={emailConfig.oauth?.provider || "zoho"}
                    onChange={(e) => {
                      const v = e.target.value;
                      const provider = v === "google" || v === "other" ? v : "zoho";
                      setEmailConfigOverride((prev) => {
                        const base = prev ?? buildInitialConfig(state.settings.emailConfig);
                        return { ...base, oauth: { ...DEFAULT_OAUTH, ...(base.oauth || {}), provider } };
                      });
                    }}
                    className="adm-card h-8 rounded-lg border px-2 text-xs"
                  >
                    <option value="zoho">Zoho</option>
                    <option value="google">Google</option>
                    <option value="other">Other</option>
                  </select>
                  <input
                    type="email"
                    value={emailConfig.oauth?.fromEmail || ""}
                    onChange={(e) => {
                      const fromEmail = e.target.value;
                      setEmailConfigOverride((prev) => {
                        const base = prev ?? buildInitialConfig(state.settings.emailConfig);
                        return { ...base, oauth: { ...DEFAULT_OAUTH, ...(base.oauth || {}), fromEmail } };
                      });
                    }}
                    placeholder="Sender email"
                    className="adm-card h-8 rounded-lg border px-2.5 text-xs"
                  />
                  <input
                    type="text"
                    value={emailConfig.oauth?.clientId || ""}
                    onChange={(e) => {
                      const clientId = e.target.value;
                      setEmailConfigOverride((prev) => {
                        const base = prev ?? buildInitialConfig(state.settings.emailConfig);
                        return { ...base, oauth: { ...DEFAULT_OAUTH, ...(base.oauth || {}), clientId } };
                      });
                    }}
                    placeholder="Client ID"
                    className="adm-card h-8 rounded-lg border px-2.5 text-xs"
                  />
                  <input
                    type="password"
                    value={emailConfig.oauth?.refreshToken || ""}
                    onChange={(e) => {
                      const refreshToken = e.target.value;
                      setEmailConfigOverride((prev) => {
                        const base = prev ?? buildInitialConfig(state.settings.emailConfig);
                        return { ...base, oauth: { ...DEFAULT_OAUTH, ...(base.oauth || {}), refreshToken } };
                      });
                    }}
                    placeholder="Refresh token"
                    className="adm-card h-8 rounded-lg border px-2.5 text-xs"
                  />
                </div>
              )}
            </div>
          )}

          {/* From Header Row */}
          <div className="flex items-center gap-3 border-b border-[var(--eq-border)] px-5 py-2.5 text-xs">
            <span className="adm-text-subtle w-14 shrink-0 font-semibold">From</span>
            <span className="truncate font-medium">
              {senderName} <span className="adm-text-subtle">&lt;{senderEmail}&gt;</span>
            </span>
            {currentUserEmail && (
              <span className="adm-text-subtle ml-auto hidden text-[11px] sm:inline">
                {currentUserEmail}
              </span>
            )}
          </div>

          {/* To Header Row */}
          <div className="border-b border-[var(--eq-border)] px-5 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="adm-text-subtle w-14 shrink-0 font-semibold">To</span>

              {recipientMode === "single" ? (
                <input
                  type="email"
                  aria-label="Recipient email address"
                  value={singleEmail}
                  onChange={(e) => setSingleEmail(e.target.value)}
                  placeholder="recipient@company.com"
                  className="min-w-48 flex-1 bg-transparent py-1 text-sm outline-none"
                />
              ) : (
                <span className="flex-1 text-xs font-medium">
                  {recipientMode === "crm" &&
                    (crmScope === "all"
                      ? `All CRM contacts (${activeRecipients.length})`
                      : `${activeRecipients.length} selected CRM lead${activeRecipients.length === 1 ? "" : "s"}`)}
                  {recipientMode === "upload" &&
                    (uploadedFileName
                      ? `${uploadedFileName} (${uploadedContacts.length} contacts parsed)`
                      : "Upload Excel or CSV for AI personalized drafts")}
                  {recipientMode === "manual" &&
                    `${manualEmails.length} manual recipient${manualEmails.length === 1 ? "" : "s"}`}
                </span>
              )}

              <div className="flex items-center gap-1 rounded-lg border border-[var(--eq-border)] p-0.5 text-[11px]">
                {(
                  [
                    { key: "single", label: "Single" },
                    { key: "crm", label: "CRM" },
                    { key: "upload", label: "CSV/Excel" },
                    { key: "manual", label: "List" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setRecipientMode(opt.key);
                      setSendError(null);
                    }}
                    className={cn(
                      "cursor-pointer rounded-md px-2 py-0.5 font-semibold transition-colors",
                      recipientMode === opt.key
                        ? "adm-pill-active"
                        : "adm-text-subtle hover:text-[var(--eq-ink)]"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {recipientMode === "crm" && (
              <div className="mt-2.5 ml-0 space-y-2 sm:ml-16">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      name="crm-scope-simple"
                      checked={crmScope === "all"}
                      onChange={() => setCrmScope("all")}
                    />
                    <span>All CRM with email ({leadsWithEmail.length})</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      name="crm-scope-simple"
                      checked={crmScope === "selected"}
                      onChange={() => setCrmScope("selected")}
                    />
                    <span>Choose contacts ({selectedLeadIds.length})</span>
                  </label>
                </div>

                {crmScope === "selected" && (
                  <div className="adm-surface-muted space-y-2 rounded-xl border p-2.5">
                    <div className="relative">
                      <Search
                        aria-hidden="true"
                        className="adm-text-subtle pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
                      />
                      <input
                        type="text"
                        value={crmSearch}
                        onChange={(e) => setCrmSearch(e.target.value)}
                        placeholder="Search CRM leads..."
                        className="adm-card h-8 w-full rounded-lg border pr-3 pl-8 text-xs"
                      />
                    </div>
                    <div className="max-h-36 divide-y divide-[var(--eq-border)] overflow-y-auto">
                      {filteredCrmLeads.map((lead) => {
                        const checked = selectedLeadIds.includes(lead.id);
                        return (
                          <label
                            key={lead.id}
                            className="flex cursor-pointer items-center justify-between gap-2 px-1.5 py-1.5 text-xs"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedLeadIds((prev) =>
                                    checked
                                      ? prev.filter((id) => id !== lead.id)
                                      : [...prev, lead.id]
                                  )
                                }
                              />
                              <span className="truncate font-medium">{lead.fullName}</span>
                            </span>
                            <span className="adm-text-subtle truncate font-mono text-[11px]">
                              {lead.email}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Excel / CSV Upload + AI Drafting + Auto-Send Gate */}
            {recipientMode === "upload" && (
              <div className="adm-surface-muted mt-2.5 ml-0 space-y-2.5 rounded-xl border p-3 sm:ml-16">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="adm-card inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:border-[var(--eq-accent)]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--eq-accent)]" aria-hidden="true" />
                    <span>{uploadedFileName ? "Replace .xlsx / .csv" : "Upload .xlsx / .csv"}</span>
                  </button>

                  {variant === "embedded" && (
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                      <input
                        type="checkbox"
                        checked={autoSend}
                        onChange={(e) => setAutoSend(e.target.checked)}
                      />
                      <span>Auto-Send without approval</span>
                    </label>
                  )}
                </div>

                {importError && <p className="text-xs text-rose-600">{importError}</p>}

                {uploadedContacts.length > 0 && (
                  <div className="space-y-2.5 border-t border-[var(--eq-border)] pt-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[var(--eq-ink)]">
                        {uploadedContacts.length} contact{uploadedContacts.length === 1 ? "" : "s"} ready from {uploadedFileName}
                      </span>
                      {samplePreviewContact && (
                        <span className="adm-text-subtle">
                          Sample merge: {samplePreviewContact.name || samplePreviewContact.email}
                          {samplePreviewContact.company ? ` (${samplePreviewContact.company})` : ""}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={templateQueueBusy || aiGenerating}
                        onClick={() => void handleQueueBulkTemplateFromSheet()}
                        className="adm-card inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--eq-accent)] px-3 text-xs font-bold text-[var(--eq-accent)] hover:bg-[var(--eq-accent-soft)] disabled:opacity-50"
                      >
                        {templateQueueBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <LayoutTemplate className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {autoSend
                            ? `Auto-Send Template (${uploadedContacts.length})`
                            : `Queue Template for Review (${uploadedContacts.length})`}
                        </span>
                      </button>

                      {variant === "embedded" && (
                        <>
                          <input
                            type="text"
                            value={aiGoal}
                            onChange={(e) => setAiGoal(e.target.value)}
                            placeholder="Optional AI goal (e.g. Pitch EQ14 leadership workshops)"
                            className="adm-card h-8 min-w-44 flex-1 rounded-lg border px-2.5 text-xs"
                          />
                          <select
                            aria-label="AI email tone"
                            value={aiTone}
                            onChange={(e) => {
                              const v = e.target.value;
                              setAiTone(
                                v === "concise" || v === "warm" ? v : "professional"
                              );
                            }}
                            className="adm-card h-8 rounded-lg border px-2 text-xs"
                          >
                            <option value="professional">Professional</option>
                            <option value="concise">Concise</option>
                            <option value="warm">Warm</option>
                          </select>
                          <button
                            type="button"
                            disabled={aiGenerating || templateQueueBusy}
                            onClick={() => void handleAiDraftFromSheet()}
                            className="adm-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold disabled:opacity-50"
                          >
                            {aiGenerating ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {aiGenerating
                                ? "Drafting..."
                                : autoSend
                                  ? `AI Draft & Auto-Send (${uploadedContacts.length})`
                                  : `AI Draft to Queue (${uploadedContacts.length})`}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                    <p className="adm-text-subtle text-[11px]">
                      Use merge tags like <code className="font-mono">{"{{first_name}}"}</code>,{" "}
                      <code className="font-mono">{"{{company}}"}</code>, or{" "}
                      <code className="font-mono">{"{{name}}"}</code> in your HTML template below — or click <strong>Send ({uploadedContacts.length})</strong> directly to dispatch now.
                    </p>
                  </div>
                )}
              </div>
            )}

            {recipientMode === "manual" && (
              <div className="mt-2.5 ml-0 sm:ml-16">
                <textarea
                  rows={3}
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder="Paste emails separated by commas or new lines..."
                  className="adm-surface-muted w-full rounded-xl border p-2.5 font-mono text-xs outline-none"
                />
              </div>
            )}
          </div>

          {/* Subject Header Row + Template Selector */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--eq-border)] px-5 py-2.5">
            <label
              htmlFor="email-subject"
              className="adm-text-subtle w-14 shrink-0 text-xs font-semibold"
            >
              Subject
            </label>
            <input
              id="email-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Add a subject (supports {{first_name}}, {{company}})..."
              maxLength={200}
              className="min-w-44 flex-1 bg-transparent py-1 text-sm font-medium outline-none"
            />
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Load HTML email template"
                value=""
                onChange={(e) => {
                  const val = e.target.value;
                  const builtin = STARTER_HTML_TEMPLATES.find((t) => t.id === val);
                  if (builtin) {
                    setSubject(builtin.subject);
                    setBody(builtin.htmlBody);
                    setSelectedTemplateLabel(builtin.name);
                    setSendError(null);
                    setComposerTab("preview");
                    return;
                  }
                  const custom = savedTemplates.find((t) => t.id === val);
                  if (custom) {
                    setSubject(custom.subject);
                    setBody(custom.htmlBody);
                    setSelectedTemplateLabel(custom.name);
                    setSendError(null);
                    setComposerTab("preview");
                  }
                }}
                className="adm-surface-muted h-7 max-w-44 cursor-pointer rounded-md border px-2 text-[11px] font-semibold"
              >
                <option value="">Load Template...</option>
                <optgroup label="Starter HTML Designs">
                  {STARTER_HTML_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </optgroup>
                {savedTemplates.length > 0 && (
                  <optgroup label="Saved Custom Templates">
                    {savedTemplates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>

              <button
                type="button"
                onClick={() => setShowSaveTemplateBox((prev) => !prev)}
                title="Save current subject and HTML body as a reusable template"
                className="adm-surface-muted inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
              >
                <BookmarkPlus className="h-3 w-3 text-[var(--eq-accent)]" aria-hidden="true" />
                <span className="hidden sm:inline">Save</span>
              </button>
            </div>
          </div>

          {showSaveTemplateBox && (
            <div className="adm-surface-muted flex flex-wrap items-center gap-2 border-b border-[var(--eq-border)] px-5 py-2.5 text-xs">
              <input
                type="text"
                value={saveTemplateName}
                onChange={(e) => setSaveTemplateName(e.target.value)}
                placeholder="Template name (e.g. Q2 Leadership Pitch)..."
                className="adm-card h-8 min-w-48 flex-1 rounded-lg border px-2.5 text-xs"
              />
              <input
                type="text"
                value={saveTemplateCategory}
                onChange={(e) => setSaveTemplateCategory(e.target.value)}
                placeholder="Category"
                className="adm-card h-8 w-28 rounded-lg border px-2.5 text-xs"
              />
              <button
                type="button"
                disabled={savingTemplate}
                onClick={() => void handleSaveCurrentAsTemplate()}
                className="adm-btn-primary inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-3 text-xs font-bold disabled:opacity-50"
              >
                {savingTemplate ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <Check className="h-3 w-3" aria-hidden="true" />}
                <span>Save Template</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSaveTemplateBox(false)}
                className="adm-card h-8 cursor-pointer rounded-lg border px-2.5 text-xs"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Clean HTML Format Composer + Visual Designer + Preview */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--eq-border)] px-5 py-1.5 text-[11px]">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setComposerTab("write")}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1 py-1 font-semibold transition-colors",
                    composerTab === "write"
                      ? "text-[var(--eq-accent)]"
                      : "adm-text-subtle hover:text-[var(--eq-ink)]"
                  )}
                >
                  <PenLine className="h-3 w-3" aria-hidden="true" />
                  <span>HTML / Write</span>
                </button>
                <button
                  type="button"
                  onClick={() => setComposerTab("design")}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1 py-1 font-semibold transition-colors",
                    composerTab === "design"
                      ? "text-[var(--eq-accent)]"
                      : "adm-text-subtle hover:text-[var(--eq-ink)]"
                  )}
                >
                  <LayoutTemplate className="h-3 w-3" aria-hidden="true" />
                  <span>HTML Designer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setComposerTab("preview")}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1 py-1 font-semibold transition-colors",
                    composerTab === "preview"
                      ? "text-[var(--eq-accent)]"
                      : "adm-text-subtle hover:text-[var(--eq-ink)]"
                  )}
                >
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  <span>Preview</span>
                </button>
              </div>

              {composerTab === "preview" ? (
                <div className="flex items-center gap-1 rounded-md border border-[var(--eq-border)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport("desktop")}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 font-semibold",
                      previewViewport === "desktop" ? "adm-pill-active" : "adm-text-subtle"
                    )}
                  >
                    <Monitor className="h-3 w-3" aria-hidden="true" />
                    <span>Desktop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport("mobile")}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 font-semibold",
                      previewViewport === "mobile" ? "adm-pill-active" : "adm-text-subtle"
                    )}
                  >
                    <Smartphone className="h-3 w-3" aria-hidden="true" />
                    <span>Mobile</span>
                  </button>
                </div>
              ) : (
                <span className="adm-text-subtle">Supports rich HTML + merge variables</span>
              )}
            </div>

            {composerTab === "write" && (
              <>
                <div className="adm-surface-muted flex flex-wrap items-center gap-1 border-b border-[var(--eq-border)] px-4 py-1.5">
                  {(
                    [
                      { action: "bold", label: "Bold", icon: Bold },
                      { action: "italic", label: "Italic", icon: Italic },
                      { action: "heading", label: "H2", icon: Heading2 },
                      { action: "bullet", label: "List", icon: List },
                      { action: "link", label: "Link", icon: Link2 },
                      { action: "button", label: "Button", icon: MousePointerClick },
                    ] as const
                  ).map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <button
                        key={tool.action}
                        type="button"
                        onClick={() => applySnippetToBody(tool.action)}
                        title={tool.label}
                        className="adm-card inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-medium hover:border-[var(--eq-accent)]"
                      >
                        <Icon className="h-3 w-3" aria-hidden="true" />
                        <span className="hidden sm:inline">{tool.label}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => applySnippetToBody("callout")}
                    className="adm-card inline-flex h-7 cursor-pointer items-center rounded-md border px-2 text-[11px] font-medium hover:border-[var(--eq-accent)]"
                  >
                    Callout Box
                  </button>

                  <span className="mx-1 h-4 w-px bg-[var(--eq-border)]" aria-hidden="true" />

                  <div className="flex flex-wrap items-center gap-1">
                    {["{{first_name}}", "{{name}}", "{{company}}", "{{email}}"].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => insertMergeTag(tag)}
                        className="cursor-pointer rounded-md border border-[var(--eq-border)] bg-[var(--eq-accent-soft)]/50 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--eq-accent)] hover:border-[var(--eq-accent)]"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  ref={bodyInputRef}
                  id="email-body"
                  rows={8}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write plain text or rich HTML email... Or switch to HTML Designer above to build a styled card layout."
                  className="min-h-[168px] w-full resize-y bg-transparent px-4 py-3 font-mono text-[13px] leading-relaxed outline-none"
                />
              </>
            )}

            {composerTab === "design" && (
              <div className="space-y-3 p-5 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="adm-text-subtle mb-1 block font-semibold">Brand Accent</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={designInput.accentColor}
                        onChange={(e) =>
                          setDesignInput((prev) => ({ ...prev, accentColor: e.target.value }))
                        }
                        className="h-9 w-12 cursor-pointer rounded-lg border border-[var(--eq-border)] bg-transparent p-0.5"
                      />
                      <input
                        type="text"
                        value={designInput.accentColor}
                        onChange={(e) =>
                          setDesignInput((prev) => ({ ...prev, accentColor: e.target.value }))
                        }
                        className="adm-surface-muted h-9 flex-1 rounded-lg border px-2.5 font-mono text-xs"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="adm-text-subtle mb-1 block font-semibold">Eyebrow Label</label>
                    <input
                      type="text"
                      value={designInput.eyebrow}
                      onChange={(e) =>
                        setDesignInput((prev) => ({ ...prev, eyebrow: e.target.value }))
                      }
                      className="adm-surface-muted h-9 w-full rounded-lg border px-3 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="adm-text-subtle mb-1 block font-semibold">Card Headline</label>
                    <input
                      type="text"
                      value={designInput.headline}
                      onChange={(e) =>
                        setDesignInput((prev) => ({ ...prev, headline: e.target.value }))
                      }
                      className="adm-surface-muted h-9 w-full rounded-lg border px-3 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="adm-text-subtle mb-1 block font-semibold">Greeting</label>
                    <input
                      type="text"
                      value={designInput.greeting}
                      onChange={(e) =>
                        setDesignInput((prev) => ({ ...prev, greeting: e.target.value }))
                      }
                      className="adm-surface-muted h-9 w-full rounded-lg border px-3 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="adm-text-subtle mb-1 block font-semibold">
                    Intro Paragraphs (blank line separates paragraphs)
                  </label>
                  <textarea
                    rows={3}
                    value={designInput.intro}
                    onChange={(e) =>
                      setDesignInput((prev) => ({ ...prev, intro: e.target.value }))
                    }
                    className="adm-surface-muted w-full rounded-lg border p-2.5 text-xs leading-relaxed"
                  />
                </div>

                <div>
                  <label className="adm-text-subtle mb-1 block font-semibold">
                    Highlight Bullet Card (one bullet per line)
                  </label>
                  <textarea
                    rows={3}
                    value={designInput.highlightsText}
                    onChange={(e) =>
                      setDesignInput((prev) => ({ ...prev, highlightsText: e.target.value }))
                    }
                    className="adm-surface-muted w-full rounded-lg border p-2.5 text-xs leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="adm-text-subtle mb-1 block font-semibold">CTA Button Label</label>
                    <input
                      type="text"
                      value={designInput.ctaLabel}
                      onChange={(e) =>
                        setDesignInput((prev) => ({ ...prev, ctaLabel: e.target.value }))
                      }
                      className="adm-surface-muted h-9 w-full rounded-lg border px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="adm-text-subtle mb-1 block font-semibold">CTA Button URL</label>
                    <input
                      type="url"
                      value={designInput.ctaUrl}
                      onChange={(e) =>
                        setDesignInput((prev) => ({ ...prev, ctaUrl: e.target.value }))
                      }
                      className="adm-surface-muted h-9 w-full rounded-lg border px-3 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="adm-text-subtle mb-1 block font-semibold">Email Sign-Off</label>
                  <textarea
                    rows={2}
                    value={designInput.signOff}
                    onChange={(e) =>
                      setDesignInput((prev) => ({ ...prev, signOff: e.target.value }))
                    }
                    className="adm-surface-muted w-full rounded-lg border p-2.5 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="adm-text-subtle text-[11px]">
                    Generates responsive inline-CSS HTML compatible with Gmail, Outlook &amp; Zoho Mail.
                  </span>
                  <button
                    type="button"
                    onClick={handleApplyVisualDesign}
                    className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold"
                  >
                    <LayoutTemplate className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Apply HTML Design &amp; Preview</span>
                  </button>
                </div>
              </div>
            )}

            {composerTab === "preview" && (
              <div className="bg-[var(--eq-surface-muted)]/40 p-4">
                {samplePreviewContact && (
                  <p className="adm-text-subtle mb-2 text-center text-[11px]">
                    Live personalized preview for{" "}
                    <strong className="text-[var(--eq-ink)]">
                      {samplePreviewContact.name || samplePreviewContact.email}
                    </strong>
                    {samplePreviewContact.company ? ` (${samplePreviewContact.company})` : ""}
                  </p>
                )}
                <div
                  className={cn(
                    "mx-auto overflow-hidden rounded-xl border border-[var(--eq-border)] bg-white shadow-xs transition-all",
                    previewViewport === "mobile" ? "max-w-[390px]" : "w-full"
                  )}
                >
                  <iframe
                    title="Email preview"
                    sandbox=""
                    srcDoc={previewDoc}
                    className="h-64 w-full bg-white sm:h-72"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Attachments Row */}
          <div className="border-t border-[var(--eq-border)] px-5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={attachInputRef}
                  type="file"
                  multiple
                  onChange={(e) => void handleAttachFiles(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => attachInputRef.current?.click()}
                  className="adm-surface-muted inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
                >
                  <Paperclip className="h-3 w-3 text-[var(--eq-accent)]" aria-hidden="true" />
                  <span>Attach Files</span>
                </button>
                <span className="adm-text-subtle text-[11px]">
                  {attachments.length > 0
                    ? `${attachments.length}/5 attached`
                    : "PDF, DOCX, images or decks (max 5 files, 8 MB total)"}
                </span>
              </div>
              {attachmentError && (
                <span className="text-[11px] font-medium text-rose-600">{attachmentError}</span>
              )}
            </div>

            {attachments.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {attachments.map((att, idx) => (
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
                        setAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="adm-text-subtle ml-0.5 cursor-pointer hover:text-rose-600"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {statusNotice && (
            <div className="border-t border-[var(--eq-border)] bg-emerald-500/10 px-5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {statusNotice}
            </div>
          )}

          {(jobProgress || sendError) && (
            <div className="space-y-2 border-t border-[var(--eq-border)] px-5 py-3 text-xs">
              {jobProgress && (
                <div className="flex items-center justify-between gap-2 font-medium">
                  <span className="flex items-center gap-1.5">
                    {isSending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--eq-accent)]" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    )}
                    <span>
                      {isSending
                        ? `Sending ${jobProgress.processed} of ${jobProgress.total}...`
                        : `Sent ${jobProgress.sent} of ${jobProgress.total}`}
                    </span>
                  </span>
                  {jobProgress.failed > 0 && (
                    <span className="text-rose-600">{jobProgress.failed} failed</span>
                  )}
                </div>
              )}

              {sendError && (
                <div role="alert" className="flex items-center gap-2 font-medium text-rose-600">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{sendError}</span>
                </div>
              )}
            </div>
          )}

          {sendResults.length > 0 && (
            <div className="max-h-40 overflow-y-auto border-t border-[var(--eq-border)] px-5 py-2 text-xs">
              <div className="divide-y divide-[var(--eq-border)]">
                {sendResults.map((row) => (
                  <div key={row.email} className="flex items-center justify-between gap-3 py-1.5">
                    <span className="truncate font-mono text-[11px]">{row.email}</span>
                    <span
                      className={cn(
                        "shrink-0 font-semibold",
                        row.success ? "text-emerald-600" : "text-rose-600"
                      )}
                    >
                      {row.success ? "Sent" : row.error || "Failed"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Clean Mail Compose Footer */}
          <div className="adm-surface-muted flex flex-wrap items-center justify-between gap-3 border-t border-[var(--eq-border)] px-5 py-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleSendEmails()}
                disabled={isSending || activeRecipients.length === 0}
                className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {isSending
                    ? "Sending..."
                    : recipientMode === "single"
                      ? "Send"
                      : `Send (${activeRecipients.length})`}
                </span>
              </button>

              {recipientMode !== "single" && (
                <select
                  aria-label="Send rate per minute"
                  value={ratePerMinute}
                  onChange={(e) => setRatePerMinuteOverride(Number(e.target.value) || 20)}
                  className="adm-card h-9 cursor-pointer rounded-xl border px-2.5 text-xs font-medium"
                >
                  <option value={10}>10 / min</option>
                  <option value={20}>20 / min</option>
                  <option value={45}>45 / min</option>
                  <option value={60}>60 / min</option>
                </select>
              )}
            </div>

            <div className="flex items-center gap-2">
              {(subject || body || singleEmail || manualText || attachments.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setSubject("");
                    setBody("");
                    setSingleEmail("");
                    setManualText("");
                    setAttachments([]);
                    setAttachmentError(null);
                    setSendError(null);
                    setStatusNotice(null);
                    setSendResults([]);
                    setJobProgress(null);
                  }}
                  aria-label="Discard draft"
                  className="adm-text-subtle hover:text-rose-600 inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Discard</span>
                </button>
              )}
              {variant === "modal" && onClose && (
                <button
                  type="button"
                  onClick={handleClose}
                  className="adm-card h-9 cursor-pointer rounded-xl border px-3.5 text-xs font-semibold"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (variant === "embedded") {
    return composeWindow;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto">{composeWindow}</div>
    </div>
  );
}
