"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  Briefcase,
  CalendarDays,
  Check,
  Contact2,
  Database,
  ExternalLink,
  Globe,
  ImagePlus,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  SearchCheck,
  Shield,
  ShieldAlert,
  Shuffle,
  Sun,
  Users,
  WandSparkles,
  X,
  Mail,
} from "lucide-react";
import { adminActions, useAdminAuth, useAdminState } from "@/lib/adminStore";
import { ROLE_POLICY_META, ROUTE_PERMISSIONS, userHasPermission } from "@/lib/permissions";
import {
  type FixedThemeMode,
  PRESET_ANCHORS,
  buildThemeForStep,
} from "@/lib/themeEngine";
import { cn } from "@/lib/utils";
import type { PermissionKey } from "@/types/admin";
import { AdminAuthGate } from "./AdminAuthGate";
import { HeaderSearchBar } from "./HeaderSearchBar";
import { UserAvatar } from "./UserAvatar";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  requiredPerm: PermissionKey;
  group: "Operations" | "Publishing" | "System";
}

const THEME_EVENT = "eq14-theme-change";

function subscribeThemeStore(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(THEME_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(THEME_EVENT, callback);
  };
}

function readStoredDarkTheme(): boolean {
  try {
    return window.localStorage.getItem("eq14-admin-theme") === "dark";
  } catch {
    return false;
  }
}

