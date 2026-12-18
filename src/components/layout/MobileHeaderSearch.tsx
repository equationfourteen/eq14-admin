"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Briefcase,
  CalendarDays,
  Globe,
  KeyRound,
  Layers,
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
  { label: "Visitor Logs", href: "/visitors", icon: Activity },
  { label: "Programs & Canvases", href: "/catalog", icon: Layers },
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

export function MobileHeaderSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const state = useAdminState();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const closeSearch = useCallback(() => {
    onOpenChange(false);
    setQuery("");
    setActiveIndex(0);
  }, [onOpenChange]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(true);
      }
      if (event.key === "Escape" && open) {
        event.preventDefault();
        closeSearch();
      }
    };
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, [open, onOpenChange, closeSearch]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        closeSearch();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open, closeSearch]);

  const can = (href: string) => {
    const perm = ROUTE_PERMISSIONS[href];
    return !state.currentUser || !perm || userHasPermission(state.currentUser, perm);
  };

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();

    const routeItems: SearchResultItem[] = ROUTES.filter(
      (r) =>
        can(r.href) &&
        (!q || r.label.toLowerCase().includes(q) || r.href.toLowerCase().includes(q))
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
      ...(can("/visitors")
        ? state.visitorLogs.map((v) => ({
            key: `vis:${v.sessionId}`,
            kind: "record" as const,
            title: v.leadName ? `${v.leadName} (${v.ipAddress})` : v.ipAddress,
            subtitle: `Visitor · ${v.deviceType} · ${v.lastPage}`,
            href: "/visitors",
          }))
        : []),
      ...(can("/catalog")
        ? state.catalog.map((c) => ({
            key: `cat:${c.id}`,
            kind: "record" as const,
            title: c.title,
            subtitle: `${c.division} · ${c.status}`,
            href: "/catalog",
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
      .slice(0, 8);

    if (!q) return routeItems.slice(0, 6);
    return [...routeItems, ...recordItems].slice(0, 10);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, state]);

  const clampedIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : 0;

  const proceedToResult = (href: string) => {
    closeSearch();
    router.push(href);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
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

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        aria-label="Open search"
        title="Search (Ctrl+K)"
        className="adm-surface-muted adm-accent-border inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border transition-colors hover:border-[var(--eq-accent)]/60 sm:h-11 sm:w-11"
      >
        <Search className="h-5 w-5 text-[var(--eq-accent)]" aria-hidden="true" />
      </button>
    );
  }

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="adm-search-pop">
        <div className="flex h-11 w-full items-center gap-3 rounded-xl border border-[var(--eq-accent)] bg-[var(--eq-surface)] px-3 shadow-sm sm:h-12">
          <Search className="h-5 w-5 shrink-0 text-[var(--eq-accent)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="header-search-results"
            aria-label="Search pages, inquiries, visitors, or IAM users"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search pages, leads, messages, visitors, users..."
            className="min-w-0 flex-1 bg-transparent text-sm font-medium text-[var(--eq-ink)] outline-none placeholder:text-[var(--eq-ink-subtle)] focus:outline-none sm:text-base"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="adm-text-subtle inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-slate-500/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={closeSearch}
            aria-label="Close search"
            className="adm-text-subtle inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-1 text-[11px] font-semibold transition-colors hover:text-[var(--eq-ink)]"
          >
            <span className="hidden sm:inline">Esc</span>
            <X className="h-5 w-5 sm:hidden" aria-hidden="true" />
          </button>
        </div>

        <div
          id="header-search-results"
          role="listbox"
          aria-label="Search results"
          className="adm-card no-scrollbar absolute top-full right-0 left-0 z-[60] mt-2 max-h-[min(24rem,60vh)] overflow-y-auto rounded-2xl border p-2 shadow-2xl"
        >
          {results.length === 0 ? (
            <div className="px-3 py-6 text-center">
              <p className="adm-text-subtle text-xs font-semibold">
                No results for &ldquo;{query}&rdquo;
              </p>
              <p className="adm-text-subtle mt-1 text-[11px]">
                Try a page name, inquiry ID, person, visitor IP, or user email.
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              <p className="adm-text-subtle px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase">
                {query.trim() ? `Results (${results.length})` : "Quick Jump"}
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
                    onMouseDown={(e) => {
                      // prevent input blur before click navigation on some browsers
                      e.preventDefault();
                    }}
                    onClick={() => proceedToResult(item.href)}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                      isSelected
                        ? "bg-[var(--eq-accent-soft)] text-[var(--eq-accent)]"
                        : "hover:bg-[var(--eq-surface-muted)]"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                        isSelected
                          ? "border-[var(--eq-accent)]/20 bg-white/60 dark:bg-black/10"
                          : "border-[var(--eq-border)] bg-[var(--eq-surface-muted)]"
                      )}
                    >
                      {Icon ? (
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Search className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold">{item.title}</p>
                      <p
                        className={cn(
                          "truncate text-[11px]",
                          isSelected ? "text-[var(--eq-accent)]/80" : "adm-text-subtle"
                        )}
                      >
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          <p className="adm-text-subtle border-t border-[var(--eq-border)] px-2.5 pt-2 mt-1 text-[10px]">
            Type to filter · ↑ ↓ to move · Enter to open · Esc to close
          </p>
        </div>
      </div>
    </div>
  );
}
