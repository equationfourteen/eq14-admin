"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Clock3,
  Crown,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from "lucide-react";
import { adminActions, useAdminState } from "@/lib/adminStore";
import {
  ALL_PERMISSION_KEYS,
  PERMISSION_MODULES,
  ROLE_POLICY_META,
} from "@/lib/permissions";
import { cn, formatShortDate } from "@/lib/utils";
import type { AdminUserRecord, AuditEntry, PermissionKey, RoleName } from "@/types/admin";
import { DetailDrawer } from "@/components/ui/DetailDrawer";
import { EmptyState } from "@/components/ui/EmptyState";

const FILTER_TABS = ["All", "Active", "Suspended", "Super Admin", "Custom Policy"] as const;
const ROLE_ORDER: RoleName[] = [
  "super_admin",
  "operations_manager",
  "content_editor",
  "analyst_viewer",
  "custom",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatSpent(seconds: number): string {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${secs}s`;
  return `${secs}s`;
}

function formatAuditTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso || "—";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function userAuditEntries(user: AdminUserRecord | null, entries: AuditEntry[]): AuditEntry[] {
  if (!user) return [];
  const aliases = [user.email, user.fullName, user.id];
  if (user.isRoot) aliases.push("Main Administrator", "Admin Desk");
  const needles = aliases
    .map((value) => String(value || "").trim().toLowerCase())
    .filter(Boolean);
  return entries.filter((entry) => {
    const actor = String(entry.actor || "").toLowerCase();
    return needles.some((needle) => actor.includes(needle));
  });
}

export default function IamUsersPage() {
  const { adminUsers, auditLog, crmLeads, currentUser } = useAdminState();
  const [query, setQuery] = useState("");
  const [filterTab, setFilterTab] = useState<string>("All");
  const [drawerMode, setDrawerMode] = useState<"create" | "edit" | null>(null);
  const [editingUser, setEditingUser] = useState<AdminUserRecord | null>(null);
  const [activityUser, setActivityUser] = useState<AdminUserRecord | null>(null);
  const [remoteActivity, setRemoteActivity] = useState<{
    userId: string;
    loading: boolean;
    auditEntries: AuditEntry[];
    crmSummary?: {
      assignedCount: number;
      createdCount: number;
      updatedCount: number;
      callsLoggedCount: number;
      notesCount: number;
    };
    crmActions: Array<{
      id: string;
      leadId: string;
      leadName: string;
      company: string;
      callStatus: string;
      action: string;
      note: string;
      createdAt: string;
    }>;
  } | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [passcode, setPasscode] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [roleName, setRoleName] = useState<RoleName>("operations_manager");
  const [selectedPerms, setSelectedPerms] = useState<PermissionKey[]>(
    ROLE_POLICY_META.operations_manager.permissions
  );
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [actionNotice, setActionNotice] = useState("");

  const metrics = useMemo(() => {
    const total = adminUsers.length;
    const active = adminUsers.filter((u) => u.isActive).length;
    const superAdmins = adminUsers.filter(
      (u) => u.isRoot || u.roleName === "super_admin" || u.permissions.includes("*")
    ).length;
    const customRoles = adminUsers.filter((u) => u.roleName === "custom").length;
    const trackedSeconds = adminUsers.reduce(
      (sum, user) => sum + Number(user.activeSeconds || 0),
      0
    );
    return { total, active, superAdmins, customRoles, trackedSeconds };
  }, [adminUsers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const seenIds = new Set<string>();
    return adminUsers.filter((u) => {
      if (seenIds.has(u.id)) return false;
      seenIds.add(u.id);
      if (filterTab === "Active" && !u.isActive) return false;
      if (filterTab === "Suspended" && u.isActive) return false;
      if (filterTab === "Super Admin" && !u.isRoot && u.roleName !== "super_admin") return false;
      if (filterTab === "Custom Policy" && u.roleName !== "custom") return false;

      if (!q) return true;
      const roleLabel = (ROLE_POLICY_META[u.roleName]?.label || u.roleName).toLowerCase();
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        roleLabel.includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });
  }, [adminUsers, query, filterTab]);

  const localUserAudit = useMemo(
    () => userAuditEntries(activityUser, auditLog),
    [activityUser, auditLog]
  );

  const localCrmActivity = useMemo(() => {
    if (!activityUser) {
      return {
        summary: { assignedCount: 0, createdCount: 0, updatedCount: 0, callsLoggedCount: 0, notesCount: 0 },
        actions: [] as Array<{
          id: string;
          leadId: string;
          leadName: string;
          company: string;
          callStatus: string;
          action: string;
          note: string;
          createdAt: string;
        }>,
      };
    }
    const emailLower = activityUser.email.trim().toLowerCase();
    const assignedCount = crmLeads.filter(
      (l) => String(l.assignedToEmail || "").trim().toLowerCase() === emailLower
    ).length;
    const createdCount = crmLeads.filter(
      (l) => String(l.createdByEmail || "").trim().toLowerCase() === emailLower
    ).length;
    const updatedCount = crmLeads.filter(
      (l) => String(l.updatedByEmail || "").trim().toLowerCase() === emailLower
    ).length;

    const actions: Array<{
      id: string;
      leadId: string;
      leadName: string;
      company: string;
      callStatus: string;
      action: string;
      note: string;
      createdAt: string;
    }> = [];
    for (const lead of crmLeads) {
      for (const h of lead.noteHistory || []) {
        if (String(h.authorEmail || "").trim().toLowerCase() === emailLower) {
          actions.push({
            id: `${lead.id}:${h.id}`,
            leadId: lead.id,
            leadName: lead.fullName,
            company: lead.company,
            callStatus: lead.callStatus || "Not Called",
            action: h.action || "CRM Update",
            note: h.note || "",
            createdAt: h.createdAt || lead.updatedAt || lead.createdAt,
          });
        }
      }
    }
    actions.sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
    return {
      summary: {
        assignedCount,
        createdCount,
        updatedCount,
        callsLoggedCount: actions.filter((a) => String(a.action).toLowerCase().includes("call")).length,
        notesCount: actions.filter((a) => String(a.note || "").trim().length > 0).length,
      },
      actions,
    };
  }, [activityUser, crmLeads]);

  const userAudit =
    remoteActivity && activityUser && remoteActivity.userId === activityUser.id && !remoteActivity.loading
      ? remoteActivity.auditEntries
      : localUserAudit;

  const userCrmSummary =
    remoteActivity && activityUser && remoteActivity.userId === activityUser.id && !remoteActivity.loading && remoteActivity.crmSummary
      ? remoteActivity.crmSummary
      : localCrmActivity.summary;

  const userCrmActions =
    remoteActivity && activityUser && remoteActivity.userId === activityUser.id && !remoteActivity.loading
      ? remoteActivity.crmActions
      : localCrmActivity.actions;

  const openActivityDrawer = (user: AdminUserRecord) => {
    setActivityUser(user);
    setRemoteActivity({
      userId: user.id,
      loading: true,
      auditEntries: [],
      crmActions: [],
    });
    void adminActions.fetchUserActivity(user.id).then((res) => {
      if (res.ok) {
        setRemoteActivity({
          userId: user.id,
          loading: false,
          auditEntries: res.auditEntries ?? [],
          crmSummary: res.crmSummary,
          crmActions: res.crmActions ?? [],
        });
      } else {
        setRemoteActivity(null);
      }
    });
  };

  const activityPermissions = useMemo(() => {
    if (!activityUser) return [] as string[];
    if (activityUser.isRoot || activityUser.permissions.includes("*")) {
      return [...ALL_PERMISSION_KEYS] as string[];
    }
    return activityUser.permissions;
  }, [activityUser]);

  const openCreateDrawer = () => {
    setDrawerMode("create");
    setEditingUser(null);
    setFullName("");
    setEmail("");
    setPasscode("");
    setShowPasscode(false);
    setRoleName("operations_manager");
    setSelectedPerms([...ROLE_POLICY_META.operations_manager.permissions]);
    setIsActive(true);
    setFormError("");
  };

  const openEditDrawer = (user: AdminUserRecord) => {
    setDrawerMode("edit");
    setEditingUser(user);
    setFullName(user.fullName);
    setEmail(user.email);
    setPasscode("");
    setShowPasscode(false);
    setRoleName(user.roleName);
    setSelectedPerms(
      user.isRoot || user.permissions.includes("*")
        ? [...ALL_PERMISSION_KEYS]
        : (user.permissions.filter((p): p is PermissionKey =>
            ALL_PERMISSION_KEYS.includes(p as PermissionKey)
          ))
    );
    setIsActive(user.isActive);
    setFormError("");
  };

  const closeDrawer = () => {
    setDrawerMode(null);
    setEditingUser(null);
    setFormError("");
  };

  const handleSelectPreset = (nextRole: RoleName) => {
    setRoleName(nextRole);
    if (nextRole !== "custom") {
      setSelectedPerms([...ROLE_POLICY_META[nextRole].permissions]);
    }
  };

  const togglePermission = (
    perm: PermissionKey,
    pairedReadPerm?: PermissionKey,
    pairedWritePerm?: PermissionKey
  ) => {
    if (editingUser?.isRoot) return;
    setRoleName("custom");
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      const currentlyHas = next.has(perm);
      if (currentlyHas) {
        next.delete(perm);
        if (pairedWritePerm && perm === pairedReadPerm) {
          next.delete(pairedWritePerm);
        }
      } else {
        next.add(perm);
        if (pairedReadPerm && perm === pairedWritePerm) {
          next.add(pairedReadPerm);
        }
      }
      return [...next];
    });
  };

  const applyQuickMatrix = (mode: "all" | "readonly" | "clear") => {
    if (editingUser?.isRoot) return;
    if (mode === "all") {
      setRoleName("super_admin");
      setSelectedPerms([...ALL_PERMISSION_KEYS]);
    } else if (mode === "readonly") {
      setRoleName("analyst_viewer");
      setSelectedPerms([...ROLE_POLICY_META.analyst_viewer.permissions]);
    } else {
      setRoleName("custom");
      setSelectedPerms(["overview:view"]);
    }
  };

  const handleSaveDrawer = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError("");

    if (!fullName.trim() || fullName.trim().length < 2) {
      setFormError("Please enter the user's full name.");
      return;
    }

    if (drawerMode === "create") {
      if (!email.trim() || !email.includes("@")) {
        setFormError("Please enter a valid work email address.");
        return;
      }
      if (passcode.length < 8) {
        setFormError("Password must be at least 8 characters long.");
        return;
      }
    } else if (passcode && passcode.length < 8) {
      setFormError("New password must be at least 8 characters (or leave blank to keep existing).");
      return;
    }

    if (selectedPerms.length === 0) {
      setFormError("Assign at least one permission before saving this IAM user.");
      return;
    }

    setSubmitting(true);
    try {
      if (drawerMode === "create") {
        const res = await adminActions.createAdminUser({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          passcode,
          roleName,
          permissions: roleName === "super_admin" ? ["*"] : selectedPerms,
          isActive,
        });
        if (!res.ok) {
          setFormError(res.error || "Unable to create IAM user.");
          return;
        }
        setActionNotice(`Created IAM account for ${email.trim().toLowerCase()}.`);
        closeDrawer();
      } else if (editingUser) {
        const res = await adminActions.updateAdminUser(editingUser.id, {
          fullName: fullName.trim(),
          roleName: editingUser.isRoot ? "super_admin" : roleName,
          permissions: editingUser.isRoot || roleName === "super_admin" ? ["*"] : selectedPerms,
          isActive: editingUser.isRoot ? true : isActive,
          ...(passcode ? { passcode } : {}),
        });
        if (!res.ok) {
          setFormError(res.error || "Unable to update IAM user.");
          return;
        }
        setActionNotice(`Updated IAM policy for ${editingUser.email}.`);
        closeDrawer();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (user: AdminUserRecord) => {
    if (user.isRoot || user.id === currentUser?.id) return;
    const res = await adminActions.updateAdminUser(user.id, { isActive: !user.isActive });
    if (res.ok) {
      setActionNotice(
        `${user.email} is now ${!user.isActive ? "Active" : "Suspended"}.`
      );
    }
  };

  const handleDelete = async (user: AdminUserRecord) => {
    if (user.isRoot || user.id === currentUser?.id) return;
    const res = await adminActions.deleteAdminUser(user.id);
    if (res.ok) {
      setActionNotice(`Deleted IAM user ${user.email}.`);
      if (editingUser?.id === user.id) closeDrawer();
    }
  };

  const permCountLabel = (user: AdminUserRecord) => {
    if (user.isRoot || user.permissions.includes("*")) {
      return `Full (${ALL_PERMISSION_KEYS.length}/${ALL_PERMISSION_KEYS.length})`;
    }
    return `${user.permissions.length} / ${ALL_PERMISSION_KEYS.length} scopes`;
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header & Primary Action */}
      <section className="adm-card relative overflow-hidden rounded-2xl border p-5 sm:flex sm:items-center sm:justify-between sm:gap-4">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{
            backgroundImage:
              "linear-gradient(90deg, var(--eq-accent), var(--eq-secondary), var(--eq-gold))",
          }}
        />
        <div className="flex items-start gap-3.5">
          <div className="adm-btn-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--eq-gold)]">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="adm-accent-text text-[11px] font-bold tracking-wider uppercase">
              Identity &amp; Access Management (IAM)
            </p>
            <h2 className="mt-0.5 text-lg font-bold tracking-tight sm:text-xl">
              Admin Users, Roles &amp; Permission Policies
            </h2>
            <p className="adm-text-subtle mt-0.5 text-xs">
              Create individual login IDs for team members and control module-level View or Manage power enforced directly at API &amp; UI layers.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateDrawer}
          className="adm-btn-primary mt-4 inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold sm:mt-0"
        >
          <UserPlus className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
          <span>Create IAM User</span>
        </button>
      </section>

      {actionNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
        >
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice("")}
            className="cursor-pointer underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="adm-card relative overflow-hidden rounded-2xl border p-4">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[var(--eq-accent)] to-sky-400"
          />
          <p className="adm-text-subtle text-[11px] font-semibold tracking-wider uppercase">
            Total Identities
          </p>
          <p className="font-mono-num mt-1.5 text-2xl font-bold">{metrics.total}</p>
        </div>
        <div className="adm-card relative overflow-hidden rounded-2xl border p-4">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400"
          />
          <p className="adm-text-subtle text-[11px] font-semibold tracking-wider uppercase">
            Active Accounts
          </p>
          <p className="font-mono-num mt-1.5 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {metrics.active}
          </p>
        </div>
        <div className="adm-card relative overflow-hidden rounded-2xl border p-4">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 to-orange-400"
          />
          <p className="adm-text-subtle text-[11px] font-semibold tracking-wider uppercase">
            Super Admins
          </p>
          <p className="font-mono-num adm-accent-text mt-1.5 text-2xl font-bold">
            {metrics.superAdmins}
          </p>
        </div>
        <div className="adm-card relative overflow-hidden rounded-2xl border p-4">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 to-violet-400"
          />
          <p className="adm-text-subtle text-[11px] font-semibold tracking-wider uppercase">
            Custom Policies
          </p>
          <p className="font-mono-num mt-1.5 text-2xl font-bold text-indigo-600 dark:text-indigo-400">
            {metrics.customRoles}
          </p>
          <p className="adm-text-subtle mt-1 flex items-center gap-1 text-[10.5px]">
            <Clock3 className="h-3 w-3" aria-hidden="true" />
            Team time: {formatSpent(metrics.trackedSeconds)}
          </p>
        </div>
      </div>

      {/* Role Policy Reference Strip */}
      <section aria-label="Built-in IAM Role Policies" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(["super_admin", "operations_manager", "content_editor", "analyst_viewer"] as const).map(
          (roleKey) => {
            const meta = ROLE_POLICY_META[roleKey];
            const accentLine =
              roleKey === "super_admin"
                ? "from-amber-400 to-orange-400"
                : roleKey === "operations_manager"
                  ? "from-sky-500 to-cyan-400"
                  : roleKey === "content_editor"
                    ? "from-teal-500 to-emerald-400"
                    : "from-slate-400 to-slate-500";
            return (
              <div
                key={roleKey}
                className="adm-card adm-card-interactive relative overflow-hidden rounded-2xl border p-4"
              >
                <div
                  aria-hidden="true"
                  className={cn("absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r", accentLine)}
                />
                <span
                  className={cn(
                    "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold",
                    meta.badgeTone
                  )}
                >
                  {meta.label}
                </span>
                <p className="adm-text-muted mt-2 text-xs leading-relaxed">{meta.shortDesc}</p>
                <p className="font-mono-num adm-text-subtle mt-2 text-[11px] font-semibold">
                  {meta.permissions.length} / {ALL_PERMISSION_KEYS.length} permissions
                </p>
              </div>
            );
          }
        )}
      </section>

      {/* Toolbar */}
      <div className="space-y-3">
        <div className="adm-card flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <Search
              aria-hidden="true"
              className="adm-text-subtle pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search user name, email, role, or ID..."
              className="adm-surface-muted h-11 w-full rounded-xl border pr-3 pl-10 text-sm transition-colors focus:border-[var(--eq-accent)] focus:outline-none"
            />
          </div>
          <span className="adm-text-subtle text-xs font-semibold">
            Showing {filtered.length} of {adminUsers.length} identities
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterTab(tab)}
              aria-pressed={filterTab === tab}
              className={cn(
                "min-h-[38px] cursor-pointer rounded-xl border px-3.5 text-xs font-semibold transition-all",
                filterTab === tab
                  ? "adm-pill-active"
                  : "adm-card adm-text-muted hover:border-[var(--eq-accent)]"
              )}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* IAM Users Directory */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title="No IAM users match this filter"
          description="Create a new admin user ID or clear your search filters to see all identities."
        />
      ) : (
        <>
          <div className="adm-card hidden overflow-x-auto rounded-2xl border md:block">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead className="adm-surface-muted adm-text-subtle border-b border-[var(--eq-border)] text-[11px] font-bold tracking-wider uppercase">
                <tr>
                  <th className="px-5 py-3.5">User Identity</th>
                  <th className="px-4 py-3.5">IAM Role Policy</th>
                  <th className="px-4 py-3.5">Permission Power</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Last Login</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--eq-border)]">
                {filtered.map((user, idx) => {
                  const roleMeta = ROLE_POLICY_META[user.roleName] || ROLE_POLICY_META.custom;
                  const isSelf = user.id === currentUser?.id;

                  return (
                    <tr key={`${user.id}::${user.email}::${idx}`} className="transition-colors hover:bg-[var(--eq-accent-soft)]/50">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <span
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold",
                              user.isRoot
                                ? "adm-btn-primary text-[var(--eq-gold)]"
                                : "adm-surface-muted border text-slate-700 dark:text-slate-200"
                            )}
                          >
                            {getInitials(user.fullName)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-semibold">{user.fullName}</span>
                              {user.isRoot && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/18 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                  <Crown className="h-3 w-3" aria-hidden="true" />
                                  Main Admin
                                </span>
                              )}
                              {isSelf && !user.isRoot && (
                                <span className="adm-accent-soft rounded-md px-1.5 py-0.5 text-[10px] font-bold">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="adm-text-subtle truncate text-xs">{user.email}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
                            roleMeta.badgeTone
                          )}
                        >
                          {roleMeta.label}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <span className="font-mono-num text-xs font-semibold">
                          {permCountLabel(user)}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                            user.isActive
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          )}
                        >
                          {user.isActive ? (
                            <UserCheck className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <UserX className="h-3 w-3" aria-hidden="true" />
                          )}
                          {user.isActive ? "Active" : "Suspended"}
                        </span>
                      </td>

                      <td className="adm-text-muted px-4 py-4 text-xs">
                        {user.lastLoginAt ? formatShortDate(user.lastLoginAt) : "Never logged in"}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openActivityDrawer(user)}
                            title="Time spent, work done & access"
                            className="adm-surface-muted inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:border-[var(--eq-accent)] hover:text-[var(--eq-accent)]"
                          >
                            <History className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Activity</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditDrawer(user)}
                            className="adm-surface-muted inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:border-[var(--eq-accent)] hover:text-[var(--eq-accent)]"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{user.isRoot ? "View" : "Edit Policy"}</span>
                          </button>

                          {!user.isRoot && !isSelf && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleToggleActive(user)}
                                title={user.isActive ? "Suspend access" : "Activate access"}
                                className="adm-surface-muted cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors hover:border-amber-500"
                              >
                                {user.isActive ? "Suspend" : "Activate"}
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete user ${user.email}`}
                                onClick={() => void handleDelete(user)}
                                className="cursor-pointer rounded-lg border border-rose-500/25 p-1.5 text-rose-600 transition-colors hover:bg-rose-500/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {filtered.map((user) => {
              const roleMeta = ROLE_POLICY_META[user.roleName] || ROLE_POLICY_META.custom;
              return (
                <div key={user.id} className="adm-card rounded-2xl border p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{user.fullName}</p>
                      <p className="adm-text-subtle truncate text-xs">{user.email}</p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold",
                        user.isActive
                          ? "bg-emerald-500/15 text-emerald-700"
                          : "bg-rose-500/15 text-rose-700"
                      )}
                    >
                      {user.isActive ? "Active" : "Suspended"}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold",
                        roleMeta.badgeTone
                      )}
                    >
                      {roleMeta.label}
                    </span>
                    <span className="font-mono-num adm-text-muted text-xs">
                      {permCountLabel(user)}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-end gap-2 border-t border-[var(--eq-border)] pt-3">
                    <button
                      type="button"
                      onClick={() => setActivityUser(user)}
                      className="adm-surface-muted inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                    >
                      <History className="h-3.5 w-3.5" aria-hidden="true" />
                      Activity
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditDrawer(user)}
                      className="adm-surface-muted cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold"
                    >
                      {user.isRoot ? "View Policy" : "Edit Policy"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Create / Edit IAM User & Policy Drawer */}
      <DetailDrawer
        open={drawerMode !== null}
        onClose={closeDrawer}
        title={
          drawerMode === "create"
            ? "Create New IAM Admin User"
            : editingUser?.fullName || "Edit IAM Policy"
        }
        subtitle={
          drawerMode === "create"
            ? "Assign Login ID & Granular Permissions"
            : editingUser
              ? `${editingUser.email} · ${editingUser.id}`
              : undefined
        }
      >
        <form onSubmit={handleSaveDrawer} className="space-y-6">
          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-700"
            >
              {formError}
            </div>
          )}

          {editingUser?.isRoot && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                This is the primary <strong>Main Administrator</strong> root account. Its full
                Super Admin power and active status are protected from downgrade or deletion.
              </span>
            </div>
          )}

          {/* Account Credentials */}
          <div className="space-y-4">
            <h3 className="adm-text-subtle text-[11px] font-bold tracking-wider uppercase">
              1. Identity &amp; Credentials
            </h3>

            <div>
              <label htmlFor="iam-fullname" className="block text-xs font-semibold">
                Full Name
              </label>
              <input
                id="iam-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Priya Sharma"
                className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm focus:border-[#0369A1] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="iam-email" className="block text-xs font-semibold">
                Login Email ID
              </label>
              <input
                id="iam-email"
                type="email"
                autoComplete="off"
                required={drawerMode === "create"}
                disabled={drawerMode === "edit"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teammate@equation14.com"
                className={cn(
                  "adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm focus:border-[#0369A1] focus:outline-none",
                  drawerMode === "edit" && "cursor-not-allowed opacity-70"
                )}
              />
            </div>

            {!editingUser?.isRoot && (
              <div>
                <label htmlFor="iam-passcode" className="block text-xs font-semibold">
                  {drawerMode === "create"
                    ? "Password (min 8 characters)"
                    : "Reset Password (leave blank to keep current)"}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="iam-passcode"
                    type={showPasscode ? "text" : "password"}
                    autoComplete="new-password"
                    required={drawerMode === "create"}
                    minLength={drawerMode === "create" ? 8 : undefined}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder={drawerMode === "create" ? "Create strong password" : "Optional new password"}
                    className="adm-surface-muted h-11 w-full rounded-xl border pr-11 pl-3 text-sm focus:border-[#0369A1] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPasscode ? "Hide password" : "Show password"}
                    onClick={() => setShowPasscode((prev) => !prev)}
                    className="adm-text-subtle absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer p-1"
                  >
                    {showPasscode ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {!editingUser?.isRoot && editingUser?.id !== currentUser?.id && (
              <label className="adm-surface-muted flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold">
                <span>Account Active (Allow Sign-In)</span>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 cursor-pointer rounded"
                />
              </label>
            )}
          </div>

          {/* IAM Role Policy Presets */}
          <div className="space-y-3 border-t border-[var(--eq-border)] pt-5">
            <h3 className="adm-text-subtle text-[11px] font-bold tracking-wider uppercase">
              2. IAM Role Policy Preset
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ROLE_ORDER.map((rKey) => {
                const meta = ROLE_POLICY_META[rKey];
                const active = roleName === rKey;
                return (
                  <button
                    key={rKey}
                    type="button"
                    disabled={Boolean(editingUser?.isRoot)}
                    onClick={() => handleSelectPreset(rKey)}
                    className={cn(
                      "rounded-xl border p-3 text-left transition-colors",
                      editingUser?.isRoot ? "cursor-not-allowed opacity-75" : "cursor-pointer",
                      active
                        ? "border-[var(--eq-accent)] bg-[var(--eq-accent-soft)]"
                        : "adm-surface-muted hover:border-[var(--eq-accent)]/50"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{meta.label}</span>
                      {active && <Check className="adm-accent-text h-3.5 w-3.5" aria-hidden="true" />}
                    </div>
                    <p className="adm-text-subtle mt-1 text-[11px] leading-snug">
                      {meta.shortDesc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Granular Permission Matrix */}
          <div className="space-y-3 border-t border-[var(--eq-border)] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="adm-text-subtle text-[11px] font-bold tracking-wider uppercase">
                3. Granular Permission Matrix ({selectedPerms.length}/{ALL_PERMISSION_KEYS.length})
              </h3>
              {!editingUser?.isRoot && (
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => applyQuickMatrix("all")}
                    className="adm-surface-muted cursor-pointer rounded-md border px-2 py-1 hover:border-[#0369A1]"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => applyQuickMatrix("readonly")}
                    className="adm-surface-muted cursor-pointer rounded-md border px-2 py-1 hover:border-[#0369A1]"
                  >
                    View Only
                  </button>
                  <button
                    type="button"
                    onClick={() => applyQuickMatrix("clear")}
                    className="adm-surface-muted cursor-pointer rounded-md border px-2 py-1 hover:border-rose-500"
                  >
                    Reset
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[var(--eq-border)]">
              <table className="w-full min-w-[420px] border-collapse text-left text-xs">
                <thead className="adm-surface-muted adm-text-subtle border-b border-[var(--eq-border)] text-[10.5px] font-bold tracking-wider uppercase">
                  <tr>
                    <th className="px-3.5 py-2.5">Module</th>
                    <th className="px-3 py-2.5 text-center">View (Read)</th>
                    <th className="px-3 py-2.5 text-center">Manage (Write)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--eq-border)]">
                  {PERMISSION_MODULES.map((mod) => {
                    const hasRead = mod.readPerm ? selectedPerms.includes(mod.readPerm) : false;
                    const hasWrite = mod.writePerm ? selectedPerms.includes(mod.writePerm) : false;

                    return (
                      <tr key={mod.id}>
                        <td className="px-3.5 py-2.5">
                          <p className="font-semibold">{mod.label}</p>
                          <p className="adm-text-subtle text-[11px]">{mod.description}</p>
                        </td>

                        <td className="px-3 py-2.5 text-center">
                          {mod.readPerm ? (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={hasRead}
                              aria-label={`${mod.label} View permission`}
                              disabled={Boolean(editingUser?.isRoot)}
                              onClick={() =>
                                togglePermission(mod.readPerm!, mod.readPerm, mod.writePerm)
                              }
                              className={cn(
                                "inline-flex h-7 w-12 items-center rounded-full p-1 transition-colors",
                                editingUser?.isRoot ? "cursor-not-allowed opacity-70" : "cursor-pointer",
                                hasRead ? "bg-[var(--eq-accent)]" : "bg-slate-300 dark:bg-slate-700"
                              )}
                            >
                              <span
                                className={cn(
                                  "h-5 w-5 rounded-full bg-white shadow-xs transition-transform",
                                  hasRead ? "translate-x-5" : "translate-x-0"
                                )}
                              />
                            </button>
                          ) : (
                            <span className="adm-text-subtle">—</span>
                          )}
                        </td>

                        <td className="px-3 py-2.5 text-center">
                          {mod.writePerm ? (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={hasWrite}
                              aria-label={`${mod.label} Manage permission`}
                              disabled={Boolean(editingUser?.isRoot)}
                              onClick={() =>
                                togglePermission(mod.writePerm!, mod.readPerm, mod.writePerm)
                              }
                              className={cn(
                                "inline-flex h-7 w-12 items-center rounded-full p-1 transition-colors",
                                editingUser?.isRoot ? "cursor-not-allowed opacity-70" : "cursor-pointer",
                                hasWrite ? "bg-[var(--eq-secondary)]" : "bg-slate-300 dark:bg-slate-700"
                              )}
                            >
                              <span
                                className={cn(
                                  "h-5 w-5 rounded-full bg-white shadow-xs transition-transform",
                                  hasWrite ? "translate-x-5" : "translate-x-0"
                                )}
                              />
                            </button>
                          ) : (
                            <span className="adm-text-subtle">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--eq-border)] pt-4">
            <div className="adm-text-subtle flex items-center gap-1.5 text-[11px]">
              <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Enforced server-side on every Express API route</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeDrawer}
                className="adm-surface-muted h-10 cursor-pointer rounded-xl border px-4 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="adm-btn-primary inline-flex h-10 cursor-pointer items-center justify-center rounded-xl px-5 text-xs font-semibold disabled:opacity-60"
              >
                {submitting
                  ? "Saving..."
                  : drawerMode === "create"
                    ? "Create User & Policy"
                    : "Save Policy"}
              </button>
            </div>
          </div>
        </form>
      </DetailDrawer>

      {/* Per-user Time Spent, Work Done & Access */}
      <DetailDrawer
        open={activityUser !== null}
        onClose={() => setActivityUser(null)}
        title={activityUser?.fullName || "User Activity"}
        subtitle={activityUser ? `${activityUser.email} · ${activityUser.id}` : undefined}
      >
        {activityUser && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="adm-surface-muted rounded-xl border p-3.5">
                <p className="adm-text-subtle flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider uppercase">
                  <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Time Spent
                </p>
                <p className="font-mono-num mt-1.5 text-xl font-bold">
                  {formatSpent(activityUser.activeSeconds)}
                </p>
                <p className="adm-text-subtle mt-1 text-[10.5px]">Active admin tab time</p>
              </div>
              <div className="adm-surface-muted rounded-xl border p-3.5">
                <p className="adm-text-subtle flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider uppercase">
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  Last Active
                </p>
                <p className="mt-1.5 text-xs font-bold">
                  {activityUser.lastSeenAt
                    ? formatAuditTime(activityUser.lastSeenAt)
                    : "Not recorded"}
                </p>
                <p className="adm-text-subtle mt-1 truncate text-[10.5px]">
                  {activityUser.lastPagePath || "No page recorded"}
                </p>
              </div>
              <div className="adm-surface-muted rounded-xl border p-3.5">
                <p className="adm-text-subtle flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider uppercase">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Access Level
                </p>
                <p className="mt-1.5 text-xs font-bold">
                  {ROLE_POLICY_META[activityUser.roleName]?.label || activityUser.roleName}
                </p>
                <p className="adm-text-subtle mt-1 text-[10.5px]">
                  {activityPermissions.length >= ALL_PERMISSION_KEYS.length
                    ? `Full (${ALL_PERMISSION_KEYS.length}/${ALL_PERMISSION_KEYS.length})`
                    : `${activityPermissions.length}/${ALL_PERMISSION_KEYS.length} scopes`}
                </p>
              </div>
            </div>

            <section className="space-y-3 border-t border-[var(--eq-border)] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="adm-text-subtle text-[11px] font-bold tracking-wider uppercase">
                  Work Done &amp; CRM Activity
                </h3>
                <span className="adm-text-subtle text-[10.5px] font-semibold">
                  {userAudit.length} audit + {userCrmActions.length} CRM action
                  {userCrmActions.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="adm-surface-muted rounded-xl border p-2.5">
                  <p className="adm-text-subtle text-[10px] font-semibold uppercase">Assigned Leads</p>
                  <p className="font-mono-num mt-0.5 text-base font-bold">
                    {userCrmSummary.assignedCount}
                  </p>
                </div>
                <div className="adm-surface-muted rounded-xl border p-2.5">
                  <p className="adm-text-subtle text-[10px] font-semibold uppercase">Calls Logged</p>
                  <p className="font-mono-num mt-0.5 text-base font-bold text-emerald-600 dark:text-emerald-400">
                    {userCrmSummary.callsLoggedCount}
                  </p>
                </div>
                <div className="adm-surface-muted rounded-xl border p-2.5">
                  <p className="adm-text-subtle text-[10px] font-semibold uppercase">CRM Notes</p>
                  <p className="font-mono-num mt-0.5 text-base font-bold text-sky-600 dark:text-sky-400">
                    {userCrmSummary.notesCount}
                  </p>
                </div>
                <div className="adm-surface-muted rounded-xl border p-2.5">
                  <p className="adm-text-subtle text-[10px] font-semibold uppercase">Console Actions</p>
                  <p className="font-mono-num mt-0.5 text-base font-bold">{userAudit.length}</p>
                </div>
              </div>

              {userCrmActions.length > 0 && (
                <div className="space-y-2">
                  <p className="adm-text-subtle text-[10.5px] font-bold tracking-wider uppercase">
                    Recent CRM Calls &amp; Notes ({userCrmActions.length})
                  </p>
                  {userCrmActions.slice(0, 12).map((act) => (
                    <div key={act.id} className="adm-surface-muted rounded-xl border p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-xs font-semibold">
                          {act.action} — <span className="text-[var(--eq-accent)]">{act.leadName}</span>
                        </p>
                        <span className="adm-text-subtle font-mono-num text-[10.5px]">
                          {formatAuditTime(act.createdAt)}
                        </span>
                      </div>
                      <p className="adm-text-subtle mt-0.5 text-[11px]">
                        {act.company || "External"} · Call: {act.callStatus}
                      </p>
                      {act.note && <p className="mt-1 text-xs leading-relaxed">{act.note}</p>}
                    </div>
                  ))}
                </div>
              )}

              {userAudit.length === 0 && userCrmActions.length === 0 ? (
                <div className="adm-surface-muted rounded-xl border p-4 text-xs">
                  <p className="font-semibold">
                    {remoteActivity?.loading ? "Loading user activity..." : "No tracked actions yet."}
                  </p>
                  <p className="adm-text-subtle mt-1 text-[11px]">
                    Actions appear here when this user signs in, logs CRM call outcomes/notes,
                    saves forms, edits content, uploads a file, or updates records.
                  </p>
                </div>
              ) : userAudit.length > 0 ? (
                <div className="space-y-2">
                  <p className="adm-text-subtle text-[10.5px] font-bold tracking-wider uppercase">
                    Admin Console Audit Trail ({userAudit.length})
                  </p>
                  {userAudit.slice(0, 20).map((entry) => (
                    <div
                      key={`${entry.id}-${entry.timestamp}`}
                      className="adm-surface-muted rounded-xl border p-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-xs font-semibold">{entry.action}</p>
                        <span className="adm-text-subtle font-mono-num text-[10.5px]">
                          {formatAuditTime(entry.timestamp)}
                        </span>
                      </div>
                      <p className="adm-text-subtle mt-1 truncate text-[11px]">
                        Target: {entry.target || "—"}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
              <p className="adm-text-subtle text-[10.5px] leading-relaxed">
                Pulls full server-side history across up to 100 audit events and all CRM calls/notes
                for this user. Time is counted only while an admin tab is visible; multiple open
                tabs are counted once.
              </p>
            </section>

            <section className="space-y-3 border-t border-[var(--eq-border)] pt-5">
              <h3 className="adm-text-subtle text-[11px] font-bold tracking-wider uppercase">
                Access
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PERMISSION_MODULES.map((mod) => {
                  const hasRead = mod.readPerm
                    ? activityPermissions.includes(mod.readPerm)
                    : false;
                  const hasWrite = mod.writePerm
                    ? activityPermissions.includes(mod.writePerm)
                    : false;
                  return (
                    <div key={mod.id} className="adm-surface-muted rounded-xl border p-3">
                      <p className="text-[11px] font-semibold">{mod.label}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {mod.readPerm && (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-bold",
                              hasRead
                                ? "bg-emerald-500/15 text-emerald-700"
                                : "bg-slate-500/10 text-slate-500"
                            )}
                          >
                            View
                          </span>
                        )}
                        {mod.writePerm && (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-bold",
                              hasWrite
                                ? "bg-sky-500/15 text-sky-700"
                                : "bg-slate-500/10 text-slate-500"
                            )}
                          >
                            Manage
                          </span>
                        )}
                        {!mod.readPerm && !mod.writePerm && (
                          <span className="adm-text-subtle text-[10px]">—</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
