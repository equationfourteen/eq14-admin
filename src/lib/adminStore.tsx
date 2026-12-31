"use client";

import { useSyncExternalStore } from "react";
import {
  DEFAULT_SEO_CONFIG,
  DEFAULT_SEO_INSIGHTS,
  DEFAULT_SETTINGS,
  DEFAULT_SITE_CONTENT,
} from "@/lib/defaults";
import type {
  AdminSettings,
  AdminUserRecord,
  AiDraftContactInput,
  AuditEntry,
  CrmLeadRecord,
  CrmStatus,
  DailyActivityPoint,
  DocsItem,
  EmailAttachmentInput,
  EmailConfig,
  EmailQueueItem,
  EmailQueueStats,
  EmailTemplateRecord,
  EventInquiryRecord,
  EventStatus,
  FacultyStatus,
  GeneralInquiryRecord,
  GeneralInquiryStatus,
  ImapInboxMessage,
  InquiryStatus,
  MarketTrendSuggestion,
  PermissionKey,
  ResourcePersonRecord,
  RoleName,
  SeoConfig,
  SeoEndpointVerification,
  SeoInsightsSummary,
  SiteContent,
  TrainingInquiryRecord,
  VisitorSessionRecord,
} from "@/types/admin";
import { userHasPermission } from "@/lib/permissions";

const AUTH_TOKEN_KEY = "eq14_admin_jwt_v1";

const PRODUCTION_API_URL = "https://eq14-backend.onrender.com";

export function getApiBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  if (
    typeof window !== "undefined" &&
    !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)
  ) {
    return PRODUCTION_API_URL;
  }
  return "http://localhost:4000";
}

export function resolveMediaUrl(url: string): string {
  const value = String(url || "").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value) || value.startsWith("data:")) return value;
  if (value.startsWith("/api/")) return `${getApiBaseUrl()}${value}`;
  return value;
}

function getPublicSiteBaseUrl(): string {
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

/** Resolves public-site assets (/images/..., /logo.webp) against the frontend origin. */
export function resolveSiteMediaUrl(url: string): string {
  const value = String(url || "").trim();
  if (!value) return "";
  if (value.startsWith("/") && !value.startsWith("/api/")) {
    return `${getPublicSiteBaseUrl()}${value}`;
  }
  return resolveMediaUrl(value);
}

export type DbStatus = "idle" | "connecting" | "connected" | "error";

export interface AdminState {
  trainingInquiries: TrainingInquiryRecord[];
  generalInquiries: GeneralInquiryRecord[];
  eventInquiries: EventInquiryRecord[];
  resourceApplications: ResourcePersonRecord[];
  crmLeads: CrmLeadRecord[];
  docs: DocsItem[];
  siteContent: SiteContent;
  siteBuilder: Record<string, unknown>;
  seoConfig: SeoConfig;
  seoInsights: SeoInsightsSummary | null;
  settings: AdminSettings;
  auditLog: AuditEntry[];
  visitorLogs: VisitorSessionRecord[];
  adminUsers: AdminUserRecord[];
  currentUser: AdminUserRecord | null;
  weeklyVelocity: DailyActivityPoint[];
  dbStatus: DbStatus;
  dbError: string;
  lastSyncedAt: string;
}

const EMPTY_STATE: AdminState = {
  trainingInquiries: [],
  generalInquiries: [],
  eventInquiries: [],
  resourceApplications: [],
  crmLeads: [],
  docs: [],
  siteContent: DEFAULT_SITE_CONTENT,
  siteBuilder: {},
  seoConfig: DEFAULT_SEO_CONFIG,
  seoInsights: DEFAULT_SEO_INSIGHTS,
  settings: DEFAULT_SETTINGS,
  auditLog: [],
  visitorLogs: [],
  adminUsers: [],
  currentUser: null,
  weeklyVelocity: [],
  dbStatus: "idle",
  dbError: "",
  lastSyncedAt: "",
};

let memoryState: AdminState = EMPTY_STATE;
const listeners = new Set<() => void>();

let memoryToken: string | null = null;
const authListeners = new Set<() => void>();

function readState(): AdminState {
  return memoryState;
}

function writeState(next: AdminState) {
  memoryState = next;
  listeners.forEach((cb) => {
    cb();
  });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getServerSnapshot(): AdminState {
  return EMPTY_STATE;
}

export function useAdminState(): AdminState {
  return useSyncExternalStore(subscribe, readState, getServerSnapshot);
}

export function usePermission(permission: PermissionKey): boolean {
  const { currentUser } = useAdminState();
  return userHasPermission(currentUser, permission);
}

function readToken(): string {
  if (typeof window === "undefined") return "";
  if (memoryToken !== null) return memoryToken;
  try {
    memoryToken = window.sessionStorage.getItem(AUTH_TOKEN_KEY) || "";
  } catch {
    memoryToken = "";
  }
  return memoryToken;
}

function clearSession() {
  memoryToken = "";
  memoryState = EMPTY_STATE;
  try {
    window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Ignore storage error
  }
  authListeners.forEach((cb) => {
    cb();
  });
  listeners.forEach((cb) => {
    cb();
  });
}

function subscribeAuth(cb: () => void) {
  authListeners.add(cb);
  return () => authListeners.delete(cb);
}

export function useAdminAuth() {
  const token = useSyncExternalStore(subscribeAuth, readToken, () => "");
  return {
    isSignedIn: Boolean(token),
    signIn: (jwtToken: string) => {
      memoryToken = jwtToken;
      try {
        window.sessionStorage.setItem(AUTH_TOKEN_KEY, jwtToken);
      } catch {
        // Ignore storage error
      }
      authListeners.forEach((cb) => {
        cb();
      });
    },
    signOut: () => {
      const activeToken = readToken();
      if (activeToken) {
        void fetch(`${getApiBaseUrl()}/api/v1/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${activeToken}` },
          keepalive: true,
        }).catch(() => {});
      }
      clearSession();
    },
  };
}

