"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { DriveMediaPickerModal } from "@/components/media/DriveMediaPickerModal";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  LockKeyhole,
  Save,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { UserAvatar } from "@/components/layout/UserAvatar";
import { adminActions, useAdminState, usePermission } from "@/lib/adminStore";
import {
  ALL_PERMISSION_KEYS,
  PERMISSION_MODULES,
  ROLE_POLICY_META,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { AdminUserRecord, PermissionKey, RoleName } from "@/types/admin";

const ROLE_ORDER: RoleName[] = [
  "super_admin",
  "operations_manager",
  "content_editor",
  "analyst_viewer",
  "custom",
];

function ProfileEditForm({
  user,
  canManageIam,
}: {
  user: AdminUserRecord;
  canManageIam: boolean;
}) {
  const [fullName, setFullName] = useState(user.fullName);
  const [passcode, setPasscode] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [roleName, setRoleName] = useState<RoleName>(user.roleName);
  const [selectedPerms, setSelectedPerms] = useState<PermissionKey[]>(
    user.isRoot || user.permissions.includes("*")
      ? [...ALL_PERMISSION_KEYS]
      : user.permissions.filter((p): p is PermissionKey =>
          (ALL_PERMISSION_KEYS as string[]).includes(p)
        )
  );
  const [isActive, setIsActive] = useState(user.isActive);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || "");
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState("");
  const [avatarDrivePickerOpen, setAvatarDrivePickerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const togglePermission = (perm: PermissionKey) => {
    setSelectedPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleAvatarFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"];
    if (!allowedTypes.includes(file.type)) {
      setAvatarMessage("Please choose a JPG, PNG, WebP, or AVIF image.");
      event.target.value = "";
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setAvatarMessage("Photo must be 12 MB or smaller.");
      event.target.value = "";
      return;
    }

    setAvatarUploading(true);
    setAvatarMessage("");
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read the selected image."));
        reader.readAsDataURL(file);
      });
      const result = await adminActions.uploadProfileAvatar({
        mimeType: file.type,
        dataBase64,
      });
      if (!result.ok) {
        setAvatarMessage(result.error || "Could not upload the photo.");
        return;
      }
      setAvatarUrl(result.avatarUrl || user.avatarUrl || "");
      const savedBytes = result.compression?.compressed
        ? ` Compressed ${result.compression.originalSize} → ${result.compression.storedSize} bytes.`
        : "";
      setAvatarMessage(`Photo saved to Google Drive.${savedBytes}`);
    } catch (err) {
      setAvatarMessage(err instanceof Error ? err.message : "Could not upload the photo.");
    } finally {
      setAvatarUploading(false);
      event.target.value = "";
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarUploading(true);
    setAvatarMessage("");
    const result = await adminActions.removeProfileAvatar();
    setAvatarUploading(false);
    if (!result.ok) {
      setAvatarMessage(result.error || "Could not remove the photo.");
      return;
    }
    setAvatarUrl("");
    setAvatarMessage("Photo removed.");
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSaved(false);
    if (!fullName.trim()) {
      setError("Full name is required.");
      return;
    }
    if (passcode && passcode.trim().length < 6) {
      setError("New passcode must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    const payload: Parameters<typeof adminActions.updateAdminUser>[1] = {
      fullName: fullName.trim(),
      ...(passcode ? { passcode: passcode.trim() } : {}),
    };
    if (canManageIam) {
      payload.roleName = roleName;
      payload.permissions = selectedPerms;
      payload.isActive = isActive;
    }
    const result = await adminActions.updateAdminUser(user.id, payload);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error || "Could not save your profile.");
      return;
    }
    setPasscode("");
    setSaved(true);
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/users/profile"
          className="adm-surface-muted inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          My Profile
        </Link>
        <span className="adm-text-subtle text-[11px]">
          Editing <strong className="text-[var(--eq-ink)]">{user.email}</strong>
        </span>
      </div>

      {!canManageIam && (
        <div className="adm-surface-muted flex items-start gap-3 rounded-xl border p-3.5">
          <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-[var(--eq-accent)]" aria-hidden="true" />
          <p className="adm-text-muted text-[11px] leading-relaxed">
            You can update your name and passcode. Role and permission changes require the{" "}
            <code className="font-mono">iam:manage</code> permission.
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <section id="profile-photo" className="adm-card rounded-2xl border p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[var(--eq-accent-soft)] text-2xl font-bold text-[var(--eq-accent)]">
              <UserAvatar avatarUrl={avatarUrl} fullName={fullName} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-bold tracking-tight">Profile Photo</h2>
              <p className="adm-text-muted mt-1 text-[11px] leading-relaxed">
                Saved to Google Drive and compressed before upload. JPG, PNG, WebP, or AVIF up to
                12 MB.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setAvatarDrivePickerOpen(true)}
                  disabled={avatarUploading}
                  className="adm-btn-primary inline-flex h-9 items-center gap-2 rounded-xl px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {avatarUploading ? "Uploading…" : avatarUrl ? "Change Photo" : "Add Photo"}
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveAvatar()}
                    disabled={avatarUploading}
                    className="adm-surface-muted inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </button>
                )}
              </div>
              {avatarMessage && (
                <p className="adm-text-subtle mt-2 text-[11px]" role="status">
                  {avatarMessage}
                </p>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={(event) => void handleAvatarFile(event)}
                className="hidden"
              />
              <DriveMediaPickerModal
                open={avatarDrivePickerOpen}
                title="Choose Profile Photo from Google Drive"
                multiple={false}
                mediaKind="image"
                onClose={() => setAvatarDrivePickerOpen(false)}
                onSelectExisting={async (items) => {
                  const chosen = items[0];
                  if (!chosen) return;
                  setAvatarUploading(true);
                  setAvatarMessage("");
                  const res = await adminActions.setProfileAvatarFromDrive(chosen.proxyUrl);
                  setAvatarUploading(false);
                  if (!res.ok) {
                    setAvatarMessage(res.error || "Could not set profile photo.");
                    return;
                  }
                  setAvatarUrl(res.avatarUrl || chosen.proxyUrl);
                  setAvatarMessage("Profile photo updated from Google Drive.");
                }}
                onUploadFromComputer={() => fileInputRef.current?.click()}
              />
            </div>
          </div>
        </section>

        <section className="adm-card rounded-2xl border p-5 sm:p-6">
          <h2 className="text-sm font-bold tracking-tight">Basic Details</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="adm-text-subtle block text-[10px] font-bold tracking-wider uppercase">
                Full Name
              </span>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="adm-card mt-1.5 h-10 w-full rounded-xl border px-3 text-xs font-semibold focus:border-[var(--eq-accent)] focus:outline-none"
                placeholder="Your full name"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="adm-text-subtle block text-[10px] font-bold tracking-wider uppercase">
                Email (read only)
              </span>
              <input
                value={user.email}
                readOnly
                className="adm-surface-muted mt-1.5 h-10 w-full cursor-not-allowed rounded-xl border px-3 text-xs font-semibold opacity-70"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="adm-text-subtle block text-[10px] font-bold tracking-wider uppercase">
                New Passcode <span className="font-normal normal-case">(leave blank to keep current)</span>
              </span>
              <span className="relative mt-1.5 block">
                <input
                  type={showPasscode ? "text" : "password"}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  autoComplete="new-password"
                  className="adm-card h-10 w-full rounded-xl border px-3 pr-10 text-xs font-semibold focus:border-[var(--eq-accent)] focus:outline-none"
                  placeholder="At least 6 characters"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  aria-label={showPasscode ? "Hide passcode" : "Show passcode"}
                  className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer p-1.5 opacity-60 hover:opacity-100"
                >
                  {showPasscode ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </span>
            </label>
          </div>
        </section>

        {canManageIam && (
          <section className="adm-card rounded-2xl border p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[var(--eq-accent)]" aria-hidden="true" />
              <h2 className="text-sm font-bold tracking-tight">Role &amp; Access</h2>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="adm-text-subtle block text-[10px] font-bold tracking-wider uppercase">
                  Role
                </span>
                <select
                  value={roleName}
                  onChange={(e) => {
                    const next = e.target.value as RoleName;
                    setRoleName(next);
                    if (next !== "custom") setSelectedPerms(ROLE_POLICY_META[next].permissions);
                  }}
                  className="adm-card mt-1.5 h-10 w-full cursor-pointer rounded-xl border px-3 text-xs font-semibold focus:border-[var(--eq-accent)] focus:outline-none"
                >
                  {ROLE_ORDER.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_POLICY_META[role].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex cursor-pointer items-end gap-2 pb-2.5">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-[var(--eq-accent)]"
                />
                <span className="text-xs font-semibold">Account active</span>
              </label>
            </div>

            <div className="mt-5">
              <p className="adm-text-subtle mb-2 text-[10px] font-bold tracking-wider uppercase">
                Permissions
              </p>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {PERMISSION_MODULES.map((module) => {
                  const perm = module.readPerm || module.writePerm;
                  if (!perm) return null;
                  const checked = selectedPerms.includes(perm);
                  return (
                    <label
                      key={`${module.id}-${perm}`}
                      className="adm-surface-muted flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePermission(perm)}
                        className="h-3.5 w-3.5 shrink-0 accent-[var(--eq-accent)]"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] font-semibold">
                          {module.label}
                        </span>
                        <code className="adm-text-subtle block truncate text-[10px]">{perm}</code>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {user.isRoot && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                  You are the root administrator. Changing your own role or deactivating your
                  account may remove your access. Use Access &amp; IAM to create another admin first.
                </p>
              </div>
            )}
          </section>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
        {saved && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Profile saved successfully.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={submitting}
            className={cn(
              "adm-btn-primary inline-flex h-10 items-center gap-2 rounded-xl px-5 text-xs font-semibold",
              submitting && "cursor-wait opacity-60"
            )}
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {submitting ? "Saving…" : "Save Changes"}
          </button>
          <Link
            href="/users/profile"
            className="adm-surface-muted inline-flex h-10 items-center rounded-xl border px-5 text-xs font-semibold transition-colors"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}

export default function EditMyProfilePage() {
  const { currentUser } = useAdminState();
  const canManageIam = usePermission("iam:manage");

  if (!currentUser) {
    return (
      <div className="adm-card mx-auto mt-12 max-w-md rounded-2xl border p-8 text-center">
        <p className="adm-text-muted text-xs">Loading your account…</p>
      </div>
    );
  }

  return (
    <ProfileEditForm
      key={currentUser.id}
      user={currentUser}
      canManageIam={canManageIam}
    />
  );
}
