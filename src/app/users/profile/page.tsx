"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Crown,
  Fingerprint,
  LockKeyhole,
  Pencil,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAdminState, usePermission } from "@/lib/adminStore";
import { PERMISSION_MODULES, ROLE_POLICY_META } from "@/lib/permissions";
import { cn, formatShortDate } from "@/lib/utils";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function MyProfilePage() {
  const { currentUser, auditLog } = useAdminState();
  const canViewActivity = usePermission("analytics:read");

  const granted = useMemo(() => {
    const perms = currentUser?.permissions || [];
    if (perms.includes("*") || currentUser?.isRoot) return "All permissions";
    return `${perms.length} permission${perms.length === 1 ? "" : "s"}`;
  }, [currentUser]);

  if (!currentUser) {
    return (
      <div className="adm-card mx-auto mt-12 max-w-md rounded-2xl border p-8 text-center">
        <Users className="mx-auto h-10 w-10 opacity-40" aria-hidden="true" />
        <p className="mt-4 text-sm font-semibold">No account loaded</p>
        <p className="adm-text-muted mt-2 text-xs">
          Refresh the admin data to load your account profile.
        </p>
      </div>
    );
  }

  const roleMeta = ROLE_POLICY_META[currentUser.roleName];
  const myAudit = auditLog.filter(
    (entry) =>
      entry.actor === currentUser.fullName ||
      entry.actor === currentUser.email ||
      entry.actor.toLowerCase() === currentUser.fullName.toLowerCase()
  );
  const lastActionAt = myAudit[0]?.timestamp || "";

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="adm-surface-muted inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Overview
        </Link>
        <Link
          href="/users/profile/edit"
          className="adm-btn-primary inline-flex h-9 items-center gap-2 rounded-xl px-4 text-xs font-semibold"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Edit Profile
        </Link>
      </div>

      {/* Identity card */}
      <section className="adm-card rounded-2xl border p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[var(--eq-accent-soft)] text-xl font-bold text-[var(--eq-accent)]">
            {initialsOf(currentUser.fullName)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">
                {currentUser.fullName}
              </h1>
              {currentUser.isRoot && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  <Crown className="h-3 w-3" aria-hidden="true" /> Root
                </span>
              )}
            </div>
            <p className="adm-text-muted mt-1 truncate text-xs sm:text-sm">{currentUser.email}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold",
                  roleMeta?.badgeTone ||
                    "border-slate-400/30 bg-slate-500/12 text-slate-700"
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {roleMeta?.label || "Custom Policy"}
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold",
                  currentUser.isActive
                    ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                    : "border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    currentUser.isActive ? "bg-emerald-500" : "bg-rose-500"
                  )}
                />
                {currentUser.isActive ? "Active" : "Suspended"}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Account details */}
      <section className="adm-card rounded-2xl border p-5 sm:p-6">
        <h2 className="text-sm font-bold tracking-tight">Account Details</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Detail icon={<Fingerprint className="h-4 w-4" />} label="User ID" value={currentUser.id} />
          <Detail
            icon={<CheckCircle2 className="h-4 w-4" />}
            label="Permissions"
            value={granted}
          />
          <Detail
            icon={<Clock3 className="h-4 w-4" />}
            label="Last Login"
            value={
              currentUser.lastLoginAt
                ? new Date(currentUser.lastLoginAt).toLocaleString("en-IN")
                : "Not recorded yet"
            }
          />
          <Detail
            icon={<CalendarDays className="h-4 w-4" />}
            label="Created"
            value={formatShortDate(currentUser.createdAt)}
          />
        </div>
        {currentUser.createdBy && (
          <p className="adm-text-subtle mt-3 text-[11px]">
            Account created by <strong>{currentUser.createdBy}</strong>
          </p>
        )}
      </section>

      {/* Permissions */}
      <section className="adm-card rounded-2xl border p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold tracking-tight">Permission Matrix</h2>
          <span className="adm-text-subtle text-[11px]">{granted}</span>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-2">
          {PERMISSION_MODULES.map((module) => {
            const canRead =
              currentUser.isRoot ||
              currentUser.permissions.includes("*") ||
              (module.readPerm
                ? currentUser.permissions.includes(module.readPerm)
                : false);
            const canWrite =
              currentUser.isRoot ||
              currentUser.permissions.includes("*") ||
              (module.writePerm
                ? currentUser.permissions.includes(module.writePerm)
                : false);
            return (
              <div
                key={module.id}
                className="adm-surface-muted flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{module.label}</p>
                  <p className="adm-text-subtle truncate text-[10.5px]">
                    {module.description}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <PermBadge label="R" active={canRead} />
                  {module.writePerm && <PermBadge label="W" active={canWrite} />}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Activity */}
      <section className="adm-card rounded-2xl border p-5 sm:p-6">
        <h2 className="text-sm font-bold tracking-tight">Activity Summary</h2>
        {canViewActivity ? (
          <>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Detail
                icon={<ShieldCheck className="h-4 w-4" />}
                label="Actions Logged"
                value={String(myAudit.length)}
              />
              <Detail
                icon={<Clock3 className="h-4 w-4" />}
                label="Last Action"
                value={lastActionAt ? new Date(lastActionAt).toLocaleString("en-IN") : "—"}
              />
              <Detail
                icon={<CalendarDays className="h-4 w-4" />}
                label="Session Started"
                value={formatShortDate(currentUser.lastLoginAt || currentUser.createdAt)}
              />
            </div>
            {myAudit.length > 0 && (
              <div className="mt-4 space-y-1.5">
                <p className="adm-text-subtle text-[10px] font-bold tracking-wider uppercase">
                  Recent Actions
                </p>
                {myAudit.slice(0, 5).map((entry) => (
                  <div
                    key={entry.id}
                    className="adm-surface-muted flex items-center justify-between gap-3 rounded-xl border px-3 py-2"
                  >
                    <span className="truncate text-[11px] font-semibold">{entry.action}</span>
                    <span className="adm-text-subtle shrink-0 text-[10px]">
                      {new Date(entry.timestamp).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="adm-surface-muted mt-4 flex items-center gap-3 rounded-xl border p-4">
            <LockKeyhole className="h-5 w-5 shrink-0 text-[var(--eq-accent)]" aria-hidden="true" />
            <p className="adm-text-muted text-xs">
              Activity analytics are restricted. Ask a Main Administrator to grant the{" "}
              <code className="font-mono">analytics:read</code> permission to view this section.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function Detail({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="adm-surface-muted min-w-0 rounded-xl border p-3">
      <div className="flex items-center gap-2 text-[var(--eq-accent)]">
        {icon}
        <p className="adm-text-subtle text-[10px] font-bold tracking-wider uppercase">{label}</p>
      </div>
      <p className="mt-1.5 truncate text-xs font-semibold" title={value}>
        {value || "—"}
      </p>
    </div>
  );
}

function PermBadge({ label, active }: { label: string; active: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-bold",
        active
          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
          : "bg-slate-500/10 text-slate-500 opacity-60"
      )}
      title={active ? "Granted" : "Not granted"}
    >
      {label}
    </span>
  );
}
