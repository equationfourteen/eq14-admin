import React from "react";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  New: "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:bg-sky-500/18 dark:text-sky-300",
  Contacted: "bg-cyan-500/12 text-cyan-800 border-cyan-500/25 dark:bg-cyan-500/18 dark:text-cyan-300",
  Qualified: "bg-amber-500/12 text-amber-800 border-amber-500/30 dark:bg-amber-500/18 dark:text-amber-300",
  "Pending Review": "bg-amber-500/12 text-amber-800 border-amber-500/30 dark:bg-amber-500/18 dark:text-amber-300",
  "In Review": "bg-amber-500/12 text-amber-800 border-amber-500/30 dark:bg-amber-500/18 dark:text-amber-300",
  Scoping: "bg-amber-500/12 text-amber-800 border-amber-500/30 dark:bg-amber-500/18 dark:text-amber-300",
  Shortlisted: "bg-indigo-500/12 text-indigo-700 border-indigo-500/25 dark:bg-indigo-500/20 dark:text-indigo-300",
  "Proposal Sent": "bg-indigo-500/12 text-indigo-700 border-indigo-500/25 dark:bg-indigo-500/20 dark:text-indigo-300",
  "Venue Hold": "bg-indigo-500/12 text-indigo-700 border-indigo-500/25 dark:bg-indigo-500/20 dark:text-indigo-300",
  Interviewed: "bg-cyan-500/12 text-cyan-800 border-cyan-500/25 dark:bg-cyan-500/18 dark:text-cyan-300",
  Confirmed: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/18 dark:text-emerald-300",
  Converted: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/18 dark:text-emerald-300",
  Onboarded: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/18 dark:text-emerald-300",
  Active: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/18 dark:text-emerald-300",
  Published: "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/18 dark:text-emerald-300",
  Draft: "bg-slate-500/10 text-slate-600 border-slate-500/20 dark:bg-slate-500/20 dark:text-slate-300",
  Paused: "bg-orange-500/12 text-orange-800 border-orange-500/25 dark:bg-orange-500/18 dark:text-orange-300",
  Archived: "bg-slate-500/10 text-slate-500 border-slate-500/20 dark:bg-slate-500/18 dark:text-slate-400",
  Declined: "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:bg-rose-500/18 dark:text-rose-300",
  Lost: "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:bg-rose-500/18 dark:text-rose-300",
};

const DOT_COLORS: Record<string, string> = {
  New: "bg-sky-500",
  Contacted: "bg-cyan-500",
  Qualified: "bg-amber-500",
  "Pending Review": "bg-amber-500",
  "In Review": "bg-amber-500",
  Scoping: "bg-amber-500",
  Shortlisted: "bg-indigo-500",
  "Proposal Sent": "bg-indigo-500",
  "Venue Hold": "bg-indigo-500",
  Interviewed: "bg-cyan-500",
  Confirmed: "bg-emerald-500",
  Converted: "bg-emerald-500",
  Onboarded: "bg-emerald-500",
  Active: "bg-emerald-500",
  Published: "bg-emerald-500",
  Draft: "bg-slate-400",
  Paused: "bg-orange-500",
  Archived: "bg-slate-400",
  Declined: "bg-rose-500",
  Lost: "bg-rose-500",
};

interface StatusBadgeProps {
  status: string;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const style = STATUS_STYLES[status] ?? "bg-slate-500/10 text-slate-600 border-slate-500/20";
  const dot = DOT_COLORS[status] ?? "bg-slate-400";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap",
        style,
        className
      )}
    >
      <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", dot)} />
      <span>{status}</span>
    </span>
  );
}
