"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, MessageSquare } from "lucide-react";
import { usePermission } from "@/lib/adminStore";
import { createEmptyWeek, toIstDateKey } from "@/lib/defaults";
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
  hex: string;
}> = [
  { key: "new", label: "New / Unread", color: "bg-[#0369A1]", hex: "#0369A1" },
  { key: "replied", label: "Replied", color: "bg-[#087F82]", hex: "#087F82" },
  { key: "archived", label: "Archived", color: "bg-amber-500", hex: "#D97706" },
];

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
      const bucket = byDate.get(toIstDateKey(message.createdAt));
      if (!bucket) continue;
      bucket[statusKeyOf(message.status)] += 1;
      bucket.total += 1;
    }
    return buckets;
  }, [messages]);

  const counts = useMemo(() => {
    let newCount = 0;
    let repliedCount = 0;
    let archivedCount = 0;
    for (const message of messages) {
      const s = statusKeyOf(message.status);
      if (s === "new") newCount += 1;
      else if (s === "replied") repliedCount += 1;
      else archivedCount += 1;
    }
    return { new: newCount, replied: repliedCount, archived: archivedCount };
  }, [messages]);

  if (!canReadMessages) return null;

  const total = messages.length;
  const safeIdx = Math.min(inspectedIdx, days.length - 1);
  const inspectedDay = days[safeIdx];
  const maxTotal = Math.max(...days.map((day) => day.total), 1);
  const weekTotal = days.reduce((sum, day) => sum + day.total, 0);
  const totalForPct = Math.max(total, 1);

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;
  const donutSegs =
    total > 0
      ? STATUS_META.map((m) => {
          const val = m.key === "new" ? counts.new : m.key === "replied" ? counts.replied : counts.archived;
          if (val <= 0) return null;
          const dash = (val / total) * circumference;
          const seg = { ...m, val, dash, offset: offsetAcc };
          offsetAcc += dash;
          return seg;
        }).filter((x): x is NonNullable<typeof x> => x !== null)
      : [];

  return (
    <section className="adm-card rounded-2xl border p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-500/12 text-[#087F82] dark:text-teal-300">
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold tracking-tight">Contact Messages</h2>
            <p className="adm-text-subtle text-xs">
              Last 7 days · {weekTotal} recent · {total} total
            </p>
          </div>
        </div>
        <Link
          href="/messages"
          className="adm-surface-muted inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold hover:border-[var(--eq-accent)] hover:text-[var(--eq-accent)]"
        >
          <span>Open inbox</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {STATUS_META.map((meta) => (
                <span key={meta.key} className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-full", meta.color)} />
                  <span className="adm-text-muted font-medium">{meta.label}</span>
                </span>
              ))}
            </div>
            {inspectedDay && (
              <div className="font-mono-num adm-text-muted text-xs">
                {inspectedDay.label} · <strong>{inspectedDay.total}</strong>
              </div>
            )}
          </div>

          <div className="mt-4 grid h-36 grid-cols-7 items-end gap-2.5 border-b border-[var(--eq-border)] pb-2 sm:gap-3">
            {days.map((day, idx) => {
              const heightPct =
                day.total > 0 ? Math.max(Math.round((day.total / maxTotal) * 100), 14) : 0;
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
                    "group flex h-full cursor-pointer flex-col items-center justify-end gap-1.5 rounded-md px-0.5 pt-1 transition-colors focus:outline-none",
                    isSelected ? "bg-slate-500/8" : "hover:bg-slate-500/5"
                  )}
                >
                  <span className="font-mono-num adm-text-muted shrink-0 text-[11px] font-semibold leading-none">
                    {day.total}
                  </span>
                  <div className="flex min-h-0 w-full flex-1 items-end justify-center">
                    {day.total > 0 ? (
                      <div
                        className="flex w-full max-w-[28px] flex-col overflow-hidden rounded-t-md"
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
                      <div className="h-1.5 w-full max-w-[28px] rounded-full bg-[var(--eq-border)]" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-2 grid grid-cols-7 gap-2.5 text-center text-xs sm:gap-3">
            {days.map((day, idx) => (
              <span
                key={day.dateKey}
                className={cn(
                  "adm-text-subtle",
                  idx === safeIdx && "font-semibold text-[var(--eq-fg)]"
                )}
              >
                {day.label}
              </span>
            ))}
          </div>
        </div>

        {/* Status Donut & Breakdown */}
        <div className="flex flex-col justify-between border-t border-[var(--eq-border)] pt-4 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
          <div className="flex items-center justify-center">
            <div className="relative h-28 w-28">
              <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
                <circle
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke="var(--eq-border)"
                  strokeWidth="13"
                />
                {donutSegs.map((seg) => (
                  <circle
                    key={seg.key}
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke={seg.hex}
                    strokeWidth="13"
                    strokeDasharray={`${seg.dash} ${circumference}`}
                    strokeDashoffset={-seg.offset}
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono-num text-xl font-bold leading-none">{total}</span>
                <span className="adm-text-subtle mt-0.5 text-[9.5px] font-semibold uppercase">
                  Inbox
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {STATUS_META.map((meta) => {
              const count =
                meta.key === "new" ? counts.new : meta.key === "replied" ? counts.replied : counts.archived;
              const pct = Math.round((count / totalForPct) * 100);
              return (
                <div key={meta.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{meta.label}</span>
                    <span className="font-mono-num font-bold">
                      {count}{" "}
                      <span className="adm-text-subtle font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="adm-surface-muted h-1.5 w-full overflow-hidden rounded-full">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(count > 0 ? 6 : 0, pct)}%`,
                        backgroundColor: meta.hex,
                      }}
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
