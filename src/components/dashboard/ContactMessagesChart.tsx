"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Inbox, MessageSquare } from "lucide-react";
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
  const replyRate = totals.total > 0
    ? Math.round(((totals.counts.replied + totals.counts.archived) / totals.total) * 100)
    : 0;

  return (
    <section className="adm-card relative overflow-hidden rounded-2xl border p-5 sm:p-6">
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{
          backgroundImage:
            "linear-gradient(90deg, #0369A1, #087F82, #FFCA20)",
        }}
      />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="adm-surface-muted inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border">
            <MessageSquare className="adm-accent-text h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <div>
            <p className="adm-accent-text text-[10px] font-bold tracking-[0.14em] uppercase">
              Contact Desk
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold tracking-tight">Messages Overview</h2>
              <span className="font-mono-num adm-surface-muted rounded-full border px-2 py-0.5 text-[11px] font-bold">
                {weekTotal} / 7d
              </span>
            </div>
            <p className="adm-text-subtle mt-0.5 text-xs">
              Website contact submissions by day and response status
            </p>
          </div>
        </div>
        <Link
          href="/messages"
          className="adm-surface-muted adm-accent-border inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors hover:text-[var(--eq-accent)]"
        >
          <span>Open inbox</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 7-day stacked bars */}
        <div className="lg:col-span-7">
          <div className="adm-surface-muted flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2">
            <div className="flex flex-wrap items-center gap-3.5 text-[11px] font-semibold">
              {STATUS_META.map((meta) => (
                <span key={meta.key} className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-xs", meta.color)} />
                  {meta.label}
                </span>
              ))}
            </div>
            {inspectedDay && (
              <div className="font-mono-num adm-text-muted text-[11px]">
                <strong className="text-[var(--eq-ink)]">{inspectedDay.label}</strong> ·{" "}
                <span className="font-bold text-[var(--eq-accent)]">{inspectedDay.total}</span>
              </div>
            )}
          </div>

          <div className="relative mt-4 h-40">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between"
            >
              {[0, 1, 2].map((line) => (
                <span key={line} className="border-t border-dashed border-[var(--eq-border)]" />
              ))}
            </div>
            <div className="absolute inset-x-0 bottom-0 grid h-[calc(100%-1.5rem)] grid-cols-7 items-end gap-2 sm:gap-3">
              {days.map((day, idx) => {
                const heightPct = day.total > 0 ? Math.max(Math.round((day.total / maxTotal) * 100), 14) : 0;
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
                      "group relative flex h-full cursor-pointer flex-col items-center justify-end gap-1.5 rounded-lg px-1 py-1 transition-colors focus:outline-none",
                      isSelected ? "bg-sky-500/8" : "hover:bg-slate-500/5"
                    )}
                  >
                    <span
                      className={cn(
                        "font-mono-num text-[11px] font-bold",
                        isSelected ? "text-[var(--eq-accent)]" : "adm-text-muted"
                      )}
                    >
                      {day.total}
                    </span>
                    {day.total > 0 ? (
                      <div
                        className="flex w-full max-w-[38px] flex-col overflow-hidden rounded-t-md shadow-xs ring-1 ring-[var(--eq-border)]"
                        style={{ height: `${heightPct}%` }}
                      >
                        {STATUS_META.map((meta) =>
                          day[meta.key] > 0 ? (
                            <div
                              key={meta.key}
                              className={cn(meta.color, "transition-[height] duration-300")}
                              style={{ height: `${(day[meta.key] / day.total) * 100}%` }}
                            />
                          ) : null
                        )}
                      </div>
                    ) : (
                      <div className="h-1.5 w-full max-w-[38px] rounded-full bg-[var(--eq-border)]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="mt-2 grid grid-cols-7 gap-2 text-center text-[11px] font-semibold sm:gap-3">
            {days.map((day, idx) => (
              <span
                key={day.dateKey}
                className={cn(
                  "adm-text-subtle",
                  idx === safeIdx && "font-bold text-[var(--eq-accent)]"
                )}
              >
                {day.label}
              </span>
            ))}
          </div>
        </div>

        {/* Status breakdown */}
        <div className="border-t border-[var(--eq-border)] pt-4 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="adm-text-subtle flex items-center gap-2 text-[10px] font-bold tracking-[0.14em] uppercase">
              <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
              Response Status
            </h3>
            <span className="font-mono-num adm-text-muted text-[11px]">{totals.total} total</span>
          </div>

          <div className="adm-surface-muted mt-3 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5">
            <span className="adm-text-subtle text-[11px] font-semibold">Handled rate</span>
            <span className="font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-300">
              {replyRate}%
            </span>
          </div>

          <div className="mt-4 space-y-4">
            {STATUS_META.map((meta) => {
              const count = totals.counts[meta.key];
              const pct = Math.round((count / totalForPct) * 100);
              return (
                <div key={meta.key}>
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className={cn("flex items-center gap-2", meta.text)}>
                      <span aria-hidden="true" className={cn("h-2 w-2 rounded-xs", meta.color)} />
                      {meta.label}
                    </span>
                    <span className="font-mono-num">
                      {count} <span className="adm-text-subtle font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="adm-surface-muted mt-1.5 h-2 w-full overflow-hidden rounded-full border">
                    <div
                      className={cn("h-full rounded-full transition-[width] duration-500", meta.color)}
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
