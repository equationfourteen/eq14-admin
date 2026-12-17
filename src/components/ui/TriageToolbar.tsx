"use client";

import React from "react";
import { Download, Search } from "lucide-react";
import { cn } from "@/lib/utils";

interface TriageToolbarProps {
  query: string;
  onQueryChange: (value: string) => void;
  searchPlaceholder: string;
  statuses: readonly string[];
  activeStatus: string;
  onStatusChange: (status: string) => void;
  resultCount: number;
  onExport: () => void;
}

export function TriageToolbar({
  query,
  onQueryChange,
  searchPlaceholder,
  statuses,
  activeStatus,
  onStatusChange,
  resultCount,
  onExport,
}: TriageToolbarProps) {
  return (
    <div className="space-y-4">
      <div className="adm-card flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search
            aria-hidden="true"
            className="adm-text-subtle pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="adm-surface-muted h-11 w-full rounded-xl border pr-3 pl-10 text-sm transition-colors focus:border-[var(--eq-accent)] focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={onExport}
          className="adm-surface-muted inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-colors hover:border-[var(--eq-accent)] hover:text-[var(--eq-accent)]"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Export CSV ({resultCount})</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {["All", ...statuses].map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => onStatusChange(status)}
            aria-pressed={activeStatus === status}
            className={cn(
              "min-h-[38px] cursor-pointer rounded-xl border px-3.5 text-xs font-semibold transition-all",
              activeStatus === status
                ? "adm-pill-active"
                : "adm-card adm-text-muted hover:border-[var(--eq-accent)]"
            )}
          >
            {status}
          </button>
        ))}
      </div>
    </div>
  );
}