function authHeaders(extra?: HeadersInit): HeadersInit {
  const token = readToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

async function syncMutation(path: string, init: RequestInit) {
  const baseUrl = getApiBaseUrl();
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: authHeaders(init.headers),
    });

    if (res.status === 401) {
      clearSession();
      return;
    }

    const json = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !json.ok) {
      writeState({
        ...readState(),
        dbStatus: "error",
        dbError: json.error || `Backend API error (HTTP ${res.status})`,
      });
      return;
    }
    await adminActions.refresh();
  } catch (error) {
    writeState({
      ...readState(),
      dbStatus: "error",
      dbError: error instanceof Error ? error.message : "Failed to reach Backend API",
    });
  }
}

export const adminActions = {
  async refresh(fresh = false) {
    const token = readToken();
    if (!token) return;

    const curr = readState();
    writeState({ ...curr, dbStatus: "connecting" });

    try {
      const qs = fresh ? "?fresh=1" : "";
      const res = await fetch(`${getApiBaseUrl()}/api/admin/bootstrap${qs}`, {
        cache: "no-store",
        headers: authHeaders(),
      });

      if (res.status === 401) {
        clearSession();
        return;
      }
      if (res.status === 403) {
        writeState({
          ...readState(),
          dbStatus: "error",
          dbError: "Account suspended or forbidden by IAM policy.",
        });
        return;
      }

      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        state?: Omit<AdminState, "dbStatus" | "dbError" | "lastSyncedAt">;
      };

      if (!res.ok || !json.ok || !json.state) {
        writeState({
          ...readState(),
          dbStatus: "error",
          dbError: json.error || `Backend API unavailable (HTTP ${res.status})`,
        });
        return;
      }

      writeState({
        ...EMPTY_STATE,
        ...json.state,
        siteBuilder: json.state.siteBuilder ?? {},
        seoConfig: json.state.seoConfig ?? DEFAULT_SEO_CONFIG,
        seoInsights: json.state.seoInsights ?? DEFAULT_SEO_INSIGHTS,
        dbStatus: "connected",
        dbError: "",
        lastSyncedAt: new Date().toISOString(),
      });
    } catch (error) {
      writeState({
        ...readState(),
        dbStatus: "error",
        dbError: error instanceof Error ? error.message : "Unable to reach Backend API",
      });
    }
  },

  updateTrainingInquiry(id: string, patch: { status?: InquiryStatus; notes?: string }) {
    const state = readState();
    writeState({
      ...state,
      trainingInquiries: state.trainingInquiries.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
    void syncMutation(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },

  deleteTrainingInquiry(id: string) {
    const state = readState();
    const idx = state.trainingInquiries.findIndex((i) => i.id === id);
    const nextList =
      idx >= 0
        ? state.trainingInquiries.filter((_, itemIdx) => itemIdx !== idx)
        : state.trainingInquiries;
    writeState({
      ...state,
      trainingInquiries: nextList,
    });
    void syncMutation(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  updateGeneralInquiry(id: string, patch: { status?: GeneralInquiryStatus; notes?: string }) {
    const state = readState();
    writeState({
      ...state,
      generalInquiries: state.generalInquiries.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
    void syncMutation(`/api/admin/messages/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },

  deleteGeneralInquiry(id: string) {
    const state = readState();
    const idx = state.generalInquiries.findIndex((i) => i.id === id);
    const nextList =
      idx >= 0
        ? state.generalInquiries.filter((_, itemIdx) => itemIdx !== idx)
        : state.generalInquiries;
    writeState({
      ...state,
      generalInquiries: nextList,
    });
    void syncMutation(`/api/admin/messages/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  updateEventInquiry(id: string, patch: { status?: EventStatus; notes?: string }) {
    const state = readState();
    writeState({
      ...state,
      eventInquiries: state.eventInquiries.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
    void syncMutation(`/api/admin/events/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },

  deleteEventInquiry(id: string) {
    const state = readState();
    const idx = state.eventInquiries.findIndex((i) => i.id === id);
    const nextList =
      idx >= 0
        ? state.eventInquiries.filter((_, itemIdx) => itemIdx !== idx)
        : state.eventInquiries;
    writeState({
      ...state,
      eventInquiries: nextList,
    });
    void syncMutation(`/api/admin/events/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  updateFacultyApplication(id: string, patch: { status?: FacultyStatus; notes?: string }) {
    const state = readState();
    writeState({
      ...state,
      resourceApplications: state.resourceApplications.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
    void syncMutation(`/api/admin/faculty/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },

  deleteFacultyApplication(id: string) {
    const state = readState();
    const idx = state.resourceApplications.findIndex((i) => i.id === id);
    const nextList =
      idx >= 0
        ? state.resourceApplications.filter((_, itemIdx) => itemIdx !== idx)
        : state.resourceApplications;
    writeState({
      ...state,
      resourceApplications: nextList,
    });
    void syncMutation(`/api/admin/faculty/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  async createCrmLead(payload: {
    fullName: string;
    company?: string;
    phone?: string;
    email?: string;
    source?: string;
    status?: CrmStatus;
    callStatus?: import("@/types/admin").CrmCallStatus;
    assignedToUserId?: string;
    notes?: string;
  }): Promise<{ ok: boolean; lead?: CrmLeadRecord; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/crm`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        lead?: CrmLeadRecord;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.lead) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      await adminActions.refresh();
      return { ok: true, lead: json.lead };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async importCrmLeads(payload: {
    rows: Array<{
      fullName: string;
      company?: string;
      phone?: string;
      email?: string;
      source?: string;
      status?: CrmStatus;
      notes?: string;
    }>;
    skipDuplicateEmails?: boolean;
    assignedToUserId?: string;
    fileName?: string;
  }): Promise<{
    ok: boolean;
    importedCount?: number;
    skippedCount?: number;
    skipped?: Array<{ rowNumber: number; fullName: string; email: string; reason: string }>;
    leads?: CrmLeadRecord[];
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/crm/import`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        importedCount?: number;
        skippedCount?: number;
        skipped?: Array<{ rowNumber: number; fullName: string; email: string; reason: string }>;
        leads?: CrmLeadRecord[];
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Import failed (HTTP ${res.status})` };
      }
      await adminActions.refresh();
      return {
        ok: true,
        importedCount: json.importedCount ?? 0,
        skippedCount: json.skippedCount ?? 0,
        skipped: json.skipped ?? [],
        leads: json.leads ?? [],
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async updateCrmLead(
    id: string,
    patch: {
      fullName?: string;
      company?: string;
      phone?: string;
      email?: string;
      source?: string;
      status?: CrmStatus;
      callStatus?: import("@/types/admin").CrmCallStatus;
      assignedToUserId?: string;
      notes?: string;
      appendNote?: string;
    }
  ): Promise<{ ok: boolean; lead?: CrmLeadRecord; error?: string }> {
    const prevState = readState();
    if (patch.callStatus !== undefined || patch.status !== undefined) {
      writeState({
        ...prevState,
        crmLeads: prevState.crmLeads.map((l) =>
          l.id === id
            ? {
                ...l,
                ...(patch.callStatus !== undefined ? { callStatus: patch.callStatus } : {}),
                ...(patch.status !== undefined ? { status: patch.status } : {}),
              }
            : l
        ),
      });
    }
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/crm/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        lead?: CrmLeadRecord;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        writeState(prevState);
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      if (json.lead) {
        const currState = readState();
        writeState({
          ...currState,
          crmLeads: currState.crmLeads.map((l) => (l.id === id ? json.lead! : l)),
        });
      }
      await adminActions.refresh(true);
      return { ok: true, lead: json.lead };
    } catch (error) {
      writeState(prevState);
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async updateCrmCallStatus(
    id: string,
    payload: {
      callStatus: import("@/types/admin").CrmCallStatus;
      status?: CrmStatus;
      appendNote?: string;
    }
  ): Promise<{ ok: boolean; lead?: CrmLeadRecord; error?: string }> {
    const prevState = readState();
    writeState({
      ...prevState,
      crmLeads: prevState.crmLeads.map((l) =>
        l.id === id
          ? {
              ...l,
              callStatus: payload.callStatus,
              ...(payload.status !== undefined ? { status: payload.status } : {}),
            }
          : l
      ),
    });
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/crm/${encodeURIComponent(id)}/call`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        lead?: CrmLeadRecord;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        writeState(prevState);
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      if (json.lead) {
        const currState = readState();
        writeState({
          ...currState,
          crmLeads: currState.crmLeads.map((l) => (l.id === id ? json.lead! : l)),
        });
      }
      await adminActions.refresh(true);
      return { ok: true, lead: json.lead };
    } catch (error) {
      writeState(prevState);
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async assignCrmLeads(
    leadIds: string[],
    assignedToUserId: string
  ): Promise<{ ok: boolean; updatedCount?: number; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/crm/assign`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ leadIds, assignedToUserId }),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        updatedCount?: number;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      await adminActions.refresh();
      return { ok: true, updatedCount: json.updatedCount ?? leadIds.length };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async deleteCrmLead(id: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/crm/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      await adminActions.refresh();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async addDocsItem(
    item: Omit<DocsItem, "id" | "createdAt" | "updatedAt">
  ): Promise<{ ok: boolean; doc?: DocsItem; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/docs`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(item),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        id?: string;
        slug?: string;
        doc?: DocsItem;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Publish failed (HTTP ${res.status})` };
      }
      const createdDoc: DocsItem = json.doc ?? {
        ...item,
        id: json.id || `doc-${Date.now().toString().slice(-5)}`,
        slug: json.slug || item.slug,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const state = readState();
      writeState({
        ...state,
        docs: [createdDoc, ...state.docs],
        lastSyncedAt: new Date().toISOString(),
      });
      return { ok: true, doc: createdDoc };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async updateDocsItem(
    id: string,
    patch: Partial<Omit<DocsItem, "id" | "createdAt" | "updatedAt">>
  ): Promise<{ ok: boolean; doc?: DocsItem; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/docs/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        doc?: DocsItem;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Update failed (HTTP ${res.status})` };
      }
      const state = readState();
      writeState({
        ...state,
        docs: state.docs.map((item) =>
          item.id === id ? (json.doc ?? { ...item, ...patch, updatedAt: new Date().toISOString() }) : item
        ),
        lastSyncedAt: new Date().toISOString(),
      });
      return { ok: true, doc: json.doc };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async deleteDocsItem(id: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/docs/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Delete failed (HTTP ${res.status})` };
      }
      const state = readState();
      writeState({
        ...state,
        docs: state.docs.filter((item) => item.id !== id),
        lastSyncedAt: new Date().toISOString(),
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async uploadDocsMedia(payload: {
    fileName: string;
    mimeType: string;
    dataBase64: string;
  }): Promise<{ ok: boolean; mediaUrl?: string; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/docs/media`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as { ok?: boolean; mediaUrl?: string; error?: string };
      if (!res.ok || !json.ok || !json.mediaUrl) {
        return { ok: false, error: json.error || `Upload failed (HTTP ${res.status})` };
      }
      return { ok: true, mediaUrl: json.mediaUrl };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  updateSiteContent(nextContent: SiteContent) {
    const state = readState();
    writeState({
      ...state,
      siteContent: nextContent,
    });
    void syncMutation("/api/admin/content", {
      method: "PUT",
      body: JSON.stringify(nextContent),
    });
  },

  async saveSiteBuilder(
    config: Record<string, unknown>
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/site-builder`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({ config }),
        signal: AbortSignal.timeout(120_000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        config?: Record<string, unknown>;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Save failed (HTTP ${res.status})` };
      }
      if (json.config) {
        writeState({ ...readState(), siteBuilder: json.config });
      }
      return { ok: true };
    } catch (error) {
      const timedOut =
        error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      return {
        ok: false,
        error: timedOut
          ? "Backend took too long to respond (it may be waking up). Your edits are still in the editor - try Save again."
          : error instanceof Error
            ? error.message
            : "Unable to reach Backend API",
      };
    }
  },

  async uploadSiteBuilderMedia(
    file: File
  ): Promise<{ ok: boolean; mediaUrl?: string; error?: string }> {
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Unable to read image"));
        reader.readAsDataURL(file);
      });
      const res = await fetch(`${getApiBaseUrl()}/api/admin/site-builder/media`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          fileName: file.name || "site-image.jpg",
          mimeType: file.type,
          dataBase64,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        mediaUrl?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.mediaUrl) {
        return { ok: false, error: json.error || `Upload failed (HTTP ${res.status})` };
      }
      return { ok: true, mediaUrl: json.mediaUrl };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Unable to read image",
      };
    }
  },

  async triggerSiteBuilderRebuild(): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/site-builder/rebuild`, {
        method: "POST",
        headers: authHeaders(),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Rebuild failed (HTTP ${res.status})` };
      }
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Unable to reach Backend API",
      };
    }
  },

  async saveSeoConfig(nextSeoConfig: SeoConfig): Promise<{ ok: boolean; error?: string; seoConfig?: SeoConfig }> {
    const apiBase = getApiBaseUrl();
    const payload = JSON.stringify(nextSeoConfig);
    const retryDelays = [1200, 2800];
    let lastErr = "Network error.";

    for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
      try {
        const res = await fetch(`${apiBase}/api/admin/seo`, {
          method: "PUT",
          headers: authHeaders(),
          body: payload,
        });
        if (res.status === 401) {
          clearSession();
          return { ok: false, error: "Session expired." };
        }
        if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < retryDelays.length) {
          lastErr = `Backend temporarily unavailable (HTTP ${res.status}).`;
          await new Promise((r) => setTimeout(r, retryDelays.at(attempt) ?? 1500));
          continue;
        }
        const json = (await res.json()) as { ok?: boolean; error?: string; seoConfig?: SeoConfig };
        if (!res.ok || !json.ok) {
          return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
        }
        if (json.seoConfig) {
          writeState({
            ...readState(),
            seoConfig: json.seoConfig,
            lastSyncedAt: new Date().toISOString(),
          });
        }
        return { ok: true, seoConfig: json.seoConfig };
      } catch (error) {
        lastErr = error instanceof Error ? error.message : "Network error.";
        if (attempt < retryDelays.length) {
          // Ping backend health to wake sleeping instances / bridge brief restarts before retrying PUT
          void fetch(`${apiBase}/api/ping`, { cache: "no-store" }).catch(() => {});
          await new Promise((r) => setTimeout(r, retryDelays.at(attempt) ?? 1500));
          continue;
        }
      }
    }

    return {
      ok: false,
      error: `${lastErr} (Backend unreachable at ${apiBase} — kept safely in draft)`,
    };
  },

  async fetchSeoInsights(): Promise<{ ok: boolean; insights?: SeoInsightsSummary; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/seo/insights`, {
        cache: "no-store",
        headers: authHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as { ok?: boolean; error?: string; insights?: SeoInsightsSummary };
      if (!res.ok || !json.ok || !json.insights) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      writeState({ ...readState(), seoInsights: json.insights });
      return { ok: true, insights: json.insights };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async importGscRows(
    rows: Array<{
      keyword: string;
      pagePath?: string;
      impressions: number;
      clicks: number;
      ctr?: number;
      position?: number | null;
    }>,
    replaceExisting = false
  ): Promise<{ ok: boolean; importedCount?: number; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/seo/import-gsc`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ rows, replaceExisting }),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        importedCount?: number;
        seoConfig?: SeoConfig;
        insights?: SeoInsightsSummary;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      writeState({
        ...readState(),
        seoConfig: json.seoConfig ?? readState().seoConfig,
        seoInsights: json.insights ?? readState().seoInsights,
        lastSyncedAt: new Date().toISOString(),
      });
      return { ok: true, importedCount: json.importedCount ?? 0 };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async syncGscApi(
    siteUrl: string,
    accessToken?: string,
    days = 28
  ): Promise<{ ok: boolean; importedCount?: number; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/seo/gsc-sync`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ siteUrl, accessToken: accessToken || undefined, days }),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        importedCount?: number;
        seoConfig?: SeoConfig;
        insights?: SeoInsightsSummary;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      writeState({
        ...readState(),
        seoConfig: json.seoConfig ?? readState().seoConfig,
        seoInsights: json.insights ?? readState().seoInsights,
        lastSyncedAt: new Date().toISOString(),
      });
      return { ok: true, importedCount: json.importedCount ?? 0 };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async syncGa4Api(
    propertyId: string,
    measurementId?: string,
    accessToken?: string,
    days = 28
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/seo/ga4-sync`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          propertyId,
          measurementId: measurementId || undefined,
          accessToken: accessToken || undefined,
          days,
        }),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        seoConfig?: SeoConfig;
        insights?: SeoInsightsSummary;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      writeState({
        ...readState(),
        seoConfig: json.seoConfig ?? readState().seoConfig,
        seoInsights: json.insights ?? readState().seoInsights,
        lastSyncedAt: new Date().toISOString(),
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async resubmitGscSitemap(
    siteUrl?: string,
    sitemapUrl?: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/seo/gsc-resubmit-sitemap`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          siteUrl: siteUrl || undefined,
          sitemapUrl: sitemapUrl || undefined,
        }),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        insights?: SeoInsightsSummary;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      writeState({
        ...readState(),
        seoInsights: json.insights ?? readState().seoInsights,
        lastSyncedAt: new Date().toISOString(),
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async verifySeoEndpoints(): Promise<{ ok: boolean; data?: SeoEndpointVerification; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/seo/verify-endpoints`, {
        cache: "no-store",
        headers: authHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        checkedAt?: string;
        siteOrigin?: string;
        checks?: SeoEndpointVerification["checks"];
      };
      if (!res.ok || !json.ok || !json.checks) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        data: {
          checkedAt: json.checkedAt || new Date().toISOString(),
          siteOrigin: json.siteOrigin || "https://www.equation14.com",
          checks: json.checks,
        },
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async fetchMarketTrends(
    seeds: string[],
    country: "in" | "us" | "gb" | "ae" | "sg" = "in"
  ): Promise<{ ok: boolean; suggestions?: MarketTrendSuggestion[]; fetchedAt?: string; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/seo/trends`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ seeds, country }),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        suggestions?: MarketTrendSuggestion[];
        fetchedAt?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        suggestions: json.suggestions ?? [],
        fetchedAt: json.fetchedAt,
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async fetchUserActivity(userId: string): Promise<{
    ok: boolean;
    auditEntries?: import("@/types/admin").AuditEntry[];
    crmSummary?: {
      assignedCount: number;
      createdCount: number;
      updatedCount: number;
      callsLoggedCount: number;
      notesCount: number;
    };
    crmActions?: Array<{
      id: string;
      leadId: string;
      leadName: string;
      company: string;
      callStatus: string;
      action: string;
      note: string;
      createdAt: string;
    }>;
    error?: string;
  }> {
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/api/admin/users/${encodeURIComponent(userId)}/activity`,
        { headers: authHeaders() }
      );
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        auditEntries?: import("@/types/admin").AuditEntry[];
        crmSummary?: {
          assignedCount: number;
          createdCount: number;
          updatedCount: number;
          callsLoggedCount: number;
          notesCount: number;
        };
        crmActions?: Array<{
          id: string;
          leadId: string;
          leadName: string;
          company: string;
          callStatus: string;
          action: string;
          note: string;
          createdAt: string;
        }>;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        auditEntries: json.auditEntries ?? [],
        crmSummary: json.crmSummary,
        crmActions: json.crmActions ?? [],
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async triggerSeoRebuild(): Promise<{ ok: boolean; status?: number; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/seo/trigger-rebuild`, {
        method: "POST",
        headers: authHeaders(),
      });
      const json = (await res.json()) as { ok?: boolean; status?: number; error?: string };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return { ok: true, status: json.status };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async fetchDriveMediaLibrary(forceRefresh = false): Promise<{
    ok: boolean;
    connected?: boolean;
    files?: Array<{
      id: string;
      name: string;
      folderPath: string;
      mimeType: string;
      size: number;
      modifiedTime: string;
      webViewLink: string;
      proxyUrl: string;
    }>;
    error?: string;
  }> {
    try {
      const qs = forceRefresh ? "?fresh=1" : "";
      const res = await fetch(`${getApiBaseUrl()}/api/admin/media/library${qs}`, {
        cache: "no-store",
        headers: authHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      return (await res.json()) as {
        ok: boolean;
        connected?: boolean;
        files?: Array<{
          id: string;
          name: string;
          folderPath: string;
          mimeType: string;
          size: number;
          modifiedTime: string;
          webViewLink: string;
          proxyUrl: string;
        }>;
        error?: string;
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async setProfileAvatarFromDrive(avatarUrl: string): Promise<{
    ok: boolean;
    avatarUrl?: string;
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/profile/avatar`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ avatarUrl }),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as { ok?: boolean; avatarUrl?: string; error?: string };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status}).` };
      }
      await adminActions.refresh();
      return { ok: true, avatarUrl: json.avatarUrl || avatarUrl };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async fetchDriveStorage(): Promise<{
    ok: boolean;
    spreadsheetId?: string;
    drive?: {
      connected: boolean;
      canUploadFiles: boolean;
      uploadMode?: string;
      folderName?: string;
      folderOwner?: string;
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
      error?: string;
    };
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/storage/drive`, {
        cache: "no-store",
        headers: authHeaders(),
      });
      return (await res.json()) as ReturnType<typeof adminActions.fetchDriveStorage> extends Promise<infer R> ? R : never;
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async uploadFileToDrive(payload: {
    fileName: string;
    mimeType: string;
    subfolder?: string;
    dataBase64: string;
  }): Promise<{ ok: boolean; error?: string; quotaExceeded?: boolean }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/storage/upload`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      return (await res.json()) as { ok: boolean; error?: string; quotaExceeded?: boolean };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async uploadProfileAvatar(payload: {
    mimeType: string;
    dataBase64: string;
  }): Promise<{
    ok: boolean;
    avatarUrl?: string;
    compression?: { compressed: boolean; originalSize: number; storedSize: number };
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/profile/avatar`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as {
        ok?: boolean;
        avatarUrl?: string;
        compression?: { compressed: boolean; originalSize: number; storedSize: number };
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Upload failed (HTTP ${res.status}).` };
      }
      await adminActions.refresh();
      return {
        ok: true,
        avatarUrl: json.avatarUrl,
        compression: json.compression,
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async removeProfileAvatar(): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/profile/avatar`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Remove failed (HTTP ${res.status}).` };
      }
      await adminActions.refresh();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async recordActivity(seconds: number, pagePath: string): Promise<boolean> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/activity/ping`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          seconds: Math.max(1, Math.min(120, Math.round(seconds))),
          pagePath: String(pagePath || "").slice(0, 180),
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async deleteDriveFile(fileId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/api/admin/storage/files/${encodeURIComponent(fileId)}`,
        {
          method: "DELETE",
          headers: authHeaders(),
        }
      );
      return (await res.json()) as { ok: boolean; error?: string };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async backupDatabaseToDrive(): Promise<{
    ok: boolean;
    mode?: "drive" | "download";
    quotaWarning?: string;
    fileName?: string;
    snapshot?: unknown;
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/storage/backup`, {
        method: "POST",
        headers: authHeaders(),
      });
      return (await res.json()) as ReturnType<typeof adminActions.backupDatabaseToDrive> extends Promise<infer R> ? R : never;
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async updateSettings(nextSettings: AdminSettings): Promise<{ ok: boolean; error?: string }> {
    const state = readState();
    writeState({
      ...state,
      settings: nextSettings,
    });
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/settings`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify(nextSettings),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      await adminActions.refresh(true);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async testEmailConnection(config?: EmailConfig): Promise<{
    ok: boolean;
    mode?: string;
    smtpHost?: string;
    imapConnected?: boolean;
    imapNotice?: string;
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/emails/test`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(config ? { config } : {}),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        mode?: string;
        smtpHost?: string;
        imapConnected?: boolean;
        imapNotice?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Verification failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        mode: json.mode,
        smtpHost: json.smtpHost,
        imapConnected: Boolean(json.imapConnected),
        imapNotice: json.imapNotice,
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async sendEmails(payload: {
    mode: "single" | "bulk";
    config?: EmailConfig;
    recipientEmails: string[];
    subject: string;
    body: string;
    leadIds?: string[];
    sendRatePerMinute?: number;
    attachments?: EmailAttachmentInput[];
    recipientVariables?: Record<string, { name?: string; company?: string; role?: string }>;
  }): Promise<{
    ok: boolean;
    queued?: boolean;
    jobId?: string;
    status?: "running" | "completed" | "failed";
    totalCount?: number;
    processedCount?: number;
    sentCount?: number;
    failedCount?: number;
    error?: string;
    details?: Array<{ email: string; success: boolean; error?: string }>;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/emails/send`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        queued?: boolean;
        jobId?: string;
        status?: "running" | "completed" | "failed";
        totalCount?: number;
        processedCount?: number;
        sentCount?: number;
        failedCount?: number;
        error?: string;
        details?: Array<{ email: string; success: boolean; error?: string }>;
      };
      if (!res.ok || !json.ok) {
        return {
          ok: false,
          sentCount: json.sentCount,
          failedCount: json.failedCount,
          details: json.details,
          error: json.error || `Failed (HTTP ${res.status})`,
        };
      }
      return {
        ok: true,
        queued: Boolean(json.queued),
        jobId: json.jobId,
        status: json.status,
        totalCount: json.totalCount,
        processedCount: json.processedCount,
        sentCount: json.sentCount,
        failedCount: json.failedCount,
        details: json.details,
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async getEmailJobStatus(jobId: string): Promise<{
    ok: boolean;
    status?: "running" | "completed" | "failed";
    totalCount?: number;
    processedCount?: number;
    sentCount?: number;
    failedCount?: number;
    details?: Array<{ email: string; success: boolean; error?: string }>;
    error?: string;
  }> {
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/api/admin/emails/jobs/${encodeURIComponent(jobId)}`,
        {
          cache: "no-store",
          headers: authHeaders(),
        }
      );
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        status?: "running" | "completed" | "failed";
        totalCount?: number;
        processedCount?: number;
        sentCount?: number;
        failedCount?: number;
        details?: Array<{ email: string; success: boolean; error?: string }>;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        status: json.status,
        totalCount: json.totalCount,
        processedCount: json.processedCount,
        sentCount: json.sentCount,
        failedCount: json.failedCount,
        details: json.details,
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async fetchEmailInbox(limit = 25): Promise<{
    ok: boolean;
    connected?: boolean;
    imapHost?: string;
    messages?: ImapInboxMessage[];
    notice?: string;
    error?: string;
  }> {
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/api/admin/emails/inbox?limit=${encodeURIComponent(String(limit))}`,
        {
          cache: "no-store",
          headers: authHeaders(),
        }
      );
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        connected?: boolean;
        imapHost?: string;
        messages?: ImapInboxMessage[];
        notice?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        connected: Boolean(json.connected),
        imapHost: json.imapHost,
        messages: json.messages || [],
        notice: json.notice,
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async fetchEmailQueue(): Promise<{
    ok: boolean;
    stats?: EmailQueueStats;
    items?: EmailQueueItem[];
    workerRunning?: boolean;
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/emails/queue`, {
        cache: "no-store",
        headers: authHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        stats?: EmailQueueStats;
        items?: EmailQueueItem[];
        workerRunning?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        stats: json.stats,
        items: json.items || [],
        workerRunning: Boolean(json.workerRunning),
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async generateAiEmailDrafts(payload: {
    contacts: AiDraftContactInput[];
    campaignGoal?: string;
    tone?: "professional" | "concise" | "warm";
    sourceFile?: string;
    autoSend?: boolean;
    config?: EmailConfig;
    sendRatePerMinute?: number;
    attachments?: EmailAttachmentInput[];
  }): Promise<{
    ok: boolean;
    createdCount?: number;
    autoSendStarted?: boolean;
    warning?: string;
    stats?: EmailQueueStats;
    items?: EmailQueueItem[];
    workerRunning?: boolean;
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/emails/ai-draft`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        createdCount?: number;
        autoSendStarted?: boolean;
        warning?: string;
        stats?: EmailQueueStats;
        items?: EmailQueueItem[];
        workerRunning?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        createdCount: json.createdCount,
        autoSendStarted: Boolean(json.autoSendStarted),
        warning: json.warning,
        stats: json.stats,
        items: json.items || [],
        workerRunning: Boolean(json.workerRunning),
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async updateEmailQueueItem(
    id: string,
    patch: { subject?: string; body?: string; action?: "reject" | "requeue" }
  ): Promise<{
    ok: boolean;
    stats?: EmailQueueStats;
    items?: EmailQueueItem[];
    workerRunning?: boolean;
    error?: string;
  }> {
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/api/admin/emails/queue/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: authHeaders(),
          body: JSON.stringify(patch),
        }
      );
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        stats?: EmailQueueStats;
        items?: EmailQueueItem[];
        workerRunning?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        stats: json.stats,
        items: json.items || [],
        workerRunning: Boolean(json.workerRunning),
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async approveEmailQueue(payload?: {
    ids?: string[];
    config?: EmailConfig;
    sendRatePerMinute?: number;
    attachments?: EmailAttachmentInput[];
  }): Promise<{
    ok: boolean;
    approvedCount?: number;
    stats?: EmailQueueStats;
    items?: EmailQueueItem[];
    workerRunning?: boolean;
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/emails/queue/approve`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload || {}),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        approvedCount?: number;
        stats?: EmailQueueStats;
        items?: EmailQueueItem[];
        workerRunning?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        approvedCount: json.approvedCount,
        stats: json.stats,
        items: json.items || [],
        workerRunning: Boolean(json.workerRunning),
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async rejectEmailQueue(ids?: string[]): Promise<{
    ok: boolean;
    rejectedCount?: number;
    stats?: EmailQueueStats;
    items?: EmailQueueItem[];
    workerRunning?: boolean;
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/emails/queue/reject`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(ids ? { ids } : {}),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        rejectedCount?: number;
        stats?: EmailQueueStats;
        items?: EmailQueueItem[];
        workerRunning?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        rejectedCount: json.rejectedCount,
        stats: json.stats,
        items: json.items || [],
        workerRunning: Boolean(json.workerRunning),
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async deleteEmailQueueItem(id: string): Promise<{
    ok: boolean;
    stats?: EmailQueueStats;
    items?: EmailQueueItem[];
    workerRunning?: boolean;
    error?: string;
  }> {
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/api/admin/emails/queue/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          headers: authHeaders(),
        }
      );
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        stats?: EmailQueueStats;
        items?: EmailQueueItem[];
        workerRunning?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        stats: json.stats,
        items: json.items || [],
        workerRunning: Boolean(json.workerRunning),
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async clearEmailQueueHistory(): Promise<{
    ok: boolean;
    stats?: EmailQueueStats;
    items?: EmailQueueItem[];
    workerRunning?: boolean;
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/emails/queue`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        stats?: EmailQueueStats;
        items?: EmailQueueItem[];
        workerRunning?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        stats: json.stats,
        items: json.items || [],
        workerRunning: Boolean(json.workerRunning),
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async queueTemplateEmails(payload: {
    contacts: AiDraftContactInput[];
    subject: string;
    body: string;
    templateName?: string;
    sourceFile?: string;
    autoSend?: boolean;
    config?: EmailConfig;
    sendRatePerMinute?: number;
    attachments?: EmailAttachmentInput[];
  }): Promise<{
    ok: boolean;
    createdCount?: number;
    autoSendStarted?: boolean;
    warning?: string;
    stats?: EmailQueueStats;
    items?: EmailQueueItem[];
    workerRunning?: boolean;
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/emails/template-queue`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        createdCount?: number;
        autoSendStarted?: boolean;
        warning?: string;
        stats?: EmailQueueStats;
        items?: EmailQueueItem[];
        workerRunning?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return {
        ok: true,
        createdCount: json.createdCount,
        autoSendStarted: Boolean(json.autoSendStarted),
        warning: json.warning,
        stats: json.stats,
        items: json.items || [],
        workerRunning: Boolean(json.workerRunning),
      };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async fetchEmailTemplates(): Promise<{
    ok: boolean;
    templates?: EmailTemplateRecord[];
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/emails/templates`, {
        cache: "no-store",
        headers: authHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        templates?: EmailTemplateRecord[];
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return { ok: true, templates: json.templates || [] };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async saveEmailTemplate(payload: {
    id?: string;
    name: string;
    category?: string;
    subject: string;
    htmlBody: string;
    accentColor?: string;
  }): Promise<{
    ok: boolean;
    template?: EmailTemplateRecord;
    templates?: EmailTemplateRecord[];
    error?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/emails/templates`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        template?: EmailTemplateRecord;
        templates?: EmailTemplateRecord[];
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return { ok: true, template: json.template, templates: json.templates || [] };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async deleteEmailTemplate(id: string): Promise<{
    ok: boolean;
    templates?: EmailTemplateRecord[];
    error?: string;
  }> {
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/api/admin/emails/templates/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          headers: authHeaders(),
        }
      );
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        templates?: EmailTemplateRecord[];
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      return { ok: true, templates: json.templates || [] };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  deleteVisitorSession(sessionId: string) {
    const state = readState();
    writeState({
      ...state,
      visitorLogs: state.visitorLogs.filter((v) => v.sessionId !== sessionId),
    });
    void syncMutation(`/api/admin/visitors/${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
    });
  },

  clearVisitorLogs() {
    const state = readState();
    writeState({
      ...state,
      visitorLogs: [],
    });
    void syncMutation("/api/admin/visitors", {
      method: "DELETE",
    });
  },

  async createAdminUser(payload: {
    fullName: string;
    email: string;
    passcode: string;
    roleName: RoleName;
    permissions: string[];
    isActive: boolean;
  }): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/users`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      await adminActions.refresh();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async updateAdminUser(
    id: string,
    payload: {
      fullName?: string;
      roleName?: RoleName;
      permissions?: string[];
      isActive?: boolean;
      passcode?: string;
    }
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/users/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      await adminActions.refresh();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },

  async deleteAdminUser(id: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/users/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "Session expired." };
      }
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || `Failed (HTTP ${res.status})` };
      }
      await adminActions.refresh();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Network error." };
    }
  },
};
