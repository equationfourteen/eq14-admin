"use client";

import React, { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import { adminActions } from "@/lib/adminStore";
import { downloadExcelWorkbook } from "@/lib/excelExport";
import { cn, downloadCsv } from "@/lib/utils";
import type { CrmStatus } from "@/types/admin";
import { DetailDrawer } from "@/components/ui/DetailDrawer";

type CrmFieldKey =
  | "fullName"
  | "company"
  | "phone"
  | "email"
  | "source"
  | "status"
  | "notes";

type ColumnMapping = Record<CrmFieldKey, string>;

interface ParsedSheet {
  name: string;
  headers: string[];
  rows: Record<string, string>[];
}

interface PreviewLeadRow {
  rowNumber: number;
  fullName: string;
  company: string;
  phone: string;
  email: string;
  source: string;
  status: CrmStatus;
  notes: string;
  issue: string;
  isDuplicate: boolean;
}

const CRM_STATUS_OPTIONS: CrmStatus[] = [
  "New",
  "Contacted",
  "Qualified",
  "Proposal Sent",
  "Converted",
  "Lost",
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FIELD_DEFINITIONS: Array<{
  key: CrmFieldKey;
  label: string;
  required?: boolean;
  aliases: string[];
}> = [
  {
    key: "fullName",
    label: "Name *",
    required: true,
    aliases: ["name", "full name", "fullname", "contact name", "lead name", "client name", "person", "candidate"],
  },
  {
    key: "company",
    label: "Company Name",
    aliases: ["company", "company name", "organization", "organisation", "org", "account", "firm", "business"],
  },
  {
    key: "phone",
    label: "Phone Number",
    aliases: ["phone", "phone number", "mobile", "mobile number", "number", "contact", "contact number", "tel", "telephone", "whatsapp"],
  },
  {
    key: "email",
    label: "Email",
    aliases: ["email", "email address", "mail", "e-mail", "email id", "work email"],
  },
  {
    key: "source",
    label: "Source",
    aliases: ["source", "lead source", "channel", "origin", "campaign"],
  },
  {
    key: "status",
    label: "Status",
    aliases: ["status", "stage", "pipeline", "lead status"],
  },
  {
    key: "notes",
    label: "Notes",
    aliases: ["notes", "note", "remarks", "comment", "comments", "description", "summary"],
  },
];

function formatSpreadsheetCell(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return "";
    if (Math.abs(raw) >= 1_000_000 && Number.isInteger(raw)) {
      return raw.toFixed(0);
    }
    return String(raw).trim();
  }
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  return String(raw).trim();
}

function normalizeStatusValue(raw: string, fallback: CrmStatus): CrmStatus {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return fallback;
  const matched = CRM_STATUS_OPTIONS.find((opt) => opt.toLowerCase() === cleaned);
  if (matched) return matched;
  if (cleaned === "proposal" || cleaned === "quote") return "Proposal Sent";
  if (cleaned === "won" || cleaned === "closed" || cleaned === "closed won") return "Converted";
  if (cleaned === "closed lost" || cleaned === "rejected") return "Lost";
  return fallback;
}

function autoDetectMapping(headers: string[]): ColumnMapping {
  const normalizedHeaders = headers.map((h) => ({
    raw: h,
    norm: h.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " "),
  }));

  const used = new Set<string>();
  const mapping: ColumnMapping = {
    fullName: "",
    company: "",
    phone: "",
    email: "",
    source: "",
    status: "",
    notes: "",
  };

  for (const field of FIELD_DEFINITIONS) {
    const exact = normalizedHeaders.find(
      (h) => !used.has(h.raw) && field.aliases.includes(h.norm)
    );
    const partial =
      exact ||
      normalizedHeaders.find(
        (h) =>
          !used.has(h.raw) &&
          field.aliases.some((alias) => h.norm.includes(alias) || alias.includes(h.norm))
      );
    if (partial) {
      mapping[field.key] = partial.raw;
      used.add(partial.raw);
    }
  }

  return mapping;
}