function readStoredThemeStep(): number {
  try {
    const raw = window.localStorage.getItem("eq14-admin-theme-step");
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function setStoredDarkTheme(nextDark: boolean) {
  try {
    window.localStorage.setItem("eq14-admin-theme", nextDark ? "dark" : "light");
  } catch {
    // Ignore storage write errors
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

function setStoredThemeStep(nextStep: number) {
  const safe = Math.max(0, Math.floor(nextStep));
  try {
    window.localStorage.setItem("eq14-admin-theme-step", String(safe));
  } catch {
    // Ignore storage write errors
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

function readStoredAutoCycle(): boolean {
  try {
    return window.localStorage.getItem("eq14-admin-theme-autocycle") !== "false";
  } catch {
    return true;
  }
}

function setStoredAutoCycle(enabled: boolean) {
  try {
    window.localStorage.setItem("eq14-admin-theme-autocycle", enabled ? "true" : "false");
  } catch {
    // Ignore storage write errors
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

function readStoredFixedMode(): FixedThemeMode {
  try {
    const val = window.localStorage.getItem("eq14-admin-theme-fixed");
    if (val === "pure-white" || val === "pure-black") return val;
  } catch {
    // Ignore storage read errors
  }
  return "dynamic";
}

function setStoredFixedMode(mode: FixedThemeMode) {
  try {
    window.localStorage.setItem("eq14-admin-theme-fixed", mode);
  } catch {
    // Ignore storage write errors
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

function readStoredHoldSec(): number {
  try {
    const raw = window.localStorage.getItem("eq14-admin-theme-hold");
    const parsed = raw ? Number.parseInt(raw, 10) : 10;
    return Number.isFinite(parsed) && parsed >= 2 && parsed <= 120 ? parsed : 10;
  } catch {
    return 10;
  }
}

function setStoredHoldSec(sec: number) {
  const safe = Math.max(2, Math.min(120, Math.round(sec) || 10));
  try {
    window.localStorage.setItem("eq14-admin-theme-hold", String(safe));
  } catch {
    // Ignore storage write errors
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

function readStoredFadeSec(): number {
  try {
    const raw = window.localStorage.getItem("eq14-admin-theme-fade");
    const parsed = raw ? Number.parseInt(raw, 10) : 5;
    return Number.isFinite(parsed) && parsed >= 1 && parsed <= 30 ? parsed : 5;
  } catch {
    return 5;
  }
}

function setStoredFadeSec(sec: number) {
  const safe = Math.max(1, Math.min(30, Math.round(sec) || 5));
  try {
    window.localStorage.setItem("eq14-admin-theme-fade", String(safe));
  } catch {
    // Ignore storage write errors
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

function readStoredSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem("eq14-admin-sidebar-collapsed") === "true";
  } catch {
    return false;
  }
}

function setStoredSidebarCollapsed(collapsed: boolean) {
  try {
    window.localStorage.setItem("eq14-admin-sidebar-collapsed", collapsed ? "true" : "false");
  } catch {
    // Ignore storage write errors
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const state = useAdminState();
  const isPrivilegedAdmin = userHasPermission(state.currentUser, "iam:manage");
  const { isSignedIn, signIn, signOut } = useAdminAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const darkTheme = useSyncExternalStore(subscribeThemeStore, readStoredDarkTheme, () => false);
  const themeStep = useSyncExternalStore(subscribeThemeStore, readStoredThemeStep, () => 0);
  const autoCycle = useSyncExternalStore(subscribeThemeStore, readStoredAutoCycle, () => true);
  const fixedMode = useSyncExternalStore(
    subscribeThemeStore,
    readStoredFixedMode,
    () => "dynamic" as FixedThemeMode
  );
  const holdSec = useSyncExternalStore(subscribeThemeStore, readStoredHoldSec, () => 10);
  const fadeSec = useSyncExternalStore(subscribeThemeStore, readStoredFadeSec, () => 5);
  const sidebarCollapsed = useSyncExternalStore(
    subscribeThemeStore,
    readStoredSidebarCollapsed,
    () => false
  );
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [exitingGate, setExitingGate] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const activeTheme = useMemo(
    () => buildThemeForStep(themeStep, darkTheme, fixedMode),
    [themeStep, darkTheme, fixedMode]
  );
  const themeLabel = activeTheme.label;
  const isCycleRunning = autoCycle && fixedMode === "dynamic";

  const handleLoginSuccess = (token: string) => {
    setExitingGate(true);
    signIn(token);
    window.setTimeout(() => {
      setExitingGate(false);
    }, 800);
  };

  useEffect(() => {
    if (!isSignedIn) return;
    void adminActions.refresh(true);

    let lastAutoRefreshAt = Date.now();
    const refreshIfStale = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastAutoRefreshAt < 8000) return;
      lastAutoRefreshAt = now;
      void adminActions.refresh(true);
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        lastAutoRefreshAt = Date.now();
        void adminActions.refresh(true);
      }
    }, 25_000);

    window.addEventListener("focus", refreshIfStale);
    document.addEventListener("visibilitychange", refreshIfStale);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshIfStale);
      document.removeEventListener("visibilitychange", refreshIfStale);
    };
  }, [isSignedIn]);

  // Track active admin time in the Google Sheet. A shared localStorage marker
  // prevents multiple open tabs from counting the same minutes twice.
  useEffect(() => {
    if (!isSignedIn) return;

    const activityKey = "eq14_admin_activity_v1";
    const tabKey = "eq14_admin_activity_tab_v1";
    let tabId = "";
    try {
      tabId = window.sessionStorage.getItem(tabKey) || "";
      if (!tabId) {
        tabId =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        window.sessionStorage.setItem(tabKey, tabId);
      }
    } catch {
      tabId = `tab-${Date.now()}`;
    }

    const tick = () => {
      const now = Date.now();
      let shared: { tabId?: string; at?: number } = {};
      try {
        shared = JSON.parse(window.localStorage.getItem(activityKey) || "{}");
      } catch {
        shared = {};
      }

      const writeMarker = () => {
        try {
          window.localStorage.setItem(
            activityKey,
            JSON.stringify({ tabId, at: now })
          );
        } catch {
          // Ignore private-mode storage errors.
        }
      };

      if (document.visibilityState !== "visible") {
        writeMarker();
        return;
      }
      if (!shared.at) {
        writeMarker();
        return;
      }
      if (
        shared.tabId &&
        shared.tabId !== tabId &&
        now - Number(shared.at || 0) < 45000
      ) {
        return;
      }

      const seconds = Math.max(
        1,
        Math.min(90, Math.round((now - Number(shared.at)) / 1000))
      );
      writeMarker();
      void adminActions.recordActivity(seconds, cleanPath);
    };

    const timer = window.setInterval(tick, 30000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [isSignedIn, cleanPath]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", activeTheme.isDarkSurface ? "dark" : "light");
    root.style.setProperty("--eq-theme-duration", `${fadeSec}s`);
    Object.entries(activeTheme.vars).forEach(([cssVar, val]) => {
      root.style.setProperty(cssVar, val);
    });
  }, [activeTheme, fadeSec]);

  useEffect(() => {
    if (!isSignedIn || !autoCycle || fixedMode !== "dynamic") return;
    let timerId = 0;

    const scheduleNext = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        const current = readStoredThemeStep();
        setStoredThemeStep(current + 1);
        scheduleNext((fadeSec + holdSec) * 1000);
      }, delayMs);
    };

    scheduleNext(holdSec * 1000);
    return () => window.clearTimeout(timerId);
  }, [isSignedIn, autoCycle, fixedMode, holdSec, fadeSec]);

  useEffect(() => {
    if (!themeMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(event.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setThemeMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onEscape);
    };
  }, [themeMenuOpen]);

  useEffect(() => {
    if (!profileOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onEscape);
    };
  }, [profileOpen]);

  if (!isSignedIn) {
    return <AdminAuthGate onSignIn={handleLoginSuccess} />;
  }

  const newTrainingCount = state.trainingInquiries.filter((i) => i.status === "New").length;
  const newMessagesCount = state.generalInquiries.filter((i) => i.status === "New").length;
  const newEventsCount = state.eventInquiries.filter((i) => i.status === "New").length;
  const pendingFacultyCount = state.resourceApplications.filter(
    (i) => i.status === "Pending Review"
  ).length;

  const allNavItems: NavItem[] = [
    { label: "Overview", href: "/", icon: LayoutDashboard, requiredPerm: "overview:view", group: "Operations" },
    { label: "Training Inquiries", href: "/inquiries", icon: Briefcase, badge: newTrainingCount, requiredPerm: "inquiries:read", group: "Operations" },
    { label: "Contact Messages", href: "/messages", icon: MessageSquare, badge: newMessagesCount, requiredPerm: "messages:read", group: "Operations" },
    { label: "Event Requests", href: "/events", icon: CalendarDays, badge: newEventsCount, requiredPerm: "events:read", group: "Operations" },
    { label: "Resource Network", href: "/faculty", icon: Users, badge: pendingFacultyCount, requiredPerm: "faculty:read", group: "Operations" },
    { label: "CRM", href: "/crm", icon: Contact2, badge: state.crmLeads.length, requiredPerm: "crm:read", group: "Operations" },
    { label: "Visitor Logs", href: "/visitors", icon: Activity, badge: state.visitorLogs.length, requiredPerm: "visitors:read", group: "Operations" },
    { label: "Docs & Publications", href: "/docs", icon: BookOpen, badge: state.docs.length, requiredPerm: "docs:read", group: "Publishing" },
    { label: "Full Site Builder", href: "/site-builder", icon: WandSparkles, requiredPerm: "content:read", group: "Publishing" },
    { label: "Site Content CMS", href: "/content", icon: Globe, requiredPerm: "content:read", group: "Publishing" },
    { label: "SEO, AEO & GEO", href: "/seo", icon: SearchCheck, requiredPerm: "seo:read", group: "Publishing" },
    { label: "Access & IAM", href: "/users", icon: KeyRound, badge: state.adminUsers.length, requiredPerm: "iam:manage", group: "System" },
    { label: "Email", href: "/email", icon: Mail, requiredPerm: "settings:write", group: "System" },
    { label: "Security & Settings", href: "/settings", icon: Shield, requiredPerm: "settings:read", group: "System" },
  ];

  const navItems = state.currentUser
    ? allNavItems.filter((item) => userHasPermission(state.currentUser, item.requiredPerm))
    : allNavItems;

  const groups: NavItem["group"][] = ["Operations", "Publishing", "System"].filter((g) =>
    navItems.some((item) => item.group === g)
  ) as NavItem["group"][];
  const activeItem = allNavItems.find((item) => item.href === cleanPath) ?? navItems[0] ?? allNavItems[0];

  const requiredForRoute = ROUTE_PERMISSIONS[cleanPath];
  const routeAllowed =
    !state.currentUser ||
    !requiredForRoute ||
    userHasPermission(state.currentUser, requiredForRoute);
  const firstAllowedHref = navItems[0]?.href ?? "/";
  const currentRoleLabel = state.currentUser
    ? ROLE_POLICY_META[state.currentUser.roleName]?.label || "Custom Policy"
    : "Admin Desk";

  const syncedTimeLabel = state.lastSyncedAt
    ? new Date(state.lastSyncedAt).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  const renderSidebarLinks = (onNavigate?: () => void, compact = false) => (
    <nav
      aria-label="Admin navigation"
      className={cn(
        "no-scrollbar flex-1 overflow-y-auto py-4",
        compact ? "space-y-2.5 px-2" : "space-y-5 px-3"
      )}
    >
      {groups.map((groupName, groupIdx) => (
        <div
          key={groupName}
          className={cn(
            compact && groupIdx > 0 && "border-t border-[var(--eq-rail-border)] pt-2.5"
          )}
        >
          {!compact && (
            <p className="adm-rail-group px-3 text-[10px] font-bold tracking-[0.16em] uppercase">
              {groupName}
            </p>
          )}
          <div className={cn(compact ? "space-y-1.5" : "mt-1.5 space-y-1")}>
            {navItems
              .filter((item) => item.group === groupName)
              .map((item) => {
                const Icon = item.icon;
                const active = cleanPath === item.href;
                if (compact) {
                  const badgeTitle =
                    typeof item.badge === "number" && item.badge > 0
                      ? `${item.label} (${item.badge})`
                      : item.label;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onNavigate}
                      title={badgeTitle}
                      aria-label={badgeTitle}
                      className={cn(
                        "group relative mx-auto flex h-11 w-11 items-center justify-center rounded-xl transition-colors",
                        active ? "adm-rail-link-active" : "adm-rail-link"
                      )}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full"
                          style={{
                            backgroundImage:
                              "linear-gradient(180deg, var(--eq-gold), var(--eq-accent))",
                          }}
                        />
                      )}
                      <Icon
                        aria-hidden="true"
                        className={cn(
                          "h-4.5 w-4.5 shrink-0 transition-colors",
                          active ? "text-[var(--eq-gold)]" : "opacity-80 group-hover:opacity-100"
                        )}
                      />
                      {typeof item.badge === "number" && item.badge > 0 && (
                        <span
                          className={cn(
                            "font-mono-num absolute -top-1 -right-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9.5px] font-bold shadow-xs",
                            active
                              ? fixedMode === "pure-white"
                                ? "bg-[#0F172A] text-white"
                                : "bg-[var(--eq-gold)] text-[#091224]"
                              : "adm-rail-badge"
                          )}
                        >
                          {item.badge > 99 ? "99+" : item.badge}
                        </span>
                      )}
                    </Link>
                  );
                }

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "group relative flex min-h-[44px] items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                      active ? "adm-rail-link-active" : "adm-rail-link"
                    )}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full"
                        style={{
                          backgroundImage:
                            "linear-gradient(180deg, var(--eq-gold), var(--eq-accent))",
                        }}
                      />
                    )}
                    <span className="flex items-center gap-2.5">
                      <Icon
                        aria-hidden="true"
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          active ? "text-[var(--eq-gold)]" : "opacity-75 group-hover:opacity-100"
                        )}
                      />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === "number" && item.badge > 0 && (
                      <span
                        className={cn(
                          "font-mono-num inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold",
                          active
                            ? fixedMode === "pure-white"
                              ? "bg-[#0F172A] text-white"
                              : "bg-[var(--eq-gold)] text-[#091224]"
                            : "adm-rail-badge"
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
          </div>
        </div>
      ))}
    </nav>
  );

  const renderSidebarFooter = (compact = false) => {
    if (compact) {
      return (
        <div className="shrink-0 space-y-2 border-t border-[var(--eq-rail-border)] p-2.5">
          <div
            title={`${state.currentUser?.fullName || "EQ14 Desk"} · ${currentRoleLabel} (${state.dbStatus === "connected" ? "API · Sheets" : "API Offline"})`}
            className="adm-rail-card relative mx-auto flex h-10 w-10 items-center justify-center rounded-xl border text-xs font-bold"
          >
            <span>
              {(state.currentUser?.fullName || "EQ")
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((s) => s[0]?.toUpperCase() || "")
                .join("") || "EQ"}
            </span>
            {isPrivilegedAdmin && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#091224]",
                  state.dbStatus === "connected"
                    ? "bg-emerald-500"
                    : state.dbStatus === "error"
                      ? "bg-amber-500"
                      : "bg-slate-400"
                )}
              />
            )}
          </div>
          <button
            type="button"
            onClick={signOut}
            title="Sign Out"
            aria-label="Sign Out"
            className="adm-rail-signout mx-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border transition-colors"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      );
    }

    return (
      <div className="shrink-0 border-t border-[var(--eq-rail-border)] p-4">
        <div className="adm-rail-card rounded-xl border p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold">
              {state.currentUser?.fullName || "EQ14 Desk"}
            </span>
            {isPrivilegedAdmin && (
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  state.dbStatus === "connected"
                    ? "bg-emerald-500/18 text-emerald-600 dark:text-emerald-300"
                    : state.dbStatus === "error"
                      ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                      : "bg-slate-500/20 opacity-80"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    state.dbStatus === "connected"
                      ? "bg-emerald-500"
                      : state.dbStatus === "error"
                        ? "bg-amber-500"
                        : "bg-slate-400"
                  )}
                />
                {state.dbStatus === "connected" ? "API · Sheets" : "API Offline"}
              </span>
            )}
          </div>
          <p className="mt-1 truncate text-[11px] font-semibold text-[var(--eq-gold)]">
            {currentRoleLabel}
          </p>
          <p className="mt-0.5 truncate text-[11px] opacity-70">
            {state.currentUser?.email || state.settings.contactEmail}
          </p>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="adm-rail-signout mt-3 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    );
  };

  return (
    <div className="adm-canvas flex min-h-screen flex-col lg:h-screen lg:overflow-hidden">
      {exitingGate && <AdminAuthGate exiting onSignIn={handleLoginSuccess} />}
      {/* Unified Top Header */}
      <header className="adm-header sticky top-0 z-30 flex h-18 shrink-0 items-center border-b">
        <div
          className={cn(
            "hidden h-full shrink-0 items-center overflow-hidden border-r border-[var(--eq-border)] transition-[width,padding] duration-200 ease-out lg:flex",
            sidebarCollapsed ? "w-18 justify-center px-0" : "w-68 justify-between pr-3 pl-5"
          )}
        >
          {sidebarCollapsed ? (
            <button
              type="button"
              aria-label="Open sidebar"
              title="Open sidebar"
              aria-expanded={false}
              onClick={() => setStoredSidebarCollapsed(false)}
              className="adm-surface-muted inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors hover:border-[var(--eq-accent)]"
            >
              <PanelLeftOpen className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
          ) : (
            <>
              <Link
                href="/"
                aria-label="EQ14 Admin Operations Home"
                className="flex items-center justify-start transition-opacity hover:opacity-90"
              >
                <Image
                  src="/logo.png"
                  alt="EQ14 — Empower. Evolve. Execute."
                  width={1536}
                  height={1024}
                  sizes="240px"
                  priority
                  className={cn(
                    "h-14 w-auto object-contain transition-[filter] duration-150",
                    activeTheme.isDarkSurface && "brightness-0 invert"
                  )}
                />
              </Link>
              <button
                type="button"
                aria-label="Hide sidebar"
                title="Hide sidebar"
                aria-expanded={true}
                onClick={() => setStoredSidebarCollapsed(true)}
                className="adm-surface-muted inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors hover:border-[var(--eq-accent)]"
              >
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 shrink-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
              className="adm-surface-muted inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            {sidebarCollapsed && (
              <Link href="/" className="hidden shrink-0 lg:inline-flex" aria-label="EQ14 Home">
                <Image
                  src="/logo.png"
                  alt="EQ14"
                  width={1536}
                  height={1024}
                  sizes="140px"
                  priority
                  className={cn(
                    "h-10 w-auto object-contain",
                    activeTheme.isDarkSurface && "brightness-0 invert"
                  )}
                />
              </Link>
            )}
            <Link href="/" className="shrink-0 lg:hidden" aria-label="EQ14 Home">
              <Image
                src="/logo.png"
                alt="EQ14"
                width={1536}
                height={1024}
                sizes="140px"
                priority
                className={cn(
                  "h-10 w-auto object-contain",
                  activeTheme.isDarkSurface && "brightness-0 invert"
                )}
              />
            </Link>
            <div className="hidden min-w-0 sm:block">
              <p className="adm-text-subtle text-[10.5px] font-semibold tracking-wider uppercase">
                {activeItem.group}
              </p>
              <h1 className="truncate text-base font-bold tracking-tight sm:text-lg">
                {activeItem.label}
              </h1>
            </div>
          </div>

          {/* Centered Inline Header Search Bar */}
          <div className="flex min-w-0 flex-1 justify-center px-1 sm:px-4">
            <HeaderSearchBar />
          </div>

          <div className="flex shrink-0 items-center gap-2">

            {/* Telemetry Chip — privileged admins only */}
            {isPrivilegedAdmin && (
              <span
                className={cn(
                  "hidden items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold xl:inline-flex",
                  state.dbStatus === "connected"
                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : state.dbStatus === "error"
                      ? "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                      : "border-[var(--eq-border)] bg-[var(--eq-surface-muted)] adm-text-muted"
                )}
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {state.dbStatus === "connected"
                    ? `Sheets · Synced${syncedTimeLabel ? ` ${syncedTimeLabel}` : ""}`
                    : state.dbStatus === "error"
                      ? "Sheets Stale"
                      : "Connecting..."}
                </span>
              </span>
            )}

            {/* Sync Button — privileged admins only */}
            {isPrivilegedAdmin && (
              <button
                type="button"
                onClick={() => void adminActions.refresh(true)}
                aria-label="Refresh Google Sheets data"
                className="adm-surface-muted adm-accent-border inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border transition-colors"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={cn(
                    "h-4 w-4",
                    state.dbStatus === "connecting" && "animate-spin"
                  )}
                />
              </button>
            )}
            {/* Theme & Appearance Picker (includes Light/Dark Mode + Colors) */}
            <div ref={themeMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setThemeMenuOpen((prev) => !prev)}
                aria-expanded={themeMenuOpen}
                aria-label="Theme and appearance settings"
                title="Theme, Light/Dark Mode & Colors"
                className={cn(
                  "adm-surface-muted adm-accent-border inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors",
                  themeMenuOpen && "border-[var(--eq-accent)] text-[var(--eq-accent)]"
                )}
              >
                <Palette className="h-4 w-4 text-[var(--eq-accent)]" aria-hidden="true" />
                <span className="hidden md:inline">Theme</span>
                {isCycleRunning && (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-[var(--eq-accent)]"
                  />
                )}
              </button>

              {themeMenuOpen && (
                <div
                  role="dialog"
                  aria-label="Theme Settings"
                  className="adm-card absolute top-full right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border p-3.5 shadow-2xl"
                >
                  {/* Header */}
                  <div className="flex items-center justify-between pb-3">
                    <div>
                      <p className="text-sm font-bold tracking-tight">Appearance</p>
                      <p className="adm-text-subtle text-[11px]">
                        Choose mode, colors &amp; timing
                      </p>
                    </div>
                  </div>

                  {/* Light / Dark Mode Switcher (inside popover only) */}
                  <fieldset
                    aria-label="Color mode"
                    className="adm-surface-muted grid grid-cols-2 gap-1 rounded-xl border p-1"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setStoredDarkTheme(false);
                        if (fixedMode === "pure-black") setStoredFixedMode("pure-white");
                      }}
                      aria-pressed={!activeTheme.isDarkSurface}
                      className={cn(
                        "inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors",
                        !activeTheme.isDarkSurface
                          ? "adm-pill-active"
                          : "adm-text-muted hover:text-[var(--eq-ink)]"
                      )}
                    >
                      <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Light Mode</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStoredDarkTheme(true);
                        if (fixedMode === "pure-white") setStoredFixedMode("pure-black");
                      }}
                      aria-pressed={activeTheme.isDarkSurface}
                      className={cn(
                        "inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors",
                        activeTheme.isDarkSurface
                          ? "adm-pill-active"
                          : "adm-text-muted hover:text-[var(--eq-ink)]"
                      )}
                    >
                      <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Dark Mode</span>
                    </button>
                  </fieldset>

                  {/* Current Active Color + Randomize */}
                  <div className="mt-3 flex items-center justify-between gap-2.5 rounded-xl border border-[var(--eq-border)] bg-[var(--eq-surface-muted)] p-2.5">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span className="flex shrink-0 items-center -space-x-1">
                        {activeTheme.swatches.map((colorHex, idx) => (
                          <span
                            key={`${idx}-${colorHex}`}
                            className="h-4 w-4 rounded-full border border-white/80 dark:border-slate-900"
                            style={{ backgroundColor: colorHex }}
                          />
                        ))}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold">{themeLabel}</p>
                        <p className="adm-text-subtle truncate text-[10.5px]">
                          Current Theme
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStoredFixedMode("dynamic");
                        const jump = 1 + Math.floor(Math.random() * 17);
                        setStoredThemeStep(themeStep + jump);
                      }}
                      className="adm-btn-primary inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold"
                    >
                      <Shuffle className="h-3 w-3" aria-hidden="true" />
                      <span>New Color</span>
                    </button>
                  </div>

                  {/* Auto Change Toggle & Custom Timing */}
                  <div className="mt-2.5 space-y-2.5 rounded-xl border border-[var(--eq-border)] bg-[var(--eq-surface-muted)] p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">Auto Color Change</p>
                        <p className="adm-text-subtle text-[10.5px]">
                          {isCycleRunning
                            ? `Holds ${holdSec}s · Fades ${fadeSec}s`
                            : fixedMode !== "dynamic"
                              ? "Locked to solid monochrome"
                              : "Paused"}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isCycleRunning}
                        aria-label="Toggle automatic smooth color rotation"
                        onClick={() => {
                          if (!isCycleRunning) {
                            setStoredFixedMode("dynamic");
                            setStoredAutoCycle(true);
                          } else {
                            setStoredAutoCycle(false);
                          }
                        }}
                        className={cn(
                          "inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors",
                          isCycleRunning
                            ? "bg-[var(--eq-accent)]"
                            : "bg-slate-300 dark:bg-slate-700"
                        )}
                      >
                        <span
                          className={cn(
                            "h-5 w-5 rounded-full bg-white transition-transform",
                            isCycleRunning ? "translate-x-5" : "translate-x-0"
                          )}
                        />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-t border-[var(--eq-border)] pt-2.5">
                      <label className="block">
                        <span className="adm-text-subtle block text-[10px] font-semibold uppercase">
                          Hold Time (sec)
                        </span>
                        <input
                          type="number"
                          min={2}
                          max={120}
                          value={holdSec}
                          onChange={(e) => setStoredHoldSec(Number(e.target.value))}
                          className="adm-card font-mono-num mt-1 h-8 w-full rounded-lg border px-2 text-xs font-semibold focus:border-[var(--eq-accent)] focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="adm-text-subtle block text-[10px] font-semibold uppercase">
                          Change Time (sec)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={fadeSec}
                          onChange={(e) => setStoredFadeSec(Number(e.target.value))}
                          className="adm-card font-mono-num mt-1 h-8 w-full rounded-lg border px-2 text-xs font-semibold focus:border-[var(--eq-accent)] focus:outline-none"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Quick Color Presets */}
                  <div className="mt-3">
                    <p className="adm-text-subtle mb-1.5 px-0.5 text-[10.5px] font-bold tracking-wider uppercase">
                      Presets
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {PRESET_ANCHORS.map((item) => {
                        const active =
                          item.mode === "dynamic"
                            ? fixedMode === "dynamic" && themeStep === item.seedStep
                            : fixedMode === item.mode;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setStoredFixedMode(item.mode);
                              if (item.mode === "dynamic") {
                                setStoredThemeStep(item.seedStep);
                              }
                            }}
                            className={cn(
                              "flex min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-left transition-colors",
                              active
                                ? "border-[var(--eq-accent)] bg-[var(--eq-accent-soft)]"
                                : "border-[var(--eq-border)] hover:border-[var(--eq-accent)]/50 hover:bg-[var(--eq-surface-muted)]"
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="flex shrink-0 items-center -space-x-1">
                                {item.swatches.map((hex) => (
                                  <span
                                    key={hex}
                                    className="h-3 w-3 rounded-full border border-slate-300 dark:border-slate-700"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </span>
                              <span className="truncate text-[11px] font-semibold">
                                {item.name}
                              </span>
                            </div>
                            {active && (
                              <Check
                                className="h-3.5 w-3.5 shrink-0 text-[var(--eq-accent)]"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <a
              href={process.env.NEXT_PUBLIC_PUBLIC_SITE_URL || "https://www.equation14.com"}
              target="_blank"
              rel="noopener noreferrer"
              className="adm-surface-muted adm-accent-border inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors"
            >
              <span className="hidden sm:inline">Live Site</span>
              <span className="sm:hidden">Site</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>

            {/* Profile Menu */}
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                aria-label="Profile and account"
                title="Profile & Account"
                className={cn(
                  "adm-surface-muted adm-accent-border inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border transition-colors",
                  profileOpen && "border-[var(--eq-accent)] text-[var(--eq-accent)]"
                )}
              >
                {state.currentUser?.avatarUrl ? (
                  <span className="h-full w-full overflow-hidden rounded-xl">
                    <UserAvatar
                      avatarUrl={state.currentUser.avatarUrl}
                      fullName={state.currentUser.fullName}
                    />
                  </span>
                ) : (
                  <Users className="h-5 w-5" aria-hidden="true" />
                )}
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="adm-card absolute top-full right-0 z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border p-2 shadow-2xl"
                >
                  <div className="adm-surface-muted mb-2 flex items-center gap-3 rounded-xl border p-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--eq-accent-soft)] text-sm font-bold text-[var(--eq-accent)]">
                      <UserAvatar
                        avatarUrl={state.currentUser?.avatarUrl}
                        fullName={state.currentUser?.fullName}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">
                        {state.currentUser?.fullName || "Administrator"}
                      </p>
                      <p className="adm-text-subtle truncate text-[10.5px]">
                        {state.currentUser?.email || state.settings.contactEmail}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] font-semibold text-[var(--eq-gold)]">
                        {currentRoleLabel}
                      </p>
                    </div>
                  </div>

                  <Link
                    href="/users/profile"
                    role="menuitem"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors hover:bg-[var(--eq-surface-muted)]"
                  >
                    <Users className="h-4 w-4 shrink-0 text-[var(--eq-accent)]" aria-hidden="true" />
                    <span>My Profile</span>
                  </Link>
                  <Link
                    href="/users/profile/edit#profile-photo"
                    role="menuitem"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors hover:bg-[var(--eq-surface-muted)]"
                  >
                    <ImagePlus
                      className="h-4 w-4 shrink-0 text-[var(--eq-accent)]"
                      aria-hidden="true"
                    />
                    <span>Add / Change Photo</span>
                  </Link>
                  <Link
                    href="/users/profile/edit"
                    role="menuitem"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors hover:bg-[var(--eq-surface-muted)]"
                  >
                    <Shield className="h-4 w-4 shrink-0 text-[var(--eq-accent)]" aria-hidden="true" />
                    <span>Edit Profile</span>
                  </Link>
                  {state.currentUser &&
                    userHasPermission(state.currentUser, "iam:manage") && (
                      <Link
                        href="/users"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors hover:bg-[var(--eq-surface-muted)]"
                      >
                        <KeyRound
                          className="h-4 w-4 shrink-0 text-[var(--eq-accent)]"
                          aria-hidden="true"
                        />
                        <span>Access &amp; IAM</span>
                      </Link>
                    )}
                  <div className="my-1.5 border-t border-[var(--eq-border)]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileOpen(false);
                      signOut();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-500/10"
                  >
                    <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Body Split: Independent Midnight Sidebar + Independent Scroll Workspace */}
      <div className="flex min-h-0 flex-1">
        {/* Midnight Command Rail (Expands to full sidebar or collapses to mini icon rail) */}
        <aside
          className={cn(
            "adm-rail hidden shrink-0 flex-col overflow-hidden border-r transition-[width] duration-200 ease-out lg:flex lg:h-full",
            sidebarCollapsed ? "w-18" : "w-68"
          )}
        >
          <div
            className={cn(
              "flex h-full shrink-0 flex-col overflow-hidden",
              sidebarCollapsed ? "w-18" : "w-68"
            )}
          >
            {renderSidebarLinks(undefined, sidebarCollapsed)}
            {renderSidebarFooter(sidebarCollapsed)}
          </div>
        </aside>

        {/* Mobile Slide-Over Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            />
            <aside className="adm-rail relative z-10 flex h-full w-72 flex-col border-r shadow-2xl">
              <div className="flex h-18 items-center justify-between border-b border-[var(--eq-rail-border)] px-4">
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center rounded-xl bg-white px-3 py-1 shadow-sm"
                >
                  <Image
                    src="/logo.png"
                    alt="EQ14"
                    width={1536}
                    height={1024}
                    sizes="160px"
                    className="h-11 w-auto object-contain"
                  />
                </Link>
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setMobileOpen(false)}
                  className="adm-rail-signout inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {renderSidebarLinks(() => setMobileOpen(false))}
              {renderSidebarFooter()}
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col lg:h-full lg:overflow-hidden">
          {isPrivilegedAdmin && state.dbStatus === "error" && state.dbError && (
            <div
              role="status"
              className="border-b border-amber-500/30 bg-amber-500/12 px-4 py-2.5 text-xs sm:px-6 lg:px-8"
            >
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>Google Sheets offline:</strong> {state.dbError}
                </span>
                <button
                  type="button"
                  onClick={() => void adminActions.refresh()}
                  className="cursor-pointer font-semibold underline"
                >
                  Retry connection
                </button>
              </div>
            </div>
          )}

          <main className="no-scrollbar min-h-0 flex-1 px-4 py-6 sm:px-6 lg:overflow-y-auto lg:px-8">
            {routeAllowed ? (
              children
            ) : (
              <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-rose-500/25 bg-[var(--eq-surface)] p-8 text-center shadow-sm">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600">
                  <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-lg font-bold">Restricted by IAM Policy</h2>
                <p className="adm-text-muted mt-2 text-xs leading-relaxed">
                  Your current role (<strong>{currentRoleLabel}</strong>) does not have permission (
                  <code className="font-mono-num">{requiredForRoute}</code>) to view{" "}
                  <strong>{activeItem.label}</strong>. Ask the Main Administrator to update your
                  IAM permissions.
                </p>
                {navItems.length > 0 && firstAllowedHref !== cleanPath && (
                  <Link
                    href={firstAllowedHref}
                    className="adm-btn-primary mt-5 inline-flex h-10 items-center justify-center rounded-xl px-5 text-xs font-semibold"
                  >
                    Go to Allowed Section
                  </Link>
                )}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
