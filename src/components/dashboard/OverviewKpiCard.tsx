"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface OverviewKpiCardProps {
  label: string;
  value: string | number;
  sub: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Utility classes for the icon chip (background + text tone). */
  tint: string;
  /** Optional accent bar hex color. */
  accentHex?: string;
  /** Additional classes for layout control. */
  className?: string;
}

export function OverviewKpiCard({
  label,
  value,
  sub,
  href,
  icon: Icon,
  tint,
  accentHex = "#0369A1",
  className,
}: OverviewKpiCardProps) {
  return (
    <Link
      href={href}
      className={cn(
        "adm-card adm-card-interactive group relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-4 transition-all hover:-translate-y-0.5 hover:border-[var(--eq-accent)]/50",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px] opacity-80 transition-opacity group-hover:opacity-100"
        style={{ backgroundColor: accentHex }}
      />

      <div className="flex items-start justify-between gap-2">
        <p className="adm-text-muted text-[12.5px] font-semibold leading-5">{label}</p>
        <span
          className={cn(
            "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105",
            tint
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>

      <div className="mt-3">
        <p className="font-mono-num text-[28px] font-bold leading-none tracking-tight">
          {typeof value === "number" ? value.toLocaleString() : value}
        </p>
        <div className="mt-2 flex items-center justify-between gap-1">
          <p className="adm-text-subtle truncate text-[11.5px] font-medium">{sub}</p>
          <ArrowUpRight
            className="adm-text-subtle h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        </div>
      </div>
    </Link>
  );
}
