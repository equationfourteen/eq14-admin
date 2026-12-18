"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Cloud,
  Copy,
  Database,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { adminActions, getApiBaseUrl, useAdminState, usePermission } from "@/lib/adminStore";
import { formatShortDate } from "@/lib/utils";
import type { AdminSettings } from "@/types/admin";

const SECURITY_CONTROLS = [
  { name: "Content-Security-Policy (CSP)", status: "Configured in netlify.toml" },
  { name: "X-Frame-Options: DENY & frame-ancestors 'none'", status: "Active in netlify.toml" },
  { name: "Strict-Transport-Security (HSTS 1 yr)", status: "Active in netlify.toml" },
  { name: "Zod Strict Max-Length & https: URL Guard", status: "Active in validations.ts" },
  { name: "Invisible Bot Honeypot + Submit Cooldown", status: "Active across all 3 forms" },
];

export default function SecuritySettingsPage() {
  const state = useAdminState();
  const canWrite = usePermission("settings:write");
  const [formState, setFormState] = useState<AdminSettings>(state.settings);
  const [syncedSettings, setSyncedSettings] = useState<AdminSettings>(state.settings);
  const [savedMsg, setSavedMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [driveSubfolder, setDriveSubfolder] = useState("MEDIA");
  const driveUploadRef = useRef<HTMLInputElement>(null);
  const [driveState, setDriveState] = useState<{
    loading: boolean;
    spreadsheetId: string;
    connected: boolean;
    canUploadFiles: boolean;
    uploadMode: string;
    folderName: string;
    folderOwner: string;
    clientEmail: string;
    folderId: string;
    files: Array<{
      id: string;
      name: string;
      folderPath?: string;
      mimeType: string;
      size: number;
      modifiedTime: string;
      webViewLink: string;
      proxyUrl?: string;
    }>;
    notice: string;
  }>({
    loading: true,
    spreadsheetId: "",
    connected: false,
    canUploadFiles: false,
    uploadMode: "service-account",
    folderName: "",
    folderOwner: "",
    clientEmail: "",
    folderId: "",
    files: [],
    notice: "",
  });

  useEffect(() => {
    let active = true;
    adminActions.fetchDriveStorage().then((res) => {
      if (!active) return;
      setDriveState({
        loading: false,
        spreadsheetId: res.spreadsheetId || "",
        connected: Boolean(res.drive?.connected),
        canUploadFiles: Boolean(res.drive?.canUploadFiles),
        uploadMode: res.drive?.uploadMode || "service-account",
        folderName: res.drive?.folderName || "",
        folderOwner: res.drive?.folderOwner || "",
        clientEmail: res.drive?.clientEmail || "",
        folderId: res.drive?.folderId || "",
        files: res.drive?.files || [],
        notice: res.drive?.error || res.error || "",
      });
    });
    return () => {
      active = false;
    };
  }, []);

  if (state.settings !== syncedSettings) {
    setSyncedSettings(state.settings);
    setFormState(state.settings);
  }

  const refreshDrivePanel = async () => {
    setDriveState((prev) => ({ ...prev, loading: true, notice: "" }));
    const res = await adminActions.fetchDriveStorage();
    setDriveState({
      loading: false,
      spreadsheetId: res.spreadsheetId || "",
      connected: Boolean(res.drive?.connected),
      canUploadFiles: Boolean(res.drive?.canUploadFiles),
      uploadMode: res.drive?.uploadMode || "service-account",
      folderName: res.drive?.folderName || "",
      folderOwner: res.drive?.folderOwner || "",
      clientEmail: res.drive?.clientEmail || "",
      folderId: res.drive?.folderId || "",
      files: res.drive?.files || [],
      notice: res.drive?.error || res.error || "",
    });
  };

  const handleDriveFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setDriveState((prev) => ({ ...prev, notice: "Max upload size is 15 MB." }));
      e.target.value = "";
      return;
    }
    setDriveState((prev) => ({ ...prev, loading: true, notice: `Uploading ${file.name} to Google Drive...` }));
    const dataBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Failed reading file"));
      reader.readAsDataURL(file);
    });
    e.target.value = "";
    const res = await adminActions.uploadFileToDrive({
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      subfolder: driveSubfolder,
      dataBase64,
    });
    if (!res.ok) {
      setDriveState((prev) => ({
        ...prev,
        loading: false,
        notice: res.error || "Google Drive upload failed.",
      }));
      return;
    }
    await refreshDrivePanel();
    setDriveState((prev) => ({
      ...prev,
      notice: `Uploaded "${file.name}" into Drive/${driveSubfolder} successfully.`,
    }));
  };

  const handleDeleteDriveFile = async (fileId: string, name: string) => {
    setDriveState((prev) => ({ ...prev, loading: true, notice: "" }));
    const res = await adminActions.deleteDriveFile(fileId);
    if (!res.ok) {
      setDriveState((prev) => ({
        ...prev,
        loading: false,
        notice: res.error || `Failed deleting ${name}.`,
      }));
      return;
    }
    await refreshDrivePanel();
    setDriveState((prev) => ({ ...prev, notice: `Removed "${name}" from Google Drive.` }));
  };

  const handleDriveBackup = async () => {
    setDriveState((prev) => ({ ...prev, loading: true, notice: "" }));
    const res = await adminActions.backupDatabaseToDrive();
    if (!res.ok) {
      setDriveState((prev) => ({
        ...prev,
        loading: false,
        notice: res.error || "Failed to export backup.",
      }));
      return;
    }
    if (res.mode === "download" && res.snapshot) {
      const blob = new Blob([JSON.stringify(res.snapshot, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = res.fileName || "eq14-sheets-backup.json";
      link.click();
      URL.revokeObjectURL(url);
      setDriveState((prev) => ({
        ...prev,
        loading: false,
        notice: res.quotaWarning
          ? `Downloaded "${res.fileName}" locally. Note for Drive uploads: ${res.quotaWarning}`
          : `Downloaded "${res.fileName}".`,
      }));
      return;
    }
    await refreshDrivePanel();
    setDriveState((prev) => ({
      ...prev,
      notice: `Uploaded backup snapshot cleanly to Google Drive.`,
    }));
  };

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg("");
    setSavedMsg("");

    const endpoint = formState.webhookEndpoint.trim();
    if (endpoint && !endpoint.startsWith("/")) {
      try {
        const parsed = new URL(endpoint);
        if (parsed.protocol !== "https:") {
          setErrorMsg("Webhook endpoint must use https:// or a relative / path.");
          return;
        }
      } catch {
        setErrorMsg("Please enter a valid webhook URL.");
        return;
      }
    }

    adminActions.updateSettings({
      ...formState,
      webhookEndpoint: endpoint,
      contactEmail: formState.contactEmail.trim(),
    });
    setSavedMsg("Settings saved to Google Sheets.");
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "eq14-admin-backup.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Security Posture Summary */}
      <section className="adm-card rounded-2xl border p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold">
              Frontend Security &amp; Anti-Spam Posture
            </h2>
            <p className="adm-text-subtle text-xs">
              Controls active across the static public frontend in frontend/
            </p>
          </div>
        </div>

        <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {SECURITY_CONTROLS.map((ctrl) => (
            <li
              key={ctrl.name}
              className="adm-surface-muted flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs"
            >
              <span className="font-semibold">{ctrl.name}</span>
              <span className="shrink-0 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                {ctrl.status}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Portal Configuration Form */}
      <form
        onSubmit={handleSave}
        className="adm-card space-y-4 rounded-2xl border p-5 sm:p-6"
      >
        <h2 className="text-base font-bold">
          Inquiry Desk &amp; Security Controls
        </h2>

        {canWrite ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-email" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Primary Inquiry Desk Email
                </label>
                <input
                  id="set-email"
                  type="email"
                  value={formState.contactEmail}
                  onChange={(e) => setFormState({ ...formState, contactEmail: e.target.value })}
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="set-rate" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Submit Cooldown (Seconds)
                </label>
                <input
                  id="set-rate"
                  type="number"
                  min={3}
                  max={120}
                  value={formState.rateLimitSeconds}
                  onChange={(e) =>
                    setFormState({ ...formState, rateLimitSeconds: Number(e.target.value) || 10 })
                  }
                  className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="set-webhook" className="adm-text-subtle block text-xs font-semibold uppercase">
                Proxy / Function Webhook URL (HTTPS Only)
              </label>
              <input
                id="set-webhook"
                type="url"
                value={formState.webhookEndpoint}
                onChange={(e) => setFormState({ ...formState, webhookEndpoint: e.target.value })}
                placeholder="https://api.equation14.com/hooks/inquiries"
                className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-sm">
              <input
                type="checkbox"
                checked={formState.enableHoneypot}
                onChange={(e) => setFormState({ ...formState, enableHoneypot: e.target.checked })}
                className="h-4 w-4 rounded"
              />
              <span>Enforce invisible honeypot bot filter across inquiry forms</span>
            </label>

            <div className="adm-surface-muted space-y-3 rounded-xl border p-4">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={formState.maintenanceBanner}
                  onChange={(e) =>
                    setFormState({ ...formState, maintenanceBanner: e.target.checked })
                  }
                  className="h-4 w-4 rounded"
                />
                <span>Show live announcement / maintenance banner on public frontend</span>
              </label>
              <input
                type="text"
                value={formState.maintenanceMessage}
                onChange={(e) =>
                  setFormState({ ...formState, maintenanceMessage: e.target.value })
                }
                placeholder="Announcement message shown across the top of eq14 frontend..."
                className="adm-card h-10 w-full rounded-lg border px-3 text-sm"
              />
            </div>

            {errorMsg && (
              <p role="alert" className="text-xs font-semibold text-rose-600">
                {errorMsg}
              </p>
            )}
            {savedMsg && (
              <p role="status" className="text-xs font-semibold text-emerald-700">
                {savedMsg}
              </p>
            )}
          </>
        ) : (
          <p className="adm-surface-muted adm-text-subtle rounded-xl border p-4 text-center text-xs">
            Read-only access — ask a Super Admin for manage permission.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--eq-border)] pt-4">
          {canWrite && (
            <button
              type="submit"
              className="adm-btn-primary inline-flex h-10 cursor-pointer items-center justify-center rounded-xl px-5 text-xs font-semibold"
            >
              Save Configuration
            </button>
          )}

          <button
            type="button"
            onClick={handleExportBackup}
            className="adm-surface-muted adm-accent-border inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export JSON Backup</span>
          </button>
        </div>
      </form>

      {/* Audit Log */}
      <section className="adm-card rounded-2xl border p-5 sm:p-6">
        <h2 className="text-base font-bold">Operator Audit Log</h2>
        {state.auditLog.length === 0 ? (
          <p className="adm-surface-muted adm-text-subtle mt-4 rounded-xl border border-dashed px-4 py-8 text-center text-xs">
            No operator actions recorded in Google Sheets yet.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[var(--eq-border)]">
            {state.auditLog.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <span className="font-mono-num adm-text-subtle mr-2 font-bold">
                    {entry.id}
                  </span>
                  <span className="font-semibold">{entry.action}</span>
                  <span className="adm-text-subtle"> · {entry.target}</span>
                </div>
                <span className="adm-text-subtle text-[11px]">
                  {entry.actor} · {formatShortDate(entry.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Google Sheets Database & Google Drive Storage */}
      <section className="adm-card space-y-4 rounded-2xl border p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="adm-accent-soft inline-flex h-10 w-10 items-center justify-center rounded-xl">
              <Cloud className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold">Google Sheets Database &amp; Drive Storage</h2>
              <p className="adm-text-subtle text-xs">
                Primary data runs on Google Sheets; Drive stores backups &amp; shared files.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {driveState.spreadsheetId && (
              <a
                href={`https://docs.google.com/spreadsheets/d/${driveState.spreadsheetId}/edit`}
                target="_blank"
                rel="noreferrer"
                className="adm-surface-muted inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold hover:border-[var(--eq-accent)]"
              >
                <Database className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                <span>Open Google Sheet</span>
                <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={() => void refreshDrivePanel()}
              disabled={driveState.loading}
              className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${driveState.loading ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            {canWrite && (
              <button
                type="button"
                onClick={() => void handleDriveBackup()}
                disabled={driveState.loading}
                className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5 text-[var(--eq-gold)]" aria-hidden="true" />
                <span>Backup Snapshot</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-4">
          <div className="adm-surface-muted rounded-xl border p-3">
            <p className="adm-text-subtle text-[10.5px] font-bold uppercase">Service Account</p>
            <p className="mt-1 truncate font-mono text-[11px] font-semibold">
              {driveState.clientEmail || "Loading..."}
            </p>
          </div>
          <div className="adm-surface-muted rounded-xl border p-3">
            <p className="adm-text-subtle text-[10.5px] font-bold uppercase">Drive Folder</p>
            <p className="mt-1 truncate font-mono text-[11px] font-semibold">
              {driveState.folderName ? `${driveState.folderName} (${driveState.folderOwner || "shared"})` : driveState.folderId || "—"}
            </p>
          </div>
          <div className="adm-surface-muted rounded-xl border p-3">
            <p className="adm-text-subtle text-[10.5px] font-bold uppercase">Upload Engine</p>
            <p className="mt-1 truncate text-[11px] font-semibold">
              {driveState.uploadMode === "apps-script"
                ? "Apps Script Bridge (Active)"
                : driveState.uploadMode === "oauth-user"
                  ? "OAuth2 Owner Quota (Active)"
                  : "Service Account (Read/List)"}
            </p>
          </div>
          <div className="adm-surface-muted rounded-xl border p-3">
            <p className="adm-text-subtle text-[10.5px] font-bold uppercase">Drive Files</p>
            <p className="mt-1 text-[11px] font-semibold">
              {driveState.connected ? "Connected" : "Checking"} · {driveState.files.length} files
            </p>
          </div>
        </div>

        {/* Upload Bar + Bridge Hint */}
        <div className="adm-surface-muted flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
          {canWrite && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Drive upload subfolder"
                value={driveSubfolder}
                onChange={(e) => setDriveSubfolder(e.target.value)}
                className="adm-card h-9 rounded-lg border px-2.5 text-xs font-semibold"
              >
                <option value="MEDIA">Folder: MEDIA</option>
                <option value="OG_IMAGES">Folder: OG_IMAGES</option>
                <option value="DOCUMENTS">Folder: DOCUMENTS</option>
                <option value="RESUMES">Folder: RESUMES</option>
              </select>
              <input
                ref={driveUploadRef}
                type="file"
                accept="image/*,.pdf,.json,.txt,.csv"
                onChange={(e) => void handleDriveFileUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={driveState.loading}
                onClick={() => driveUploadRef.current?.click()}
                className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
              >
                <Upload className="h-3.5 w-3.5 text-[var(--eq-gold)]" aria-hidden="true" />
                <span>Upload to Google Drive</span>
              </button>
            </div>
          )}
          {driveState.uploadMode === "service-account" && !driveState.canUploadFiles && (
            <p className="adm-text-muted text-[11px]">
              Deploy <code className="font-mono">backend/scripts/google_drive_bridge.gs</code> on{" "}
              <code className="font-mono">script.google.com</code> &amp; set{" "}
              <code className="font-mono">GOOGLE_DRIVE_APPS_SCRIPT_URL</code> in <code className="font-mono">backend/.env</code> for 15GB owner Drive uploads.
            </p>
          )}
        </div>

        {driveState.notice && (
          <p className="adm-surface-muted rounded-xl border px-3.5 py-2.5 text-xs font-medium">
            {driveState.notice}
          </p>
        )}

        {driveState.files.length > 0 && (
          <div className="divide-y divide-[var(--eq-border)] rounded-xl border border-[var(--eq-border)]">
            {driveState.files.map((file) => {
              const fullProxyUrl = file.proxyUrl ? `${getApiBaseUrl()}${file.proxyUrl}` : "";
              return (
                <div key={file.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-semibold">{file.name}</p>
                      {file.folderPath && (
                        <span className="adm-surface-muted rounded border px-1.5 py-0.5 font-mono text-[10px]">
                          {file.folderPath}
                        </span>
                      )}
                    </div>
                    <p className="adm-text-subtle truncate font-mono text-[10.5px]">
                      {file.mimeType} · {file.size ? `${Math.round(file.size / 1024)} KB` : "File"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {fullProxyUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(fullProxyUrl);
                          setDriveState((prev) => ({
                            ...prev,
                            notice: `Copied proxy URL: ${fullProxyUrl}`,
                          }));
                        }}
                        className="adm-surface-muted inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold"
                      >
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Proxy URL</span>
                      </button>
                    )}
                    {file.webViewLink && (
                      <a
                        href={file.webViewLink}
                        target="_blank"
                        rel="noreferrer"
                        className="adm-surface-muted inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold"
                      >
                        <span>Open</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                    {canWrite && (
                      <button
                        type="button"
                        aria-label={`Delete ${file.name}`}
                        onClick={() => void handleDeleteDriveFile(file.id, file.name)}
                        className="adm-surface-muted inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border text-rose-600 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
