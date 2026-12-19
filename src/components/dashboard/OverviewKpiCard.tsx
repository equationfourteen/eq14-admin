"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface OverviewKpiCardProps {
  label: string;
  value: number;
  sub: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  /** CSS color used for the accent bar, sparkline and progress fill. */
  accent: string;
  /** Utility classes for the icon chip (background + text tone). */
  tint: string;
  /** Share of the total submissions, 0-100. */
  progressPct: number;
  /** Optional 7-day series; when provided a mini sparkline is rendered. */
  trend?: number[];
  /** Additional classes for layout control (e.g. flex sizing). */
  className?: string;
}

export function OverviewKpiCard({
  label,
  value,
  sub,
  href,
  icon: Icon,
  accent,
  tint,
  progressPct,
  trend,
  className,
}: OverviewKpiCardProps) {
  const clampedProgress = Math.max(0, Math.min(100, progressPct));
  const hasTrend = Boolean(trend && trend.length > 0);
  const maxTrend = hasTrend ? Math.max(...trend!, 1) : 1;
  const trendTotal = hasTrend ? trend!.reduce((sum, point) => sum + point, 0) : 0;

  return (
    <Link
      href={href}
      className={cn(
        "adm-card adm-card-interactive group relative flex min-h-[172px] flex-col overflow-hidden rounded-2xl border p-5 transition-transform hover:-translate-y-0.5",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px] opacity-90"
        style={{ backgroundImage: `linear-gradient(90deg, ${accent}, transparent 78%)` }}
      />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="adm-accent-text text-[10px] font-bold tracking-[0.14em] uppercase">
            {label}
          </p>
          <p className="font-mono-num mt-2.5 text-[33px] leading-none font-bold tracking-tight">
            {value}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
            tint
          )}
        >
          <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
        </span>
      </div>

      {hasTrend && (
        <div className="mt-4 flex items-end justify-between gap-3">
          <div className="flex h-8 flex-1 items-end gap-1" aria-hidden="true">
            {trend!.map((point, idx) => (
              <span
                key={idx}
                className="min-w-0 flex-1 rounded-t-sm transition-opacity"
                style={{
                  height: `${point > 0 ? Math.max((point / maxTrend) * 100, 16) : 8}%`,
                  backgroundColor: point > 0 ? accent : "var(--eq-border)",
                  opacity: point > 0 ? 0.45 + (idx / trend!.length) * 0.55 : 1,
                }}
              />
            ))}
          </div>
          <span
            className="font-mono-num adm-surface-muted shrink-0 rounded-full border px-2 py-1 text-[10px] font-bold"
            title="Total over the last 7 days"
          >
            {trendTotal} · 7d
          </span>
        </div>
      )}

      <div
        className={cn(
          "adm-surface-muted relative h-1.5 w-full overflow-hidden rounded-full border",
          hasTrend ? "mt-3" : "mt-auto"
        )}
        role="progressbar"
        aria-label={`${label} share of total submissions`}
        aria-valuenow={clampedProgress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${clampedProgress}%`, backgroundColor: accent }}
        />
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 text-xs">
        <span className="adm-text-subtle truncate font-medium">{sub}</span>
        <ArrowUpRight
          aria-hidden="true"
          className="adm-text-subtle h-4 w-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          style={{ color: "var(--eq-accent)" }}
        />
      </div>
    </Link>
  );
}
