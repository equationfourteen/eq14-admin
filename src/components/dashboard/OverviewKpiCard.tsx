"use client";

import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface OverviewKpiCardProps {
  label: string;
  value: number;
  sub: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Utility classes for the icon chip (background + text tone). */
  tint: string;
  /** Additional classes for layout control (e.g. flex sizing). */
  className?: string;
}

export function OverviewKpiCard({
  label,
  value,
  sub,
  href,
  icon: Icon,
  tint,
  className,
}: OverviewKpiCardProps) {
  return (
    <Link
      href={href}
      className={cn(
        "adm-card adm-card-interactive group flex min-w-0 flex-col rounded-xl border p-4 transition-colors",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="adm-text-muted text-[13px] font-medium leading-5">{label}</p>
        <span
          className={cn(
            "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
            tint
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>

      <p className="font-mono-num mt-3 text-[28px] leading-none font-semibold tracking-tight">
        {value}
      </p>

      <p className="adm-text-subtle mt-2 text-xs leading-5">{sub}</p>
    </Link>
  );
}
