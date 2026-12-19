"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { usePermission } from "@/lib/adminStore";
import { createEmptyWeek } from "@/lib/defaults";
import type { GeneralInquiryRecord } from "@/types/admin";
import { cn } from "@/lib/utils";

type StatusKey = "new" | "replied" | "archived";

interface DayBucket {
  dateKey: string;
  label: string;
  new: number;
  replied: number;
  archived: number;
  total: number;
}

const STATUS_META: Array<{
  key: StatusKey;
  label: string;
  color: string;
  text: string;
}> = [
  {
    key: "new",
    label: "New",
    color: "bg-[#0369A1]",
    text: "text-[#0369A1]",
  },
  {
    key: "replied",
    label: "Replied",
    color: "bg-[#087F82]",
    text: "text-[#087F82]",
  },
  {
    key: "archived",
    label: "Archived",
    color: "bg-amber-400",
    text: "text-amber-600",
  },
];

function dateKeyOf(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function statusKeyOf(status: GeneralInquiryRecord["status"]): StatusKey {
  if (status === "Replied") return "replied";
  if (status === "Archived") return "archived";
  return "new";
}

export function ContactMessagesChart({ messages }: { messages: GeneralInquiryRecord[] }) {
  const canReadMessages = usePermission("messages:read");
  const [inspectedIdx, setInspectedIdx] = useState(6);

  const days = useMemo<DayBucket[]>(() => {
    const buckets: DayBucket[] = createEmptyWeek().map(({ dateKey, label }) => ({
      dateKey,
      label,
      new: 0,
      replied: 0,
      archived: 0,
      total: 0,
    }));
    const byDate = new Map(buckets.map((bucket) => [bucket.dateKey, bucket]));

    for (const message of messages) {
      const bucket = byDate.get(dateKeyOf(message.createdAt));
      if (!bucket) continue;
      bucket[statusKeyOf(message.status)] += 1;
      bucket.total += 1;
    }
    return buckets;
  }, [messages]);

  const totals = useMemo(() => {
    const counts: Record<StatusKey, number> = { new: 0, replied: 0, archived: 0 };
    for (const message of messages) counts[statusKeyOf(message.status)] += 1;
    return { counts, total: messages.length };
  }, [messages]);

  if (!canReadMessages) return null;

  const safeIdx = Math.min(inspectedIdx, days.length - 1);
  const inspectedDay = days[safeIdx];
  const maxTotal = Math.max(...days.map((day) => day.total), 1);
  const weekTotal = days.reduce((sum, day) => sum + day.total, 0);
  const totalForPct = Math.max(totals.total, 1);

  return (
    <section className="adm-card rounded-2xl border p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">Contact messages</h2>
          <p className="adm-text-subtle mt-0.5 text-xs">
            Last 7 days · {weekTotal} messages
          </p>
        </div>
        <Link
          href="/messages"
          className="adm-text-subtle inline-flex items-center gap-1 text-xs font-medium hover:text-[var(--eq-accent)]"
        >
          <span>View messages</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              {STATUS_META.map((meta) => (
                <span key={meta.key} className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-xs", meta.color)} />
                  <span className="adm-text-muted">{meta.label}</span>
                </span>
              ))}
            </div>
            {inspectedDay && (
              <div className="font-mono-num adm-text-muted text-xs">
                {inspectedDay.label}, {inspectedDay.dateKey} · {inspectedDay.total} total
              </div>
            )}
          </div>

          <div className="mt-5 grid h-44 grid-cols-7 items-end gap-3 border-b border-[var(--eq-border)] pb-2 sm:gap-4">
            {days.map((day, idx) => {
              const heightPct = day.total > 0 ? Math.max(Math.round((day.total / maxTotal) * 100), 10) : 0;
              const isSelected = idx === safeIdx;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onMouseEnter={() => setInspectedIdx(idx)}
                  onFocus={() => setInspectedIdx(idx)}
                  onClick={() => setInspectedIdx(idx)}
                  aria-label={`${day.dateKey} (${day.label}): ${day.new} new, ${day.replied} replied, ${day.archived} archived`}
                  className={cn(
                    "group flex h-full cursor-pointer flex-col items-center justify-end gap-2 rounded-md px-0.5 pt-1 transition-colors focus:outline-none",
                    isSelected ? "bg-slate-500/5" : "hover:bg-slate-500/5"
                  )}
                >
                  <span className="font-mono-num adm-text-muted text-[11px]">{day.total}</span>
                  {day.total > 0 ? (
                    <div
                      className="flex w-full max-w-[34px] flex-col overflow-hidden rounded-t-[4px]"
                      style={{ height: `${heightPct}%` }}
                    >
                      {STATUS_META.map((meta) =>
                        day[meta.key] > 0 ? (
                          <div
                            key={meta.key}
                            className={meta.color}
                            style={{ height: `${(day[meta.key] / day.total) * 100}%` }}
                          />
                        ) : null
                      )}
                    </div>
                  ) : (
                    <div className="h-1 w-full max-w-[34px] rounded-full bg-[var(--eq-border)]" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-2 grid grid-cols-7 gap-3 text-center text-xs sm:gap-4">
            {days.map((day, idx) => (
              <span
                key={day.dateKey}
                className={cn(
                  "adm-text-subtle",
                  idx === safeIdx && "font-medium text-[var(--eq-ink)]"
                )}
              >
                {day.label}
              </span>
            ))}
          </div>
        </div>

        <div className="border-t border-[var(--eq-border)] pt-4 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium">By status</h3>
            <span className="font-mono-num adm-text-muted text-xs">{totals.total} total</span>
          </div>

          <div className="mt-5 space-y-4">
            {STATUS_META.map((meta) => {
              const count = totals.counts[meta.key];
              const pct = Math.round((count / totalForPct) * 100);
              return (
                <div key={meta.key}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="adm-text-muted">{meta.label}</span>
                    <span className="font-mono-num font-medium">
                      {count} <span className="adm-text-subtle font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="adm-surface-muted mt-2 h-2 w-full overflow-hidden rounded-full">
                    <div
                      className={cn("h-full rounded-full", meta.color)}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
