"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Globe,
  Inbox,
  Layers,
  MessageSquare,
  Plus,
  Users,
} from "lucide-react";
import { useAdminState, usePermission } from "@/lib/adminStore";
import { createEmptyWeek } from "@/lib/defaults";
import { formatShortDate } from "@/lib/utils";
import { OverviewCharts } from "@/components/dashboard/OverviewCharts";
import { ContactMessagesChart } from "@/components/dashboard/ContactMessagesChart";
import { OverviewKpiCard } from "@/components/dashboard/OverviewKpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

function messageTrend(messages: { createdAt: string }[]): number[] {
  const buckets = createEmptyWeek();
  const counts = new Map(buckets.map((bucket) => [bucket.dateKey, 0]));
  for (const message of messages) {
    const date = new Date(message.createdAt);
    if (Number.isNaN(date.getTime())) continue;
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const key = `${yyyy}-${mm}-${dd}`;
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return buckets.map((bucket) => counts.get(bucket.dateKey) ?? 0);
}

export default function AdminOverviewPage() {
  const state = useAdminState();
  const canViewOverview = usePermission("overview:view");
  const canReadInquiries = usePermission("inquiries:read");
  const canReadMessages = usePermission("messages:read");
  const canReadEvents = usePermission("events:read");
  const canReadFaculty = usePermission("faculty:read");
  const canReadCatalog = usePermission("catalog:read");
  const canWriteCatalog = usePermission("catalog:write");
  const canWriteContent = usePermission("content:write");
  const canReadSettings = usePermission("settings:read");
  const canManageIam = usePermission("iam:manage");
  const canViewAudit = canViewOverview || canManageIam;

  const trainingInquiries = canReadInquiries ? state.trainingInquiries : [];
  const generalInquiries = canReadMessages ? state.generalInquiries : [];
  const eventInquiries = canReadEvents ? state.eventInquiries : [];
  const resourceApplications = canReadFaculty ? state.resourceApplications : [];
  const catalog = canReadCatalog ? state.catalog : [];

  const newTraining = trainingInquiries.filter((i) => i.status === "New").length;
  const newMessages = generalInquiries.filter((i) => i.status === "New").length;
  const openEvents = eventInquiries.filter(
    (i) => i.status !== "Confirmed" && i.status !== "Archived"
  ).length;
  const pendingFaculty = resourceApplications.filter(
    (i) => i.status === "Pending Review"
  ).length;
  const activeOfferings = catalog.filter((i) => i.status === "Active").length;

  const totalSubmissions =
    trainingInquiries.length +
    generalInquiries.length +
    eventInquiries.length +
    resourceApplications.length;

  const trendDays = state.weeklyVelocity.length > 0 ? state.weeklyVelocity : createEmptyWeek();
  const messageTrendDays = messageTrend(generalInquiries);
  const shareOf = (count: number) =>
    Math.min(Math.round((count / Math.max(totalSubmissions, 1)) * 100), 100);

  const kpis = [
    ...(canReadInquiries
      ? [
          {
            key: "training",
            label: "Training Inquiries",
            value: trainingInquiries.length,
            sub: `${newTraining} awaiting review`,
            href: "/inquiries",
            icon: Briefcase,
            accent: "#0369A1",
            tint: "bg-sky-500/12 text-[#0369A1] dark:bg-sky-500/20 dark:text-sky-300",
            progressPct: shareOf(trainingInquiries.length),
            trend: trendDays.map((day) => day.training),
          },
        ]
      : []),
    ...(canReadMessages
      ? [
          {
            key: "messages",
            label: "Contact Messages",
            value: generalInquiries.length,
            sub: `${newMessages} awaiting reply`,
            href: "/messages",
            icon: MessageSquare,
            accent: "#087F82",
            tint: "bg-teal-500/12 text-[#087F82] dark:bg-teal-500/20 dark:text-teal-300",
            progressPct: shareOf(generalInquiries.length),
            trend: messageTrendDays,
          },
        ]
      : []),
    ...(canReadEvents
      ? [
          {
            key: "events",
            label: "Event Requests",
            value: eventInquiries.length,
            sub: `${openEvents} in active scoping`,
            href: "/events",
            icon: CalendarDays,
            accent: "#0E7490",
            tint: "bg-cyan-500/12 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300",
            progressPct: shareOf(eventInquiries.length),
            trend: trendDays.map((day) => day.events),
          },
        ]
      : []),
    ...(canReadFaculty
      ? [
          {
            key: "faculty",
            label: "Resource Applicants",
            value: resourceApplications.length,
            sub: `${pendingFaculty} pending triage`,
            href: "/faculty",
            icon: Users,
            accent: "#D97706",
            tint: "bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
            progressPct: shareOf(resourceApplications.length),
            trend: trendDays.map((day) => day.faculty),
          },
        ]
      : []),
    ...(canReadCatalog
      ? [
          {
            key: "catalog",
            label: "Published Catalog",
            value: activeOfferings,
            sub: `${catalog.length} total catalog items`,
            href: "/catalog",
            icon: Layers,
            accent: "#059669",
            tint: "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
            progressPct:
              catalog.length > 0 ? Math.round((activeOfferings / catalog.length) * 100) : 0,
            trend: undefined,
          },
        ]
      : []),
  ];

  const recentFeed = [
    ...(canReadInquiries
      ? trainingInquiries.map((item) => ({
          id: item.id,
          type: "Training",
          title: item.company,
          detail: item.trainingRequired,
          status: item.status,
          date: item.createdAt,
          href: "/inquiries",
        }))
      : []),
    ...(canReadMessages
      ? generalInquiries.map((item) => ({
          id: item.id,
          type: "Contact",
          title: item.fullName,
          detail: `${item.phone} · ${item.message}`,
          status: item.status,
          date: item.createdAt,
          href: "/messages",
        }))
      : []),
    ...(canReadEvents
      ? eventInquiries.map((item) => ({
          id: item.id,
          type: "Event",
          title: item.company,
          detail: `${item.eventType} · ${item.location}`,
          status: item.status,
          date: item.createdAt,
          href: "/events",
        }))
      : []),
    ...(canReadFaculty
      ? resourceApplications.map((item) => ({
          id: item.id,
          type: "Faculty",
          title: item.fullName,
          detail: item.expertise,
          status: item.status,
          date: item.createdAt,
          href: "/faculty",
        }))
      : []),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 6);

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 pb-2">
      {/* Executive Command Strip */}
      <section className="adm-card relative overflow-hidden rounded-2xl border p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full opacity-[0.14] blur-3xl"
          style={{
            backgroundImage:
              "radial-gradient(circle, var(--eq-accent) 0%, var(--eq-secondary) 55%, transparent 72%)",
          }}
        />
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{
            backgroundImage:
              "linear-gradient(90deg, var(--eq-accent), var(--eq-secondary), var(--eq-gold))",
          }}
        />

        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="adm-accent-text text-[10px] font-bold tracking-[0.16em] uppercase">
                Operations Desk
              </span>
              <span className="adm-surface-muted inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </span>
                Live
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight sm:text-2xl">
              Executive Command Summary
            </h1>
            <p className="adm-text-subtle mt-1 max-w-2xl text-xs leading-relaxed sm:text-sm">
              A single view of queue health across Corporate Training, Corporate Canvas and the
              live website — synced from Google Sheets.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="adm-surface-muted inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold">
                <Activity className="adm-accent-text h-3.5 w-3.5" aria-hidden="true" />
                <span className="font-mono-num">{totalSubmissions}</span> total inbound
              </span>
              <span className="adm-surface-muted inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0369A1]" aria-hidden="true" />
                <span className="font-mono-num">{newTraining + newMessages}</span> need attention
              </span>
              <span className="adm-surface-muted inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                <span className="font-mono-num">{activeOfferings}</span> live offerings
              </span>
            </div>
          </div>

          {(canWriteCatalog || canWriteContent) && (
            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              {canWriteCatalog && (
                <Link
                  href="/catalog"
                  className="adm-btn-primary inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5 text-[var(--eq-gold)]" aria-hidden="true" />
                  <span>Add Offering</span>
                </Link>
              )}
              {canWriteContent && (
                <Link
                  href="/content"
                  className="adm-surface-muted adm-accent-border inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors hover:text-[var(--eq-accent)]"
                >
                  <Globe className="adm-accent-text h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Website</span>
                </Link>
              )}
            </div>
          )}
        </div>
      </section>

      {/* KPI Bento with sparklines + bullet progress */}
      {kpis.length > 0 && (
        <section
          aria-label="Key performance metrics"
          className="flex flex-wrap gap-3 sm:gap-4"
        >
          {kpis.map((kpi) => (
            <OverviewKpiCard
              key={kpi.key}
              label={kpi.label}
              value={kpi.value}
              sub={kpi.sub}
              href={kpi.href}
              icon={kpi.icon}
              accent={kpi.accent}
              tint={kpi.tint}
              progressPct={kpi.progressPct}
              trend={kpi.trend}
              className="min-w-[168px] flex-1"
            />
          ))}
        </section>
      )}

      {/* Weekly activity + pipeline distribution */}
      {canViewOverview && (
        <OverviewCharts
          state={state}
          canRead={{
            training: canReadInquiries,
            events: canReadEvents,
            faculty: canReadFaculty,
          }}
        />
      )}

      {/* Contact messages graph + response status */}
      <ContactMessagesChart messages={state.generalInquiries} />

      {/* Recent submissions + operator audit */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section className="adm-card rounded-2xl border p-5 sm:p-6 xl:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="adm-surface-muted inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border">
                <Inbox className="adm-accent-text h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <div>
                <p className="adm-accent-text text-[10px] font-bold tracking-[0.14em] uppercase">
                  Inbound
                </p>
                <h2 className="mt-0.5 text-sm font-bold tracking-tight">Recent Submissions</h2>
                <p className="adm-text-subtle text-xs">Latest inquiries and applications</p>
              </div>
            </div>
            {canReadInquiries && (
              <Link
                href="/inquiries"
                className="adm-text-subtle shrink-0 text-xs font-semibold hover:text-[var(--eq-accent)]"
              >
                View all
              </Link>
            )}
          </div>

          {recentFeed.length === 0 ? (
            <p className="adm-surface-muted adm-text-subtle mt-4 rounded-xl border border-dashed px-4 py-10 text-center text-xs">
              No inbound submissions in Google Sheets yet. Forms submitted on the live website will
              appear here automatically.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--eq-border)]">
              {recentFeed.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="flex flex-col gap-2 py-3 transition-colors hover:bg-sky-500/5 sm:flex-row sm:items-center sm:justify-between sm:rounded-xl sm:px-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num adm-surface-muted rounded border px-1.5 py-0.5 text-[10px] font-bold">
                        {item.id}
                      </span>
                      <span className="adm-text-subtle text-xs font-semibold">{item.type}</span>
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold">{item.title}</p>
                    <p className="adm-text-subtle truncate text-xs">{item.detail}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <StatusBadge status={item.status} />
                    <span className="font-mono-num adm-text-subtle text-[11px]">
                      {formatShortDate(item.date)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {canViewAudit && (
          <section className="adm-card rounded-2xl border p-5 sm:p-6 xl:col-span-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="adm-surface-muted inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border">
                  <CheckCircle2 className="h-[18px] w-[18px] text-emerald-600" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[10px] font-bold tracking-[0.14em] text-emerald-600 uppercase">
                    Audit
                  </p>
                  <h2 className="mt-0.5 text-sm font-bold tracking-tight">Operator Timeline</h2>
                  <p className="adm-text-subtle text-xs">Recorded Google Sheets actions</p>
                </div>
              </div>
              {canReadSettings && (
                <Link
                  href="/settings"
                  className="adm-text-subtle shrink-0 text-xs font-semibold hover:text-[var(--eq-accent)]"
                >
                  Security desk
                </Link>
              )}
            </div>

            {state.auditLog.length === 0 ? (
              <p className="adm-surface-muted adm-text-subtle mt-4 rounded-xl border border-dashed px-4 py-10 text-center text-xs">
                No operator actions recorded in Google Sheets yet.
              </p>
            ) : (
              <ol className="relative mt-5 space-y-4 before:absolute before:top-2 before:bottom-2 before:left-[11px] before:w-[1.5px] before:bg-[var(--eq-border)]">
                {state.auditLog.slice(0, 5).map((entry) => (
                  <li key={entry.id} className="relative flex items-start gap-3 pl-1">
                    <span className="relative z-10 mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold leading-snug">{entry.action}</p>
                      <p className="adm-text-subtle mt-0.5 truncate text-[11px]">
                        {entry.target} · {formatShortDate(entry.timestamp)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
