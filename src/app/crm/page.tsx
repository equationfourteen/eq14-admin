"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Clock3,
  Contact2,
  Download,
  History,
  KeyRound,
  Mail,
  MessageSquarePlus,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from "lucide-react";
import { adminActions, useAdminState, usePermission } from "@/lib/adminStore";
import { ALL_PERMISSION_KEYS, ROLE_POLICY_META } from "@/lib/permissions";
import { cn, downloadCsv, formatShortDate } from "@/lib/utils";
import type { CrmCallStatus, CrmLeadRecord, CrmStatus, PermissionKey } from "@/types/admin";
import { BulkEmailSender } from "@/components/bulk-email/BulkEmailSender";
import { CrmCallQueue } from "@/components/crm/CrmCallQueue";
import { CrmImportDrawer } from "@/components/crm/CrmImportDrawer";
import { DetailDrawer } from "@/components/ui/DetailDrawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusBadge } from "@/components/ui/StatusBadge";

const CRM_STATUS_OPTIONS: CrmStatus[] = [
  "New",
  "Contacted",
  "Qualified",
  "Proposal Sent",
  "Converted",
  "Lost",
];

const CRM_CALL_STATUS_OPTIONS: CrmCallStatus[] = [
  "Not Called",
  "Call Connected",
  "Call Not Connected",
  "No Answer",
  "Busy / Callback",
  "Switched Off",
  "Wrong Number",
];

function callStatusToneClass(callStatus?: string): string {
  switch (callStatus) {
    case "Call Connected":
      return "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
    case "Call Not Connected":
    case "Wrong Number":
      return "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300";
    case "No Answer":
    case "Busy / Callback":
    case "Switched Off":
      return "border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-300";
    default:
      return "adm-surface-muted adm-text-muted border-[var(--eq-border)]";
  }
}

const CRM_SOURCES = [
  "External",
  "Cold Outreach",
  "Referral",
  "LinkedIn",
  "Offline Event",
  "Partner",
  "Phone Inquiry",
];

const IST_TIME_FMT = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatIstDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso || "—";
  return IST_TIME_FMT.format(date);
}

type CrmAccessLevel = "none" | "read" | "write";

function getUserCrmAccess(
  user: { isRoot?: boolean; roleName?: string; permissions?: string[] }
): CrmAccessLevel {
  const perms = user.permissions || [];
  if (user.isRoot || user.roleName === "super_admin" || perms.includes("*")) return "write";
  if (perms.includes("crm:write")) return "write";
  if (perms.includes("crm:read")) return "read";
  return "none";
}