function parseWorkbookToSheets(workbook: XLSX.WorkBook): ParsedSheet[] {
  const sheets: ParsedSheet[] = [];
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      defval: "",
      blankrows: false,
    });
    if (!matrix || matrix.length === 0) continue;

    const rawHeaders = (matrix[0] || []).map((cell, idx) => {
      const label = formatSpreadsheetCell(cell);
      return label || `Column ${idx + 1}`;
    });

    const uniqueHeaders: string[] = [];
    const seen = new Map<string, number>();
    for (const h of rawHeaders) {
      const count = seen.get(h) || 0;
      seen.set(h, count + 1);
      uniqueHeaders.push(count === 0 ? h : `${h} (${count + 1})`);
    }

    const rows: Record<string, string>[] = [];
    for (let r = 1; r < matrix.length; r += 1) {
      const rowArray = matrix[r] || [];
      const record: Record<string, string> = {};
      let hasAnyValue = false;
      for (let c = 0; c < uniqueHeaders.length; c += 1) {
        const val = formatSpreadsheetCell(rowArray[c]);
        if (val) hasAnyValue = true;
        record[uniqueHeaders[c]] = val;
      }
      if (hasAnyValue) rows.push(record);
    }

    if (uniqueHeaders.length > 0 && rows.length > 0) {
      sheets.push({ name, headers: uniqueHeaders, rows });
    }
  }
  return sheets;
}

interface CrmImportDrawerProps {
  open: boolean;
  onClose: () => void;
  existingEmails: Set<string>;
  assignableUsers?: Array<{ id: string; fullName: string; email: string }>;
  onImported: (summary: {
    importedCount: number;
    skippedCount: number;
    fileName: string;
  }) => void;
}

