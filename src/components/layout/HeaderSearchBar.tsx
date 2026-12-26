"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Briefcase,
  CalendarDays,
  Contact2,
  Globe,
  KeyRound,
  LayoutDashboard,
  MessageSquare,
  Search,
  SearchCheck,
  Shield,
  Users,
  X,
} from "lucide-react";
import { useAdminState } from "@/lib/adminStore";
import { ROUTE_PERMISSIONS, userHasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const ROUTES = [
  { label: "Overview Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Training Inquiries", href: "/inquiries", icon: Briefcase },
  { label: "Contact Messages", href: "/messages", icon: MessageSquare },
  { label: "Event Requests", href: "/events", icon: CalendarDays },
  { label: "Resource Network", href: "/faculty", icon: Users },
  { label: "CRM (External Leads)", href: "/crm", icon: Contact2 },
  { label: "Visitor Logs", href: "/visitors", icon: Activity },
  { label: "Docs & Publications", href: "/docs", icon: BookOpen },
  { label: "Site Content CMS", href: "/content", icon: Globe },
  { label: "SEO, AEO & GEO", href: "/seo", icon: SearchCheck },
  { label: "Access & IAM", href: "/users", icon: KeyRound },
  { label: "Security & Settings", href: "/settings", icon: Shield },
];

interface SearchResultItem {
  key: string;
  kind: "page" | "record";
  title: string;
  subtitle: string;
  href: string;
  icon?: React.ComponentType<{ className?: string }>;
}

interface HeaderSearchBarProps {
  autoFocus?: boolean;
  onRequestClose?: () => void;
}

export function HeaderSearchBar({ autoFocus = false, onRequestClose }: HeaderSearchBarProps) {
  const router = useRouter();
  const state = useAdminState();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(autoFocus);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        setFocused(true);
      }
    };
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, []);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setFocused(false);
        onRequestClose?.();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [onRequestClose]);

  const can = (href: string) => {
    const perm = ROUTE_PERMISSIONS[href];
    return !state.currentUser || !perm || userHasPermission(state.currentUser, perm);
  };

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();

    const routeItems: SearchResultItem[] = ROUTES.filter(
      (r) => can(r.href) && (!q || r.label.toLowerCase().includes(q) || r.href.toLowerCase().includes(q))
    ).map((r) => ({
      key: `route:${r.href}`,
      kind: "page",
      title: r.label,
      subtitle: "Console Page",
      href: r.href,
      icon: r.icon,
    }));

    const recordItems: SearchResultItem[] = [
      ...(can("/inquiries")
        ? state.trainingInquiries.map((i) => ({
            key: `trn:${i.id}`,
            kind: "record" as const,
            title: `${i.company} · ${i.fullName}`,
            subtitle: `Training · ${i.id} · ${i.status}`,
            href: "/inquiries",
          }))
        : []),
      ...(can("/messages")
        ? state.generalInquiries.map((i) => ({
            key: `msg:${i.id}`,
            kind: "record" as const,
            title: `${i.fullName} · ${i.phone}`,
            subtitle: `Contact · ${i.id} · ${i.status}`,
            href: "/messages",
          }))
        : []),
      ...(can("/events")
        ? state.eventInquiries.map((i) => ({
            key: `evt:${i.id}`,
            kind: "record" as const,
            title: `${i.company} · ${i.eventType}`,
            subtitle: `Event · ${i.id} · ${i.status}`,
            href: "/events",
          }))
        : []),
      ...(can("/faculty")
        ? state.resourceApplications.map((i) => ({
            key: `fac:${i.id}`,
            kind: "record" as const,
            title: `${i.fullName} · ${i.expertise}`,
            subtitle: `Faculty · ${i.id} · ${i.status}`,
            href: "/faculty",
          }))
        : []),
      ...(can("/crm")
        ? state.crmLeads.map((c) => ({
            key: `crm:${c.id}`,
            kind: "record" as const,
            title: `${c.fullName}${c.company ? ` · ${c.company}` : ""}`,
            subtitle: `CRM · ${c.id} · ${c.status}${c.createdByName ? ` · by ${c.createdByName}` : ""}`,
            href: "/crm",
          }))
        : []),
      ...(can("/visitors")
        ? state.visitorLogs.map((v) => ({
            key: `vis:${v.sessionId}`,
            kind: "record" as const,
            title: v.leadName ? `${v.leadName} (${v.ipAddress})` : v.ipAddress,
            subtitle: `Visitor · ${v.deviceType} · ${v.lastPage}`,
            href: "/visitors",
          }))
        : []),
      ...(can("/docs")
        ? state.docs.map((d) => ({
            key: `doc:${d.id}`,
            kind: "record" as const,
            title: d.title,
            subtitle: `${d.category} · ${d.status} · ${d.publishedDate}`,
            href: "/docs",
          }))
        : []),
      ...(can("/users")
        ? state.adminUsers.map((u) => ({
            key: `usr:${u.id}`,
            kind: "record" as const,
            title: `${u.fullName} · ${u.email}`,
            subtitle: `IAM User · ${u.roleName}`,
            href: "/users",
          }))
        : []),
    ]
      .filter(
        (r) =>
          !q ||
          r.title.toLowerCase().includes(q) ||
          r.subtitle.toLowerCase().includes(q)
      )
      .slice(0, 6);

    if (!q) return routeItems.slice(0, 6);
    return [...recordItems, ...routeItems].slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, state]);

  const showDropdown = focused && (query.trim().length > 0 || results.length > 0);
  const clampedIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : 0;

  const proceedToResult = (href: string) => {
    setFocused(false);
    setQuery("");
    onRequestClose?.();
    router.push(href);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setFocused(false);
      inputRef.current?.blur();
      onRequestClose?.();
      return;
    }
    if (event.key === "ArrowDown" && results.length > 0) {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
      return;
    }
    if (event.key === "ArrowUp" && results.length > 0) {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      return;
    }
    if (event.key === "Enter" && results[clampedIndex]) {
      event.preventDefault();
      proceedToResult(results[clampedIndex].href);
    }
  };

  return (
    <div
      ref={containerRef}
      className={cn("relative w-full max-w-md", onRequestClose && "adm-search-pop")}
    >
      <div
        className={cn(
          "adm-surface-muted flex h-10 items-center gap-2 rounded-xl border px-3 transition-colors",
          focused
            ? "border-[var(--eq-accent)] ring-2 ring-[var(--eq-accent-ring)]"
            : "hover:border-[var(--eq-accent)]/60"
        )}
      >
        <Search className="adm-text-subtle h-4 w-4 shrink-0" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          autoFocus={autoFocus}
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls="header-search-results"
          aria-label="Search pages, inquiries, visitors, or IAM users"
          value={query}
          onFocus={() => {
            setFocused(true);
            setActiveIndex(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setFocused(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search pages, leads, visitors, users..."
          className="w-full bg-transparent text-xs font-medium outline-none focus:outline-none focus-visible:!outline-none sm:text-sm"
        />

        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="adm-text-subtle inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-slate-500/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : (
          <kbd className="adm-text-subtle hidden shrink-0 rounded border border-[var(--eq-border)] px-1.5 py-0.5 text-[10px] font-semibold md:inline">
            Ctrl K
          </kbd>
        )}

        {onRequestClose ? (
          <button
            type="button"
            onClick={onRequestClose}
            aria-label="Close search"
            className="adm-text-subtle inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-slate-500/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {showDropdown && (
        <div
          id="header-search-results"
          role="listbox"
          className="adm-card no-scrollbar absolute top-full right-0 left-0 z-50 mt-2 max-h-80 overflow-y-auto rounded-2xl border p-2 shadow-2xl"
        >
          {results.length === 0 ? (
            <p className="adm-text-subtle px-3 py-5 text-center text-xs">
              No matching pages or Google Sheets records found for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <div className="space-y-0.5">
              <p className="adm-text-subtle px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase">
                {query.trim()
                  ? `Search Results (${results.length})`
                  : "Quick Jump"}
              </p>
              {results.map((item, idx) => {
                const Icon = item.icon;
                const isSelected = idx === clampedIndex;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => proceedToResult(item.href)}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors",
                      isSelected
                        ? "bg-[var(--eq-accent-soft)] text-[var(--eq-accent)]"
                        : "hover:bg-[var(--eq-surface-muted)]"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{item.title}</p>
                        <p className="adm-text-subtle truncate text-[11px]">{item.subtitle}</p>
                      </div>
                    </div>
                    <span className="adm-accent-text inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold">
                      <span>Open</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