function getDialablePhone(rawPhone?: string): string {
  const raw = String(rawPhone || "").trim();
  if (!raw) return "";
  const parts = raw
    .split(/[,/;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const mobileFirst = parts.find((p) => {
    const digits = p.replace(/\D/g, "");
    return digits.length >= 10;
  });
  const chosen = mobileFirst || parts[0] || "";
  return chosen.replace(/[^\d+]/g, "");
}

export default function CrmPage() {
  const { crmLeads, adminUsers, auditLog, currentUser } = useAdminState();
  const canWrite = usePermission("crm:write");
  const canCallAction = usePermission("crm:read") || canWrite;
  const canManageIam = usePermission("iam:manage");
  const canSendEmail = usePermission("settings:write");
  const isSuperAdmin = Boolean(
    currentUser?.isRoot || currentUser?.roleName === "super_admin" || canManageIam
  );

  const [viewTab, setViewTab] = useState<"auto" | "queue" | "leads" | "activity">("auto");
  const activeViewTab: "queue" | "leads" | "activity" =
    viewTab === "auto"
      ? isSuperAdmin
        ? "leads"
        : "queue"
      : !isSuperAdmin && viewTab === "activity"
        ? "queue"
        : viewTab;
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [callFilter, setCallFilter] = useState<string>("All");
  const [actorFilter, setActorFilter] = useState<string>("All");
  const [assignFilter, setAssignFilter] = useState<string>("All");

  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [bulkAssignUserId, setBulkAssignUserId] = useState<string>("");
  const [bulkAssigning, setBulkAssigning] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [bulkEmailOpen, setBulkEmailOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCompany, setNewCompany] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newSource, setNewSource] = useState("External");
  const [newStatus, setNewStatus] = useState<CrmStatus>("New");
  const [newAssignedUserId, setNewAssignedUserId] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [creating, setCreating] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCompany, setEditCompany] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editSource, setEditSource] = useState("External");
  const [editStatus, setEditStatus] = useState<CrmStatus>("New");
  const [editCallStatus, setEditCallStatus] = useState<CrmCallStatus>("Not Called");
  const [editAssignedUserId, setEditAssignedUserId] = useState("");
  const [newNoteInput, setNewNoteInput] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [savingCallId, setSavingCallId] = useState<string | null>(null);
  const [savingStatusId, setSavingStatusId] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);

  const [updatingAccessUserId, setUpdatingAccessUserId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const selected: CrmLeadRecord | null =
    crmLeads.find((l) => l.id === selectedId) ?? null;

  const assignableUsers = useMemo(
    () => adminUsers.filter((u) => u.isActive && !u.isRoot && u.roleName !== "super_admin"),
    [adminUsers]
  );

  const existingLeadEmails = useMemo(() => {
    const set = new Set<string>();
    for (const l of crmLeads) {
      if (l.email) set.add(l.email.trim().toLowerCase());
    }
    return set;
  }, [crmLeads]);

  const contributors = useMemo(() => {
    const map = new Map<string, { email: string; name: string }>();
    for (const lead of crmLeads) {
      if (lead.createdByEmail) {
        map.set(lead.createdByEmail.toLowerCase(), {
          email: lead.createdByEmail,
          name: lead.createdByName || lead.createdByEmail,
        });
      }
      for (const h of lead.noteHistory || []) {
        if (h.authorEmail) {
          map.set(h.authorEmail.toLowerCase(), {
            email: h.authorEmail,
            name: h.authorName || h.authorEmail,
          });
        }
      }
    }
    return [...map.values()];
  }, [crmLeads]);

  const filteredLeads = useMemo(() => {
    const q = query.trim().toLowerCase();
    const myEmail = String(currentUser?.email || "").trim().toLowerCase();
    return crmLeads.filter((item) => {
      if (statusFilter !== "All" && item.status !== statusFilter) return false;
      const itemCallStatus = item.callStatus || "Not Called";
      if (callFilter !== "All" && itemCallStatus !== callFilter) return false;
      const assigneeEmailLower = String(item.assignedToEmail || "").trim().toLowerCase();
      if (assignFilter === "Unassigned" && assigneeEmailLower) return false;
      if (assignFilter === "Mine" && assigneeEmailLower !== myEmail) return false;
      if (
        assignFilter !== "All" &&
        assignFilter !== "Unassigned" &&
        assignFilter !== "Mine" &&
        assigneeEmailLower !== assignFilter.toLowerCase()
      ) {
        return false;
      }
      if (actorFilter !== "All") {
        const actorLower = actorFilter.toLowerCase();
        const matchesCreator = item.createdByEmail.toLowerCase() === actorLower;
        const matchesUpdater = item.updatedByEmail.toLowerCase() === actorLower;
        const matchesHistory = (item.noteHistory || []).some(
          (h) => h.authorEmail.toLowerCase() === actorLower
        );
        if (!matchesCreator && !matchesUpdater && !matchesHistory) return false;
      }
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.company.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.createdByName.toLowerCase().includes(q) ||
        item.createdByEmail.toLowerCase().includes(q) ||
        String(item.assignedToName || "").toLowerCase().includes(q) ||
        String(item.assignedToEmail || "").toLowerCase().includes(q)
      );
    });
  }, [crmLeads, query, statusFilter, callFilter, assignFilter, actorFilter, currentUser?.email]);

  const stats = useMemo(() => {
    const total = crmLeads.length;
    const active = crmLeads.filter(
      (l) => l.status !== "Converted" && l.status !== "Lost"
    ).length;
    const converted = crmLeads.filter((l) => l.status === "Converted").length;
    const totalActions = crmLeads.reduce(
      (sum, l) => sum + (l.noteHistory?.length || 1),
      0
    );
    return { total, active, converted, totalActions };
  }, [crmLeads]);

  const teamActivityFeed = useMemo(() => {
    const entries: Array<{
      id: string;
      leadId: string;
      leadName: string;
      company: string;
      authorName: string;
      authorEmail: string;
      action: string;
      note: string;
      createdAt: string;
    }> = [];

    for (const lead of crmLeads) {
      if (Array.isArray(lead.noteHistory) && lead.noteHistory.length > 0) {
        for (const h of lead.noteHistory) {
          entries.push({
            id: `${lead.id}:${h.id}`,
            leadId: lead.id,
            leadName: lead.fullName,
            company: lead.company,
            authorName: h.authorName || lead.createdByName || "Admin Desk",
            authorEmail: h.authorEmail || lead.createdByEmail || "",
            action: h.action || "Updated",
            note: h.note || "",
            createdAt: h.createdAt || lead.updatedAt || lead.createdAt,
          });
        }
      } else {
        entries.push({
          id: `${lead.id}:init`,
          leadId: lead.id,
          leadName: lead.fullName,
          company: lead.company,
          authorName: lead.createdByName || "Admin Desk",
          authorEmail: lead.createdByEmail || "",
          action: "Created lead",
          note: lead.notes || "",
          createdAt: lead.createdAt,
        });
      }
    }

    // Include deletion / audit events from auditLog for complete oversight
    for (const log of auditLog) {
      if (log.action.toLowerCase().includes("crm")) {
        const duplicateAlready = entries.some(
          (e) =>
            Math.abs(Date.parse(e.createdAt) - Date.parse(log.timestamp)) < 3000 &&
            e.authorEmail.toLowerCase() === log.actor.toLowerCase()
        );
        if (!duplicateAlready && log.action.startsWith("Removed CRM")) {
          entries.push({
            id: `audit:${log.id}`,
            leadId: log.action.replace("Removed CRM lead ", ""),
            leadName: log.target,
            company: "",
            authorName: log.actor,
            authorEmail: log.actor,
            action: log.action,
            note: "",
            createdAt: log.timestamp,
          });
        }
      }
    }

    const filteredFeed =
      actorFilter === "All"
        ? entries
        : entries.filter(
            (e) => e.authorEmail.toLowerCase() === actorFilter.toLowerCase()
          );

    return filteredFeed
      .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0))
      .slice(0, 100);
  }, [crmLeads, auditLog, actorFilter]);

  const iamContributionRows = useMemo(() => {
    return adminUsers.map((user) => {
      const emailLower = user.email.toLowerCase();
      const leadsAdded = crmLeads.filter(
        (l) => l.createdByEmail.toLowerCase() === emailLower
      ).length;
      let notesAndUpdates = 0;
      let lastActivityAt = "";
      for (const l of crmLeads) {
        for (const h of l.noteHistory || []) {
          if (h.authorEmail.toLowerCase() === emailLower) {
            notesAndUpdates += 1;
            if (!lastActivityAt || Date.parse(h.createdAt) > Date.parse(lastActivityAt)) {
              lastActivityAt = h.createdAt;
            }
          }
        }
      }
      return {
        user,
        access: getUserCrmAccess(user),
        leadsAdded,
        notesAndUpdates,
        lastActivityAt,
      };
    });
  }, [adminUsers, crmLeads]);

  const openDetail = (item: CrmLeadRecord) => {
    setSelectedId(item.id);
    setEditName(item.fullName);
    setEditCompany(item.company);
    setEditPhone(item.phone);
    setEditEmail(item.email);
    setEditSource(item.source || "External");
    setEditStatus(item.status);
    setEditCallStatus(item.callStatus || "Not Called");
    setEditAssignedUserId(item.assignedToId || "");
    setNewNoteInput("");
  };

  const handleToggleLeadSelect = (leadId: string) => {
    setSelectedLeadIds((prev) =>
      prev.includes(leadId) ? prev.filter((id) => id !== leadId) : [...prev, leadId]
    );
  };

  const allVisibleSelected =
    filteredLeads.length > 0 &&
    filteredLeads.every((lead) => selectedLeadIds.includes(lead.id));

  const handleToggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredLeads.map((l) => l.id));
      setSelectedLeadIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedLeadIds, ...filteredLeads.map((l) => l.id)]);
      setSelectedLeadIds([...merged]);
    }
  };

  const handleBulkAssignLeads = async () => {
    if (!isSuperAdmin || selectedLeadIds.length === 0) return;
    setBulkAssigning(true);
    setBanner(null);
    const res = await adminActions.assignCrmLeads(selectedLeadIds, bulkAssignUserId);
    setBulkAssigning(false);
    if (!res.ok) {
      setBanner({ tone: "error", text: res.error || "Failed to assign selected CRM leads." });
      return;
    }
    const targetUser = assignableUsers.find((u) => u.id === bulkAssignUserId);
    setBanner({
      tone: "success",
      text: targetUser
        ? `Assigned ${res.updatedCount ?? selectedLeadIds.length} lead(s) to ${targetUser.fullName} (${targetUser.email}).`
        : `Unassigned ${res.updatedCount ?? selectedLeadIds.length} lead(s) back to shared pool.`,
    });
    setSelectedLeadIds([]);
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setBanner({ tone: "error", text: "Please enter the lead's Name." });
      return;
    }
    setCreating(true);
    setBanner(null);
    const res = await adminActions.createCrmLead({
      fullName: newName.trim(),
      company: newCompany.trim(),
      phone: newPhone.trim(),
      email: newEmail.trim(),
      source: newSource,
      status: newStatus,
      ...(isSuperAdmin && newAssignedUserId ? { assignedToUserId: newAssignedUserId } : {}),
      notes: newNotes.trim(),
    });
    setCreating(false);
    if (!res.ok) {
      setBanner({ tone: "error", text: res.error || "Failed to add CRM lead." });
      return;
    }
    setNewName("");
    setNewCompany("");
    setNewPhone("");
    setNewEmail("");
    setNewSource("External");
    setNewStatus("New");
    setNewAssignedUserId("");
    setNewNotes("");
    setCreateOpen(false);
    setBanner({
      tone: "success",
      text: `Added external lead "${res.lead?.fullName || newName}" (${res.lead?.id}) to CRM.`,
    });
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !canWrite) return;
    if (!editName.trim()) {
      setBanner({ tone: "error", text: "Lead Name cannot be empty." });
      return;
    }
    setSavingEdit(true);
    setBanner(null);
    const res = await adminActions.updateCrmLead(selected.id, {
      fullName: editName.trim(),
      company: editCompany.trim(),
      phone: editPhone.trim(),
      email: editEmail.trim(),
      source: editSource,
      status: editStatus,
      callStatus: editCallStatus,
      ...(isSuperAdmin ? { assignedToUserId: editAssignedUserId } : {}),
    });
    setSavingEdit(false);
    if (!res.ok) {
      setBanner({ tone: "error", text: res.error || "Failed to update CRM lead." });
      return;
    }
    setBanner({ tone: "success", text: `Saved updates for ${editName.trim()} (${selected.id}).` });
  };

  const handleQuickCallStatusChange = async (
    item: CrmLeadRecord,
    nextCallStatus: CrmCallStatus
  ) => {
    if (!canCallAction) return;
    setSavingCallId(item.id);
    setBanner(null);
    const res = canWrite
      ? await adminActions.updateCrmLead(item.id, { callStatus: nextCallStatus })
      : await adminActions.updateCrmCallStatus(item.id, { callStatus: nextCallStatus });
    setSavingCallId(null);
    if (!res.ok) {
      setBanner({
        tone: "error",
        text: res.error || `Failed to save call status for ${item.fullName}.`,
      });
      return;
    }
    if (selected?.id === item.id) {
      setEditCallStatus(nextCallStatus);
    }
    setBanner({
      tone: "success",
      text: `Saved call status "${nextCallStatus}" for ${item.fullName} (${item.id}).`,
    });
  };

  const handleQuickStatusChange = async (
    item: CrmLeadRecord,
    nextStatus: CrmStatus
  ) => {
    if (!canCallAction) return;
    setSavingStatusId(item.id);
    setBanner(null);
    const res = canWrite
      ? await adminActions.updateCrmLead(item.id, { status: nextStatus })
      : await adminActions.updateCrmCallStatus(item.id, {
          callStatus: item.callStatus || "Not Called",
          status: nextStatus,
        });
    setSavingStatusId(null);
    if (!res.ok) {
      setBanner({
        tone: "error",
        text: res.error || `Failed to update stage for ${item.fullName}.`,
      });
      return;
    }
    if (selected?.id === item.id) {
      setEditStatus(nextStatus);
    }
    setBanner({
      tone: "success",
      text: `Updated stage to "${nextStatus}" for ${item.fullName} (${item.id}).`,
    });
  };

  const handleSaveViewCallAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !canCallAction) return;
    setSavingCallId(selected.id);
    setSavingNote(true);
    setBanner(null);
    const cleanNote = newNoteInput.trim();
    const res = await adminActions.updateCrmCallStatus(selected.id, {
      callStatus: editCallStatus,
      status: editStatus,
      ...(cleanNote ? { appendNote: cleanNote } : {}),
    });
    setSavingCallId(null);
    setSavingNote(false);
    if (!res.ok) {
      setBanner({
        tone: "error",
        text: res.error || `Failed to save call update for ${selected.fullName}.`,
      });
      return;
    }
    setNewNoteInput("");
    setBanner({
      tone: "success",
      text: cleanNote
        ? `Saved "${editCallStatus}", stage "${editStatus}", and note for ${selected.fullName}.`
        : `Saved "${editCallStatus}" and stage "${editStatus}" for ${selected.fullName}.`,
    });
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !canWrite) return;
    const cleanNote = newNoteInput.trim();
    if (!cleanNote) return;
    setSavingNote(true);
    setBanner(null);
    const res = await adminActions.updateCrmLead(selected.id, {
      appendNote: cleanNote,
    });
    setSavingNote(false);
    if (!res.ok) {
      setBanner({ tone: "error", text: res.error || "Failed to save CRM note." });
      return;
    }
    setNewNoteInput("");
    setBanner({ tone: "success", text: `Logged note on ${selected.fullName}.` });
  };

  const handleDeleteLead = async () => {
    if (!selected || !canWrite) return;
    const id = selected.id;
    const name = selected.fullName;
    const res = await adminActions.deleteCrmLead(id);
    if (!res.ok) {
      setBanner({ tone: "error", text: res.error || "Failed to remove CRM lead." });
      return;
    }
    setSelectedId(null);
    setSelectedLeadIds((prev) => prev.filter((itemId) => itemId !== id));
    setBanner({ tone: "success", text: `Removed CRM lead ${name} (${id}).` });
  };

  const handleChangeUserCrmAccess = async (
    targetUserId: string,
    targetAccess: CrmAccessLevel
  ) => {
    const user = adminUsers.find((u) => u.id === targetUserId);
    if (!user || user.isRoot || user.roleName === "super_admin") return;

    setUpdatingAccessUserId(targetUserId);
    setBanner(null);

    const basePerms = new Set<PermissionKey>(
      (user.permissions || []).filter((p): p is PermissionKey =>
        ALL_PERMISSION_KEYS.includes(p as PermissionKey)
      )
    );
    basePerms.delete("crm:read");
    basePerms.delete("crm:write");

    if (targetAccess === "read") {
      basePerms.add("crm:read");
    } else if (targetAccess === "write") {
      basePerms.add("crm:read");
      basePerms.add("crm:write");
    }

    const res = await adminActions.updateAdminUser(user.id, {
      roleName: "custom",
      permissions: [...basePerms],
    });
    setUpdatingAccessUserId(null);
    if (!res.ok) {
      setBanner({ tone: "error", text: res.error || "Failed to update IAM CRM access." });
      return;
    }
    setBanner({
      tone: "success",
      text: `Updated CRM access for ${user.fullName} to ${
        targetAccess === "write"
          ? "Full Access (Add & Notes)"
          : targetAccess === "read"
            ? "View Only"
            : "No Access"
      }.`,
    });
  };

  const handleExportCsv = () => {
    downloadCsv(
      "eq14-crm-external-leads.csv",
      [
        "ID",
        "Name",
        "Company Name",
        "Number",
        "Email",
        "Source",
        "Status",
        "Call Status",
        "Latest Notes",
        "Added By",
        "Last Updated By",
        "Created At",
      ],
      filteredLeads.map((r) => [
        r.id,
        r.fullName,
        r.company,
        r.phone,
        r.email,
        r.source,
        r.status,
        r.callStatus || "Not Called",
        r.notes,
        r.createdByEmail ? `${r.createdByName} (${r.createdByEmail})` : r.createdByName,
        r.updatedByEmail ? `${r.updatedByName} (${r.updatedByEmail})` : r.updatedByName,
        r.createdAt,
      ])
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-10">
      {/* Header Bar (Super Admin only) */}
      {isSuperAdmin && (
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
              <Contact2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight">CRM — External Leads &amp; Notes</h2>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {canWrite ? "Full Add & Notes Access" : "Read-Only View"}
                </span>
              </div>
              <p className="adm-text-subtle mt-1 text-xs leading-relaxed sm:text-sm">
                Track external leads brought in by your team (Name, Company, Number, Email &amp; Notes) with full IAM attribution and audit visibility.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageIam && (
              <Link
                href="/users"
                className="adm-surface-muted inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors hover:border-[var(--eq-accent)]"
              >
                <KeyRound className="h-3.5 w-3.5 text-[var(--eq-accent)]" aria-hidden="true" />
                <span>IAM Users</span>
              </Link>
            )}
            {canWrite && (
              <>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="adm-surface-muted inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors hover:border-[var(--eq-accent)]"
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--eq-accent)]" aria-hidden="true" />
                  <span>Import Excel / CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="adm-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold"
                >
                  <Plus className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
                  <span>Add External Lead</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {banner && (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold",
            banner.tone === "success"
              ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
              : "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300"
          )}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="cursor-pointer underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div
        className={cn(
          "grid grid-cols-2 gap-3",
          isSuperAdmin ? "lg:grid-cols-4" : "lg:grid-cols-3"
        )}
      >
        <div className="adm-card rounded-2xl border p-4">
          <p className="adm-text-subtle text-xs font-medium">Total CRM Leads</p>
          <p className="font-mono-num mt-1 text-2xl font-bold">{stats.total}</p>
          <p className="adm-text-muted mt-0.5 text-[11px]">External &amp; offline pipeline</p>
        </div>
        <div className="adm-card rounded-2xl border p-4">
          <p className="adm-text-subtle text-xs font-medium">Active Pipeline</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-sky-600 dark:text-sky-400">
            {stats.active}
          </p>
          <p className="adm-text-muted mt-0.5 text-[11px]">New, contacted, qualified, proposal</p>
        </div>
        <div className="adm-card rounded-2xl border p-4">
          <p className="adm-text-subtle text-xs font-medium">Converted</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {stats.converted}
          </p>
          <p className="adm-text-muted mt-0.5 text-[11px]">Closed deals from external leads</p>
        </div>
        {isSuperAdmin && (
          <div className="adm-card rounded-2xl border p-4">
            <p className="adm-text-subtle text-xs font-medium">Team Notes &amp; Actions</p>
            <p className="font-mono-num mt-1 text-2xl font-bold">{stats.totalActions}</p>
            <p className="adm-text-muted mt-0.5 text-[11px]">
              {contributors.length} active IAM contributor{contributors.length === 1 ? "" : "s"}
            </p>
          </div>
        )}
      </div>

      {/* View Switcher + Filter Toolbar */}
      <div className="adm-card space-y-3 rounded-2xl border p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setViewTab("queue");
                void adminActions.refresh(true);
              }}
              className={cn(
                "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all",
                activeViewTab === "queue"
                  ? "adm-pill-active"
                  : "adm-surface-muted adm-text-muted border hover:border-[var(--eq-accent)]"
              )}
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Call Queue (1-by-1)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setViewTab("leads");
                void adminActions.refresh(true);
              }}
              className={cn(
                "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all",
                activeViewTab === "leads"
                  ? "adm-pill-active"
                  : "adm-surface-muted adm-text-muted border hover:border-[var(--eq-accent)]"
              )}
            >
              <Contact2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSuperAdmin ? "External Leads" : "All Leads"} ({crmLeads.length})</span>
            </button>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  setViewTab("activity");
                  void adminActions.refresh(true);
                }}
                className={cn(
                  "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all",
                  activeViewTab === "activity"
                    ? "adm-pill-active"
                    : "adm-surface-muted adm-text-muted border hover:border-[var(--eq-accent)]"
                )}
              >
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  IAM Activity &amp; Access ({teamActivityFeed.length})
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeViewTab === "leads" && (
              <select
                aria-label="Filter by call status"
                value={callFilter}
                onChange={(e) => setCallFilter(e.target.value)}
                className="adm-surface-muted h-9 rounded-xl border px-3 text-xs font-semibold"
              >
                <option value="All">All Calls</option>
                {CRM_CALL_STATUS_OPTIONS.map((cs) => (
                  <option key={cs} value={cs}>
                    {cs}
                  </option>
                ))}
              </select>
            )}

            {(!isSuperAdmin && canWrite) && (
              <>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors hover:border-[var(--eq-accent)]"
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--eq-accent)]" aria-hidden="true" />
                  <span>Import Excel / CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5 text-[var(--eq-gold)]" aria-hidden="true" />
                  <span>Add External Lead</span>
                </button>
              </>
            )}

            {isSuperAdmin && (
              <>
                <select
                  aria-label="Filter by assigned IAM user"
                  value={assignFilter}
                  onChange={(e) => setAssignFilter(e.target.value)}
                  className="adm-surface-muted h-9 rounded-xl border px-3 text-xs font-semibold"
                >
                  <option value="All">All Assignments</option>
                  <option value="Unassigned">Unassigned (Shared)</option>
                  {assignableUsers.map((u) => (
                    <option key={u.id} value={u.email}>
                      Assigned: {u.fullName}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by IAM contributor"
                  value={actorFilter}
                  onChange={(e) => setActorFilter(e.target.value)}
                  className="adm-surface-muted h-9 rounded-xl border px-3 text-xs font-semibold"
                >
                  <option value="All">All IAM Users</option>
                  {contributors.map((c) => (
                    <option key={c.email} value={c.email}>
                      {c.name} ({c.email})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold hover:border-[var(--eq-accent)]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
                {canSendEmail && (
                  <button
                    type="button"
                    onClick={() => setBulkEmailOpen(true)}
                    className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                  >
                    <Mail className="h-3.5 w-3.5 text-[var(--eq-gold)]" aria-hidden="true" />
                    <span>Bulk Email</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {activeViewTab === "leads" && (
          <div className="flex flex-col gap-3 border-t border-[var(--eq-border)] pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search
                aria-hidden="true"
                className="adm-text-subtle pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, company, number, email, notes, or user..."
                aria-label="Search CRM leads"
                className="adm-surface-muted h-9 w-full rounded-xl border pr-3 pl-9 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {!isSuperAdmin && (
                <button
                  type="button"
                  onClick={() =>
                    setAssignFilter((prev) => (prev === "Mine" ? "All" : "Mine"))
                  }
                  className={cn(
                    "cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all",
                    assignFilter === "Mine"
                      ? "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                      : "adm-surface-muted adm-text-muted hover:border-[var(--eq-accent)]"
                  )}
                >
                  Assigned to Me
                </button>
              )}
              {(["All", ...CRM_STATUS_OPTIONS] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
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
        )}
      </div>

      {/* Bulk Assign Toolbar (Super Admin) */}
      {isSuperAdmin && selectedLeadIds.length > 0 && activeViewTab === "leads" && (
        <div className="adm-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-500/40 bg-sky-500/8 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-bold">
            <UserCheck className="h-4 w-4 text-[var(--eq-accent)]" aria-hidden="true" />
            <span>{selectedLeadIds.length} lead(s) selected</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select IAM user to assign leads"
              value={bulkAssignUserId}
              onChange={(e) => setBulkAssignUserId(e.target.value)}
              className="adm-card h-9 rounded-xl border px-3 text-xs font-semibold"
            >
              <option value="">Unassign (Shared Pool)</option>
              {assignableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={bulkAssigning}
              onClick={() => void handleBulkAssignLeads()}
              className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-60"
            >
              <span>{bulkAssigning ? "Assigning..." : "Assign Selected"}</span>
            </button>
            {canSendEmail && (
              <button
                type="button"
                onClick={() => setBulkEmailOpen(true)}
                className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold hover:border-[var(--eq-accent)]"
              >
                <Mail className="h-3.5 w-3.5 text-[var(--eq-accent)]" aria-hidden="true" />
                <span>Email Selected</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedLeadIds([])}
              className="adm-surface-muted h-9 cursor-pointer rounded-xl border px-3 text-xs font-semibold"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* TAB 0: 1-BY-1 CALL QUEUE */}
      {activeViewTab === "queue" && (
        <CrmCallQueue
          leads={crmLeads}
          currentUserEmail={currentUser?.email || ""}
          canWrite={canWrite}
          canCallAction={canCallAction}
          onSavedCall={({ leadName, callStatus, advanced, note }) => {
            setBanner({
              tone: "success",
              text: `Saved "${callStatus}"${note ? " + call note" : ""} for ${leadName}${
                advanced ? " and moved to next lead." : "."
              }`,
            });
          }}
          onError={(msg) => setBanner({ tone: "error", text: msg })}
          onSwitchToAllLeads={() => setViewTab("leads")}
        />
      )}

      {/* TAB 1: EXTERNAL LEADS */}
      {activeViewTab === "leads" && (
        <>
          {filteredLeads.length === 0 ? (
            <EmptyState
              icon={Contact2}
              title={
                crmLeads.length === 0
                  ? "No external CRM leads added yet"
                  : "No CRM leads match your active filters"
              }
              description={
                canWrite
                  ? "Add external contacts brought from outreach, calls, referrals, or offline events with full notes and IAM tracking."
                  : "External leads added by authorized IAM team members will appear here."
              }
              action={
                canWrite ? (
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="adm-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold"
                  >
                    <Plus className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
                    <span>Add First External Lead</span>
                  </button>
                ) : null
              }
            />
          ) : (
            <>
              <div className="adm-card hidden overflow-x-auto rounded-2xl border md:block">
                <table className="w-full min-w-[1020px] border-collapse text-left text-sm">
                  <thead className="adm-surface-muted adm-text-subtle border-b border-[var(--eq-border)] text-[11px] font-bold tracking-wider uppercase">
                    <tr>
                      {isSuperAdmin && (
                        <th className="w-10 px-3 py-3.5 text-center">
                          <input
                            type="checkbox"
                            aria-label="Select all visible leads"
                            checked={allVisibleSelected}
                            onChange={handleToggleSelectAllVisible}
                            className="h-4 w-4 cursor-pointer accent-[var(--eq-accent)]"
                          />
                        </th>
                      )}
                      <th className="px-4 py-3.5 whitespace-nowrap">ID &amp; Date</th>
                      <th className="px-4 py-3.5 whitespace-nowrap">Lead Name &amp; Email</th>
                      <th className="px-4 py-3.5 whitespace-nowrap">Company &amp; Number</th>
                      <th className="px-4 py-3.5 whitespace-nowrap">Latest Note</th>
                      <th className="px-4 py-3.5 whitespace-nowrap">Assigned &amp; Owner</th>
                      <th className="px-4 py-3.5 whitespace-nowrap">Status</th>
                      <th className="px-4 py-3.5 text-right whitespace-nowrap">Call &amp; Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--eq-border)]">
                    {filteredLeads.map((item) => {
                      const dialPhone = getDialablePhone(item.phone);
                      const currentCallStatus = item.callStatus || "Not Called";
                      const isChecked = selectedLeadIds.includes(item.id);
                      const isAssignedToMe =
                        Boolean(item.assignedToEmail) &&
                        item.assignedToEmail?.toLowerCase() ===
                          String(currentUser?.email || "").trim().toLowerCase();
                      return (
                        <tr
                          key={item.id}
                          className={cn(
                            "transition-colors hover:bg-sky-500/5",
                            isChecked && "bg-sky-500/8"
                          )}
                        >
                          {isSuperAdmin && (
                            <td className="px-3 py-3.5 text-center align-top">
                              <input
                                type="checkbox"
                                aria-label={`Select ${item.fullName}`}
                                checked={isChecked}
                                onChange={() => handleToggleLeadSelect(item.id)}
                                className="mt-0.5 h-4 w-4 cursor-pointer accent-[var(--eq-accent)]"
                              />
                            </td>
                          )}
                          <td className="px-4 py-3.5 align-top">
                            <span className="font-mono-num block text-xs font-bold">{item.id}</span>
                            <span className="adm-text-subtle text-[11px] whitespace-nowrap">
                              {formatShortDate(item.createdAt)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <p className="font-semibold">{item.fullName}</p>
                            <p className="adm-text-subtle text-xs">{item.email || "—"}</p>
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <p className="font-medium">{item.company || "—"}</p>
                            <p className="font-mono-num adm-text-subtle text-xs">
                              {item.phone || "—"}
                            </p>
                          </td>
                          <td className="max-w-xs px-4 py-3.5 align-top">
                            <p className="line-clamp-2 text-xs leading-relaxed font-medium">
                              {item.notes || "No note written yet"}
                            </p>
                            {(() => {
                              const prevNotes = (item.noteHistory || [])
                                .map((h) => String(h.note || "").trim())
                                .filter((n) => n && n !== String(item.notes || "").trim());
                              if (prevNotes.length === 0) return null;
                              return (
                                <p className="adm-text-subtle mt-0.5 line-clamp-1 text-[10.5px]">
                                  Prev: {prevNotes[0]}
                                </p>
                              );
                            })()}
                            <span className="adm-text-muted mt-0.5 block text-[10.5px]">
                              {item.noteHistory?.length || 1} update
                              {(item.noteHistory?.length || 1) === 1 ? "" : "s"} · {item.source}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            {item.assignedToEmail ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/12 px-2 py-0.5 text-[10.5px] font-bold text-sky-700 dark:text-sky-300">
                                {isAssignedToMe
                                  ? "Assigned to You"
                                  : `Assigned: ${item.assignedToName || item.assignedToEmail}`}
                              </span>
                            ) : (
                              <span className="adm-surface-muted adm-text-subtle inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold">
                                Unassigned (Shared)
                              </span>
                            )}
                            {isSuperAdmin && (
                              <p className="adm-text-subtle mt-1 text-[10.5px]">
                                By {item.createdByName || item.createdByEmail || "Admin Desk"}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                            {canCallAction ? (
                              <select
                                aria-label={`Lead stage for ${item.fullName}`}
                                disabled={savingStatusId === item.id}
                                value={item.status}
                                onChange={(e) =>
                                  void handleQuickStatusChange(item, e.target.value as CrmStatus)
                                }
                                className="adm-surface-muted h-8 cursor-pointer rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                              >
                                {CRM_STATUS_OPTIONS.map((st) => (
                                  <option
                                    key={st}
                                    value={st}
                                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                                  >
                                    {savingStatusId === item.id ? "Saving..." : st}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <StatusBadge status={item.status} />
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right align-middle whitespace-nowrap">
                            <div className="inline-flex flex-nowrap items-center justify-end gap-2">
                              {dialPhone && (
                                <a
                                  href={`tel:${dialPhone}`}
                                  title={`Call ${dialPhone}`}
                                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 text-xs font-semibold whitespace-nowrap text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
                                >
                                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Call</span>
                                </a>
                              )}
                              {canCallAction ? (
                                <select
                                  aria-label={`Call status for ${item.fullName}`}
                                  disabled={savingCallId === item.id}
                                  value={currentCallStatus}
                                  onChange={(e) =>
                                    void handleQuickCallStatusChange(
                                      item,
                                      e.target.value as CrmCallStatus
                                    )
                                  }
                                  className={cn(
                                    "h-8 w-[148px] shrink-0 cursor-pointer rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-60",
                                    callStatusToneClass(currentCallStatus)
                                  )}
                                >
                                  {CRM_CALL_STATUS_OPTIONS.map((opt) => (
                                    <option
                                      key={opt}
                                      value={opt}
                                      className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                                    >
                                      {savingCallId === item.id ? "Saving..." : opt}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span
                                  className={cn(
                                    "inline-flex h-8 shrink-0 items-center rounded-lg border px-2.5 text-[11px] font-semibold whitespace-nowrap",
                                    callStatusToneClass(currentCallStatus)
                                  )}
                                >
                                  {currentCallStatus}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => openDetail(item)}
                                className="adm-surface-muted inline-flex h-8 shrink-0 cursor-pointer items-center rounded-lg border px-3 text-xs font-semibold whitespace-nowrap transition-colors hover:border-[var(--eq-accent)] hover:text-[var(--eq-accent)]"
                              >
                                {canWrite ? "Manage & Notes" : "View"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {filteredLeads.map((item) => {
                  const dialPhone = getDialablePhone(item.phone);
                  const currentCallStatus = item.callStatus || "Not Called";
                  return (
                    <div
                      key={item.id}
                      className="adm-card block w-full rounded-2xl border p-4 text-left"
                    >
                      <button
                        type="button"
                        onClick={() => openDetail(item)}
                        className="block w-full cursor-pointer text-left"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <span className="font-mono-num text-[11px] font-bold text-[var(--eq-accent)]">
                              {item.id} · {formatShortDate(item.createdAt)}
                            </span>
                            <h3 className="mt-0.5 truncate font-semibold">{item.fullName}</h3>
                            <p className="adm-text-subtle truncate text-xs">
                              {item.company || "External"} · {item.phone || item.email || "No contact"}
                            </p>
                          </div>
                          <StatusBadge status={item.status} />
                        </div>
                        {item.notes && (
                          <p className="adm-text-muted mt-2 line-clamp-2 text-xs">{item.notes}</p>
                        )}
                      </button>
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--eq-border)] pt-2.5">
                        {dialPhone && (
                          <a
                            href={`tel:${dialPhone}`}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 text-xs font-semibold whitespace-nowrap text-emerald-700 dark:text-emerald-300"
                          >
                            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Call</span>
                          </a>
                        )}
                        {canCallAction ? (
                          <select
                            aria-label={`Call status for ${item.fullName}`}
                            disabled={savingCallId === item.id}
                            value={currentCallStatus}
                            onChange={(e) =>
                              void handleQuickCallStatusChange(
                                item,
                                e.target.value as CrmCallStatus
                              )
                            }
                            className={cn(
                              "h-8 min-w-[140px] flex-1 cursor-pointer rounded-lg border px-2 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-60",
                              callStatusToneClass(currentCallStatus)
                            )}
                          >
                            {CRM_CALL_STATUS_OPTIONS.map((opt) => (
                              <option
                                key={opt}
                                value={opt}
                                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                              >
                                {savingCallId === item.id ? "Saving..." : opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={cn(
                              "inline-flex h-8 items-center rounded-lg border px-2.5 text-[11px] font-semibold whitespace-nowrap",
                              callStatusToneClass(currentCallStatus)
                            )}
                          >
                            {currentCallStatus}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => openDetail(item)}
                          className="adm-surface-muted inline-flex h-8 shrink-0 cursor-pointer items-center rounded-lg border px-3 text-xs font-semibold whitespace-nowrap"
                        >
                          {canWrite ? "Manage & Notes" : "View"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* TAB 2: IAM ACTIVITY & ACCESS */}
      {isSuperAdmin && activeViewTab === "activity" && (
        <div className="space-y-5">
          {canManageIam && (
            <section className="adm-card space-y-4 rounded-2xl border p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold">
                    Super Admin Control — Who Has CRM Access
                  </h3>
                  <p className="adm-text-subtle text-xs">
                    Assign View Only or Full Add &amp; Notes access to any IAM user directly, or configure full policies in Access &amp; IAM.
                  </p>
                </div>
                <Link
                  href="/users"
                  className="adm-surface-muted inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:border-[var(--eq-accent)]"
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Full IAM Directory</span>
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead className="adm-surface-muted adm-text-subtle border-b border-[var(--eq-border)] text-[11px] font-bold uppercase">
                    <tr>
                      <th className="px-3.5 py-2.5">IAM User</th>
                      <th className="px-3.5 py-2.5">Role</th>
                      <th className="px-3.5 py-2.5 text-right">Leads Added</th>
                      <th className="px-3.5 py-2.5 text-right">Notes / Edits</th>
                      <th className="px-3.5 py-2.5">Last CRM Action</th>
                      <th className="px-3.5 py-2.5 text-right">CRM Access Level</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--eq-border)]">
                    {iamContributionRows.map(({ user, access, leadsAdded, notesAndUpdates, lastActivityAt }, idx) => {
                      const isSuper = user.isRoot || user.roleName === "super_admin";
                      const roleMeta = ROLE_POLICY_META[user.roleName] || ROLE_POLICY_META.custom;
                      const busy = updatingAccessUserId === user.id;

                      return (
                        <tr key={`${user.id}::${user.email}::${idx}`} className="hover:bg-slate-500/5">
                          <td className="px-3.5 py-3">
                            <p className="font-semibold">{user.fullName}</p>
                            <p className="adm-text-subtle text-[11px]">{user.email}</p>
                          </td>
                          <td className="px-3.5 py-3">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-bold",
                                roleMeta.badgeTone
                              )}
                            >
                              {roleMeta.label}
                            </span>
                          </td>
                          <td className="font-mono-num px-3.5 py-3 text-right font-semibold">
                            {leadsAdded}
                          </td>
                          <td className="font-mono-num px-3.5 py-3 text-right font-semibold">
                            {notesAndUpdates}
                          </td>
                          <td className="adm-text-subtle px-3.5 py-3">
                            {lastActivityAt ? formatIstDateTime(lastActivityAt) : "No CRM activity yet"}
                          </td>
                          <td className="px-3.5 py-3 text-right">
                            {isSuper ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                Super Admin (Full)
                              </span>
                            ) : (
                              <select
                                aria-label={`CRM access for ${user.fullName}`}
                                disabled={busy}
                                value={access}
                                onChange={(e) =>
                                  void handleChangeUserCrmAccess(
                                    user.id,
                                    e.target.value as CrmAccessLevel
                                  )
                                }
                                className={cn(
                                  "h-8 rounded-lg border px-2.5 text-xs font-semibold",
                                  access === "write"
                                    ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                    : access === "read"
                                      ? "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300"
                                      : "adm-surface-muted adm-text-muted"
                                )}
                              >
                                <option value="none">No CRM Access</option>
                                <option value="read">View Only (crm:read)</option>
                                <option value="write">Full Access (Add &amp; Notes)</option>
                              </select>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Complete IAM CRM Activity Feed */}
          <section className="adm-card space-y-4 rounded-2xl border p-5">
            <div>
              <h3 className="text-sm font-bold">
                IAM User CRM Activity &amp; Notes Feed
              </h3>
              <p className="adm-text-subtle text-xs">
                Every lead added, contact edited, status changed, and note written by any IAM user is logged here with full attribution.
              </p>
            </div>

            {teamActivityFeed.length === 0 ? (
              <p className="adm-surface-muted adm-text-muted rounded-xl border border-dashed px-4 py-8 text-center text-xs">
                No CRM activity recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--eq-border)]">
                {teamActivityFeed.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/12 px-2 py-0.5 font-semibold text-sky-700 dark:text-sky-300">
                          <UserCheck className="h-3 w-3" aria-hidden="true" />
                          <span>{ev.authorName}</span>
                        </span>
                        {ev.authorEmail && ev.authorEmail !== ev.authorName && (
                          <span className="adm-text-muted font-mono text-[11px]">
                            {ev.authorEmail}
                          </span>
                        )}
                        <span className="font-semibold">{ev.action}</span>
                        <span className="adm-text-subtle">on</span>
                        <button
                          type="button"
                          onClick={() => {
                            const found = crmLeads.find((l) => l.id === ev.leadId);
                            if (found) openDetail(found);
                          }}
                          className="cursor-pointer font-semibold text-[var(--eq-accent)] hover:underline"
                        >
                          {ev.leadName}
                          {ev.company ? ` (${ev.company})` : ""}
                        </button>
                      </div>
                      {ev.note && (
                        <p className="adm-surface-muted rounded-lg border px-3 py-2 text-xs leading-relaxed">
                          {ev.note}
                        </p>
                      )}
                    </div>
                    <span className="font-mono-num adm-text-subtle shrink-0 text-[11px]">
                      {formatIstDateTime(ev.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ADD EXTERNAL LEAD DRAWER */}
      <DetailDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add External CRM Lead"
        subtitle="Record leads brought from calls, referrals, events, or direct outreach."
      >
        <form onSubmit={handleCreateLead} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="crm-new-name" className="adm-text-subtle text-xs font-semibold">
                Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="crm-new-name"
                type="text"
                required
                placeholder="e.g. Rohan Sharma"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="adm-surface-muted mt-1 h-10 w-full rounded-xl border px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="crm-new-company" className="adm-text-subtle text-xs font-semibold">
                Company Name
              </label>
              <input
                id="crm-new-company"
                type="text"
                placeholder="e.g. Horizon Tech Pvt Ltd"
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
                className="adm-surface-muted mt-1 h-10 w-full rounded-xl border px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="crm-new-phone" className="adm-text-subtle text-xs font-semibold">
                Number
              </label>
              <input
                id="crm-new-phone"
                type="tel"
                placeholder="e.g. +91 98765 43210"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="adm-surface-muted mt-1 h-10 w-full rounded-xl border px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="crm-new-email" className="adm-text-subtle text-xs font-semibold">
                Email
              </label>
              <input
                id="crm-new-email"
                type="email"
                placeholder="name@company.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="adm-surface-muted mt-1 h-10 w-full rounded-xl border px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="crm-new-source" className="adm-text-subtle text-xs font-semibold">
                Lead Source
              </label>
              <select
                id="crm-new-source"
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                className="adm-surface-muted mt-1 h-10 w-full rounded-xl border px-3 text-sm font-medium"
              >
                {CRM_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

              <div>
                <label htmlFor="crm-new-status" className="adm-text-subtle text-xs font-semibold">
                  Initial Status
                </label>
                <select
                  id="crm-new-status"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as CrmStatus)}
                  className="adm-surface-muted mt-1 h-10 w-full rounded-xl border px-3 text-sm font-medium"
                >
                  {CRM_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {isSuperAdmin && assignableUsers.length > 0 && (
                <div className="sm:col-span-2">
                  <label htmlFor="crm-new-assignee" className="adm-text-subtle text-xs font-semibold">
                    Assign to IAM User (Optional)
                  </label>
                  <select
                    id="crm-new-assignee"
                    value={newAssignedUserId}
                    onChange={(e) => setNewAssignedUserId(e.target.value)}
                    className="adm-surface-muted mt-1 h-10 w-full rounded-xl border px-3 text-sm font-medium"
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

          <div>
            <label htmlFor="crm-new-notes" className="adm-text-subtle text-xs font-semibold">
              Notes
            </label>
            <textarea
              id="crm-new-notes"
              rows={4}
              placeholder="Write meeting summary, requirement, follow-up date, or call notes..."
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              className="adm-surface-muted mt-1 w-full rounded-xl border p-3 text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--eq-border)] pt-4">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="adm-surface-muted h-10 cursor-pointer rounded-xl border px-4 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="adm-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-5 text-xs font-semibold disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
              <span>{creating ? "Saving..." : "Save to CRM"}</span>
            </button>
          </div>
        </form>
      </DetailDrawer>

      {/* LEAD DETAIL, EDIT & IAM NOTES TIMELINE DRAWER */}
      <DetailDrawer
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected?.fullName || "CRM Lead"}
        subtitle={
          selected
            ? `${selected.id}${selected.company ? ` · ${selected.company}` : ""} · Added by ${
                selected.createdByName || selected.createdByEmail || "Admin"
              }`
            : undefined
        }
      >
        {selected && (
          <div className="space-y-6">
            {/* Quick Contact Links & Attribution */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={selected.status} />
                <span className="adm-surface-muted rounded-full border px-2.5 py-0.5 text-[11px] font-semibold">
                  {selected.source}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selected.phone && (
                  <a
                    href={`tel:${selected.phone}`}
                    className="adm-surface-muted inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold hover:border-[var(--eq-accent)]"
                  >
                    <Phone className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>{selected.phone}</span>
                  </a>
                )}
                {selected.email && (
                  <a
                    href={`mailto:${selected.email}`}
                    className="adm-surface-muted inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold hover:border-[var(--eq-accent)]"
                  >
                    <Mail className="h-3.5 w-3.5 text-[var(--eq-accent)]" aria-hidden="true" />
                    <span>Email</span>
                  </a>
                )}
              </div>
            </div>

            {isSuperAdmin ? (
              <div className="adm-surface-muted grid grid-cols-1 gap-2 rounded-xl border p-3.5 text-xs sm:grid-cols-2">
                <div>
                  <p className="adm-text-muted text-[10.5px] font-semibold uppercase">Created By</p>
                  <p className="mt-0.5 font-semibold">
                    {selected.createdByName || "Admin Desk"}
                  </p>
                  <p className="adm-text-subtle text-[11px]">
                    {selected.createdByEmail || "—"} · {formatIstDateTime(selected.createdAt)}
                  </p>
                </div>
                <div>
                  <p className="adm-text-muted text-[10.5px] font-semibold uppercase">Last Updated By</p>
                  <p className="mt-0.5 font-semibold">
                    {selected.updatedByName || selected.createdByName || "Admin Desk"}
                  </p>
                  <p className="adm-text-subtle text-[11px]">
                    {selected.updatedByEmail || selected.createdByEmail || "—"} ·{" "}
                    {formatIstDateTime(selected.updatedAt)}
                  </p>
                </div>
              </div>
            ) : (() => {
              const writtenNotes = (selected.noteHistory || []).filter(
                (h) => String(h.note || "").trim().length > 0
              );
              if (writtenNotes.length === 0 && !selected.notes) return null;
              return (
                <div className="adm-surface-muted space-y-2 rounded-xl border p-3.5 text-xs">
                  <p className="adm-text-muted text-[10.5px] font-semibold uppercase">
                    Lead Notes ({writtenNotes.length || 1})
                  </p>
                  {writtenNotes.length === 0 ? (
                    <p className="leading-relaxed">{selected.notes}</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {writtenNotes.slice(0, 8).map((h) => (
                        <li
                          key={h.id}
                          className="flex items-start justify-between gap-2 border-b border-[var(--eq-border)] pb-1.5 last:border-b-0 last:pb-0"
                        >
                          <span className="leading-relaxed">{h.note}</span>
                          <span className="font-mono-num adm-text-subtle shrink-0 text-[10px]">
                            {formatShortDate(h.createdAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })()}

            {/* Lead Fields Form */}
            {canWrite ? (
              <form onSubmit={handleSaveDetails} className="space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="adm-text-subtle text-xs font-semibold">Name</label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="adm-text-subtle text-xs font-semibold">Company Name</label>
                    <input
                      type="text"
                      value={editCompany}
                      onChange={(e) => setEditCompany(e.target.value)}
                      className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="adm-text-subtle text-xs font-semibold">Number</label>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="adm-text-subtle text-xs font-semibold">Email</label>
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="adm-text-subtle text-xs font-semibold">Source</label>
                    <select
                      value={editSource}
                      onChange={(e) => setEditSource(e.target.value)}
                      className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs font-semibold"
                    >
                      {editSource && !CRM_SOURCES.includes(editSource) && (
                        <option value={editSource}>{editSource}</option>
                      )}
                      {CRM_SOURCES.map((src) => (
                        <option key={src} value={src}>
                          {src}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="adm-text-subtle text-xs font-semibold">Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as CrmStatus)}
                      className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs font-semibold"
                    >
                      {CRM_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="adm-text-subtle text-xs font-semibold">Call Status</label>
                    <select
                      value={editCallStatus}
                      onChange={(e) => setEditCallStatus(e.target.value as CrmCallStatus)}
                      className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs font-semibold"
                    >
                      {CRM_CALL_STATUS_OPTIONS.map((cs) => (
                        <option key={cs} value={cs}>
                          {cs}
                        </option>
                      ))}
                    </select>
                  </div>
                  {isSuperAdmin && (
                    <div className="sm:col-span-2">
                      <label className="adm-text-subtle text-xs font-semibold">
                        Assigned IAM User
                      </label>
                      <select
                        value={editAssignedUserId}
                        onChange={(e) => setEditAssignedUserId(e.target.value)}
                        className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs font-semibold"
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

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-60"
                  >
                    <span>{savingEdit ? "Saving..." : "Save Contact & Status"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div className="adm-surface-muted rounded-xl border p-3">
                    <p className="adm-text-subtle text-[11px] font-semibold">Company</p>
                    <p className="mt-0.5 flex items-center gap-1.5 font-medium">
                      <Building2 className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                      <span>{selected.company || "—"}</span>
                    </p>
                  </div>
                  <div className="adm-surface-muted rounded-xl border p-3">
                    <p className="adm-text-subtle text-[11px] font-semibold">Number</p>
                    <p className="font-mono-num mt-0.5 font-medium">{selected.phone || "—"}</p>
                  </div>
                </div>

                {canCallAction && (
                  <form
                    onSubmit={handleSaveViewCallAction}
                    className="space-y-3 rounded-xl border border-[var(--eq-border)] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold tracking-wider uppercase">
                        Call-to-Action &amp; Log Call Outcome
                      </p>
                      {getDialablePhone(selected.phone) && (
                        <a
                          href={`tel:${getDialablePhone(selected.phone)}`}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                        >
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Call {getDialablePhone(selected.phone)}</span>
                        </a>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="adm-text-subtle text-xs font-semibold">Call Status</label>
                        <select
                          value={editCallStatus}
                          onChange={(e) => setEditCallStatus(e.target.value as CrmCallStatus)}
                          className={cn(
                            "mt-1 h-9 w-full rounded-xl border px-3 text-xs font-semibold",
                            callStatusToneClass(editCallStatus)
                          )}
                        >
                          {CRM_CALL_STATUS_OPTIONS.map((cs) => (
                            <option
                              key={cs}
                              value={cs}
                              className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                            >
                              {cs}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="adm-text-subtle text-xs font-semibold">Lead Stage</label>
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value as CrmStatus)}
                          className="adm-surface-muted mt-1 h-9 w-full rounded-xl border px-3 text-xs font-semibold"
                        >
                          {CRM_STATUS_OPTIONS.map((st) => (
                            <option
                              key={st}
                              value={st}
                              className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                            >
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="crm-view-call-note" className="adm-text-subtle text-xs font-semibold">
                        Call Remark / Note (Optional)
                      </label>
                      <textarea
                        id="crm-view-call-note"
                        rows={2}
                        placeholder="Add quick summary of call or callback time..."
                        value={newNoteInput}
                        onChange={(e) => setNewNoteInput(e.target.value)}
                        className="adm-surface-muted mt-1 w-full rounded-xl border p-2.5 text-sm"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingNote || savingCallId === selected.id}
                        className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-60"
                      >
                        <span>
                          {savingNote || savingCallId === selected.id
                            ? "Saving..."
                            : "Save Call Outcome"}
                        </span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Add Timestamped Note (Full Access) */}
            {canWrite && (
              <form
                onSubmit={handleAddNote}
                className="space-y-2 border-t border-[var(--eq-border)] pt-4"
              >
                <label
                  htmlFor="crm-append-note"
                  className="adm-text-subtle flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Follow-Up Note (Logged with your IAM User)</span>
                </label>
                <textarea
                  id="crm-append-note"
                  rows={3}
                  placeholder="Write call update, meeting notes, proposal feedback, or next steps..."
                  value={newNoteInput}
                  onChange={(e) => setNewNoteInput(e.target.value)}
                  className="adm-surface-muted w-full rounded-xl border p-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={savingNote || !newNoteInput.trim()}
                  className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
                >
                  <span>{savingNote ? "Posting Note..." : "Post Note"}</span>
                </button>
              </form>
            )}

            {/* Notes & IAM Activity Timeline (Super Admin only) */}
            {isSuperAdmin && (
              <div className="space-y-3 border-t border-[var(--eq-border)] pt-4">
                <div className="flex items-center gap-1.5">
                  <Clock3 className="h-3.5 w-3.5 text-[var(--eq-accent)]" aria-hidden="true" />
                  <h4 className="text-xs font-bold tracking-wider uppercase">
                    Notes &amp; IAM Activity History ({selected.noteHistory?.length || 0})
                  </h4>
                </div>

                {!selected.noteHistory || selected.noteHistory.length === 0 ? (
                  <p className="adm-surface-muted adm-text-muted rounded-xl border p-3 text-xs">
                    {selected.notes || "No activity history yet."}
                  </p>
                ) : (
                  <ol className="space-y-2.5">
                    {selected.noteHistory.map((h) => (
                      <li
                        key={h.id}
                        className="adm-surface-muted space-y-1 rounded-xl border p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">
                            {h.authorName}{" "}
                            <span className="adm-text-muted font-mono text-[10.5px]">
                              ({h.authorEmail})
                            </span>
                          </span>
                          <span className="font-mono-num adm-text-subtle text-[10.5px]">
                            {formatIstDateTime(h.createdAt)}
                          </span>
                        </div>
                        <p className="font-medium text-[var(--eq-accent)]">{h.action}</p>
                        {h.note && <p className="leading-relaxed">{h.note}</p>}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}

            {canWrite && (
              <div className="flex justify-end border-t border-[var(--eq-border)] pt-4">
                <button
                  type="button"
                  onClick={() => void handleDeleteLead()}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/30 px-3.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Delete Lead</span>
                </button>
              </div>
            )}
          </div>
        )}
      </DetailDrawer>

      <CrmImportDrawer
        open={importOpen}
        onClose={() => setImportOpen(false)}
        existingEmails={existingLeadEmails}
        assignableUsers={isSuperAdmin ? assignableUsers : undefined}
        onImported={({ importedCount, skippedCount, fileName }) => {
          setImportOpen(false);
          setBanner({
            tone: "success",
            text: `Imported ${importedCount} CRM lead${importedCount === 1 ? "" : "s"} from ${fileName}${
              skippedCount > 0 ? ` (${skippedCount} duplicate${skippedCount === 1 ? "" : "s"} skipped)` : ""
            }.`,
          });
        }}
      />

      {canSendEmail && (
        <BulkEmailSender
          open={bulkEmailOpen}
          onClose={() => setBulkEmailOpen(false)}
          variant="modal"
          leadIds={selectedLeadIds}
          allLeads={crmLeads}
          currentUserEmail={currentUser?.email || ""}
        />
      )}
    </div>
  );
}