export function CrmImportDrawer({
  open,
  onClose,
  existingEmails,
  assignableUsers,
  onImported,
}: CrmImportDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<ParsedSheet[]>([]);
  const [activeSheetName, setActiveSheetName] = useState("");
  const [mapping, setMapping] = useState<ColumnMapping>({
    fullName: "",
    company: "",
    phone: "",
    email: "",
    source: "",
    status: "",
    notes: "",
  });
  const [defaultSource, setDefaultSource] = useState("Excel / CSV Import");
  const [defaultStatus, setDefaultStatus] = useState<CrmStatus>("New");
  const [assignToUserId, setAssignToUserId] = useState("");
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [parseError, setParseError] = useState("");
  const [importing, setImporting] = useState(false);

  const activeSheet = useMemo(
    () => sheets.find((s) => s.name === activeSheetName) || sheets[0] || null,
    [sheets, activeSheetName]
  );

  const resetState = () => {
    setFileName("");
    setSheets([]);
    setActiveSheetName("");
    setMapping({
      fullName: "",
      company: "",
      phone: "",
      email: "",
      source: "",
      status: "",
      notes: "",
    });
    setParseError("");
    setImporting(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClose = () => {
    if (importing) return;
    resetState();
    onClose();
  };

  const handleDownloadXlsxTemplate = () => {
    downloadExcelWorkbook("eq14-crm-leads-template.xlsx", [
      {
        name: "CRM Leads",
        headers: ["Name", "Company Name", "Phone Number", "Email", "Source", "Status", "Notes"],
        rows: [
          [
            "Ananya Sharma",
            "Vanguard Manufacturing Ltd",
            "+91 98200 11223",
            "ananya.sharma@example.com",
            "Cold Outreach",
            "New",
            "Interested in Q3 leadership workshop for 40 managers.",
          ],
          [
            "Vikram Nair",
            "Apex FinServe Pvt Ltd",
            "+91 98111 44556",
            "vikram.nair@example.com",
            "LinkedIn",
            "Contacted",
            "Follow-up call scheduled this Friday at 3 PM IST.",
          ],
        ],
      },
    ]);
  };

  const handleDownloadCsvTemplate = () => {
    downloadCsv(
      "eq14-crm-leads-template.csv",
      ["Name", "Company Name", "Phone Number", "Email", "Source", "Status", "Notes"],
      [
        [
          "Ananya Sharma",
          "Vanguard Manufacturing Ltd",
          "+91 98200 11223",
          "ananya.sharma@example.com",
          "Cold Outreach",
          "New",
          "Interested in Q3 leadership workshop for 40 managers.",
        ],
      ]
    );
  };

  const handleFile = async (file: File) => {
    setParseError("");
    const lower = file.name.toLowerCase();
    if (
      !lower.endsWith(".xlsx") &&
      !lower.endsWith(".xls") &&
      !lower.endsWith(".csv") &&
      !lower.endsWith(".ods")
    ) {
      setParseError("Please upload an Excel (.xlsx, .xls, .ods) or CSV (.csv) file.");
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array", raw: true });
      const parsed = parseWorkbookToSheets(workbook);
      if (parsed.length === 0) {
        setParseError("No data rows found in this spreadsheet. Check that row 1 has column headers.");
        return;
      }
      setFileName(file.name);
      setSheets(parsed);
      setActiveSheetName(parsed[0].name);
      setMapping(autoDetectMapping(parsed[0].headers));
    } catch (error) {
      setParseError(
        error instanceof Error ? `Could not read file: ${error.message}` : "Failed to parse Excel/CSV file."
      );
    }
  };

  const handleSheetChange = (sheetName: string) => {
    setActiveSheetName(sheetName);
    const chosen = sheets.find((s) => s.name === sheetName);
    if (chosen) {
      setMapping(autoDetectMapping(chosen.headers));
    }
  };

  const previewRows = useMemo<PreviewLeadRow[]>(() => {
    if (!activeSheet) return [];
    const seenBatchEmails = new Set<string>();
    return activeSheet.rows.slice(0, 1000).map((row, idx) => {
      const fullName = mapping.fullName ? (row[mapping.fullName] || "").slice(0, 160) : "";
      const company = mapping.company ? (row[mapping.company] || "").slice(0, 180) : "";
      const phone = mapping.phone ? (row[mapping.phone] || "").slice(0, 40) : "";
      const email = mapping.email ? (row[mapping.email] || "").slice(0, 254) : "";
      const source =
        (mapping.source ? row[mapping.source] : "") || defaultSource.trim() || "Excel / CSV Import";
      const statusRaw = mapping.status ? row[mapping.status] || "" : "";
      const status = normalizeStatusValue(statusRaw, defaultStatus);
      const notes = mapping.notes ? (row[mapping.notes] || "").slice(0, 4000) : "";

      let issue = "";
      let isDuplicate = false;

      if (!fullName) {
        issue = "Missing Name";
      } else if (email && !EMAIL_REGEX.test(email)) {
        issue = "Invalid email format";
      } else if (skipDuplicates && email) {
        const lowerEmail = email.toLowerCase();
        if (existingEmails.has(lowerEmail) || seenBatchEmails.has(lowerEmail)) {
          isDuplicate = true;
          issue = "Duplicate email (will skip)";
        } else {
          seenBatchEmails.add(lowerEmail);
        }
      }

      return {
        rowNumber: idx + 2,
        fullName,
        company,
        phone,
        email,
        source: source.slice(0, 80),
        status,
        notes,
        issue,
        isDuplicate,
      };
    });
  }, [activeSheet, mapping, defaultSource, defaultStatus, skipDuplicates, existingEmails]);

  const counts = useMemo(() => {
    const ready: PreviewLeadRow[] = [];
    let duplicates = 0;
    let invalid = 0;
    for (const r of previewRows) {
      if (r.isDuplicate) duplicates += 1;
      else if (r.issue) invalid += 1;
      else ready.push(r);
    }
    return { ready, duplicates, invalid, total: previewRows.length };
  }, [previewRows]);

  const handleSubmitImport = async () => {
    if (counts.ready.length === 0) {
      setParseError("No valid lead rows ready to import. Map the Name column or check highlighted issues.");
      return;
    }

    setImporting(true);
    setParseError("");

    const res = await adminActions.importCrmLeads({
      rows: counts.ready.map((r) => ({
        fullName: r.fullName,
        company: r.company,
        phone: r.phone,
        email: r.email,
        source: r.source,
        status: r.status,
        notes: r.notes,
      })),
      skipDuplicateEmails: skipDuplicates,
      assignedToUserId: assignToUserId || undefined,
      fileName: fileName || "Excel/CSV",
    });

    setImporting(false);
    if (!res.ok) {
      setParseError(res.error || "Failed to import CRM leads.");
      return;
    }

    const importedName = fileName || "spreadsheet";
    resetState();
    onImported({
      importedCount: res.importedCount ?? counts.ready.length,
      skippedCount: (res.skippedCount ?? 0) + counts.duplicates,
      fileName: importedName,
    });
  };

  return (
    <DetailDrawer
      open={open}
      onClose={handleClose}
      title="Import CRM Leads from Excel / CSV"
      subtitle="Bulk Lead Import"
    >
      <div className="space-y-4">
        {/* Step 1: Template Download & Dropzone */}
        <div className="adm-surface-muted flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
          <div className="flex items-center gap-2 text-xs">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span className="font-medium">
              Columns: Name, Company Name, Phone Number, Email, Source, Status, Notes
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleDownloadXlsxTemplate}
              className="adm-card inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>.XLSX Template</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCsvTemplate}
              className="adm-card inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold hover:border-[var(--eq-accent)]"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>.CSV Template</span>
            </button>
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void handleFile(dropped);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors",
            dragging
              ? "border-[var(--eq-accent)] bg-sky-500/10"
              : "adm-surface-muted border-[var(--eq-border)] hover:border-[var(--eq-accent)]"
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.ods"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
            }}
          />
          <Upload className="mb-2 h-6 w-6 text-[var(--eq-accent)]" aria-hidden="true" />
          <p className="text-xs font-semibold">
            {fileName
              ? `Loaded: ${fileName} (${activeSheet?.rows.length || 0} rows)`
              : "Click to choose or drag & drop an Excel (.xlsx / .xls) or CSV file"}
          </p>
          <p className="adm-text-subtle mt-1 text-[11px]">
            Supports up to 1,000 leads per import batch with auto-mapped headers.
          </p>
        </div>

        {parseError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Step 2: Sheet Selector + Column Mapping */}
        {activeSheet && (
          <>
            {activeSheet.rows.length > 1000 && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                This sheet has {activeSheet.rows.length} rows. The first 1,000 rows are queued for this batch.
              </div>
            )}

            <div className="grid gap-2.5 sm:grid-cols-3">
              {sheets.length > 1 && (
                <div>
                  <label className="adm-text-subtle mb-1 block text-[11px] font-semibold">
                    Worksheet Tab
                  </label>
                  <select
                    value={activeSheet.name}
                    onChange={(e) => handleSheetChange(e.target.value)}
                    className="adm-input h-9 w-full rounded-xl border px-2.5 text-xs"
                  >
                    {sheets.map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name} ({s.rows.length} rows)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="adm-text-subtle mb-1 block text-[11px] font-semibold">
                  Default Source (when blank)
                </label>
                <input
                  value={defaultSource}
                  onChange={(e) => setDefaultSource(e.target.value)}
                  maxLength={80}
                  placeholder="Excel / CSV Import"
                  className="adm-input h-9 w-full rounded-xl border px-2.5 text-xs"
                />
              </div>

              <div>
                <label className="adm-text-subtle mb-1 block text-[11px] font-semibold">
                  Default Status (when blank)
                </label>
                <select
                  value={defaultStatus}
                  onChange={(e) => setDefaultStatus(e.target.value as CrmStatus)}
                  className="adm-input h-9 w-full rounded-xl border px-2.5 text-xs"
                >
                  {CRM_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {assignableUsers && assignableUsers.length > 0 && (
                <div>
                  <label className="adm-text-subtle mb-1 block text-[11px] font-semibold">
                    Assign Batch To (Optional)
                  </label>
                  <select
                    value={assignToUserId}
                    onChange={(e) => setAssignToUserId(e.target.value)}
                    className="adm-input h-9 w-full rounded-xl border px-2.5 text-xs"
                  >
                    <option value="">Unassigned (Shared Pool)</option>
                    {assignableUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="adm-surface-muted space-y-2.5 rounded-xl border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold">Map Spreadsheet Columns</p>
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--eq-accent)]"
                  />
                  <span>Skip duplicate emails</span>
                </label>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {FIELD_DEFINITIONS.map((field) => (
                  <div key={field.key} className="flex items-center justify-between gap-2">
                    <label className="adm-text-subtle text-[11px] font-semibold">
                      {field.label}
                    </label>
                    <select
                      value={mapping[field.key]}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      className="adm-input h-8 w-44 rounded-lg border px-2 text-xs"
                    >
                      <option value="">— Ignore —</option>
                      {activeSheet.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Step 3: Live Validation Summary & Preview */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                {counts.ready.length} Ready
              </span>
              {counts.duplicates > 0 && (
                <span className="rounded-full border border-amber-500/30 bg-amber-500/12 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                  {counts.duplicates} Duplicate{counts.duplicates === 1 ? "" : "s"} Skipped
                </span>
              )}
              {counts.invalid > 0 && (
                <span className="rounded-full border border-rose-500/30 bg-rose-500/12 px-2.5 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                  {counts.invalid} Invalid Skipped
                </span>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-[var(--eq-border)]">
              <div className="max-h-56 overflow-auto">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead className="adm-surface-muted adm-text-subtle sticky top-0 border-b border-[var(--eq-border)] font-bold uppercase">
                    <tr>
                      <th className="px-2.5 py-2">Row</th>
                      <th className="px-2.5 py-2">Name</th>
                      <th className="px-2.5 py-2">Company</th>
                      <th className="px-2.5 py-2">Phone / Email</th>
                      <th className="px-2.5 py-2">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--eq-border)]">
                    {previewRows.slice(0, 50).map((row) => (
                      <tr key={row.rowNumber} className="hover:bg-slate-500/5">
                        <td className="font-mono-num adm-text-subtle px-2.5 py-1.5">
                          #{row.rowNumber}
                        </td>
                        <td className="px-2.5 py-1.5 font-semibold">
                          {row.fullName || <span className="adm-text-muted italic">—</span>}
                        </td>
                        <td className="px-2.5 py-1.5">{row.company || "—"}</td>
                        <td className="px-2.5 py-1.5">
                          <div className="truncate max-w-[170px]">{row.phone || "—"}</div>
                          <div className="adm-text-subtle truncate max-w-[170px]">{row.email || ""}</div>
                        </td>
                        <td className="px-2.5 py-1.5">
                          {!row.issue ? (
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              Ready ({row.status})
                            </span>
                          ) : row.isDuplicate ? (
                            <span className="font-semibold text-amber-600 dark:text-amber-400">
                              Duplicate
                            </span>
                          ) : (
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              {row.issue}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {previewRows.length > 50 && (
                <p className="adm-surface-muted adm-text-subtle border-t border-[var(--eq-border)] px-3 py-1.5 text-[11px]">
                  Showing first 50 of {previewRows.length} rows. All {counts.ready.length} ready rows will be imported.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleClose}
                disabled={importing}
                className="adm-surface-muted h-10 cursor-pointer rounded-xl border px-4 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing || counts.ready.length === 0}
                onClick={() => void handleSubmitImport()}
                className="adm-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-5 text-xs font-semibold disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {importing
                    ? `Importing ${counts.ready.length} leads...`
                    : `Import ${counts.ready.length} Lead${counts.ready.length === 1 ? "" : "s"}`}
                </span>
              </button>
            </div>
          </>
        )}
      </div>
    </DetailDrawer>
  );
}
