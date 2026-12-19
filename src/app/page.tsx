"use client";

import React from "react";
import Link from "next/link";
import {
  Briefcase,
  CalendarDays,
  Globe,
  Inbox,
  Layers,
  MessageSquare,
  Plus,
  Users,
} from "lucide-react";
import { useAdminState, usePermission } from "@/lib/adminStore";
import { formatShortDate } from "@/lib/utils";
import { OverviewCharts } from "@/components/dashboard/OverviewCharts";
import { ContactMessagesChart } from "@/components/dashboard/ContactMessagesChart";
import { OverviewKpiCard } from "@/components/dashboard/OverviewKpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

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

  const kpis = [
    ...(canReadInquiries
      ? [
          {
            key: "training",
            label: "Training inquiries",
            value: trainingInquiries.length,
            sub: `${newTraining} new`,
            href: "/inquiries",
            icon: Briefcase,
            tint: "bg-sky-500/10 text-[#0369A1] dark:bg-sky-500/20 dark:text-sky-300",
          },
        ]
      : []),
    ...(canReadMessages
      ? [
          {
            key: "messages",
            label: "Contact messages",
            value: generalInquiries.length,
            sub: `${newMessages} unread`,
            href: "/messages",
            icon: MessageSquare,
            tint: "bg-teal-500/10 text-[#087F82] dark:bg-teal-500/20 dark:text-teal-300",
          },
        ]
      : []),
    ...(canReadEvents
      ? [
          {
            key: "events",
            label: "Event requests",
            value: eventInquiries.length,
            sub: `${openEvents} open`,
            href: "/events",
            icon: CalendarDays,
            tint: "bg-cyan-500/10 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300",
          },
        ]
      : []),
    ...(canReadFaculty
      ? [
          {
            key: "faculty",
            label: "Faculty applications",
            value: resourceApplications.length,
            sub: `${pendingFaculty} pending review`,
            href: "/faculty",
            icon: Users,
            tint: "bg-amber-500/12 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
          },
        ]
      : []),
    ...(canReadCatalog
      ? [
          {
            key: "catalog",
            label: "Published catalog",
            value: activeOfferings,
            sub: `${catalog.length} total items`,
            href: "/catalog",
            icon: Layers,
            tint: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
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
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="adm-text-subtle mt-1 text-sm">
            Training, events, faculty, and website activity at a glance.
          </p>
        </div>

        {(canWriteCatalog || canWriteContent) && (
          <div className="flex flex-wrap items-center gap-2.5">
            {canWriteCatalog && (
              <Link
                href="/catalog"
                className="adm-btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium"
              >
                <Plus className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
                <span>Add offering</span>
              </Link>
            )}
            {canWriteContent && (
              <Link
                href="/content"
                className="adm-surface-muted inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors hover:text-[var(--eq-accent)]"
              >
                <Globe className="adm-accent-text h-4 w-4" aria-hidden="true" />
                <span>Edit website</span>
              </Link>
            )}
          </div>
        )}
      </section>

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
              tint={kpi.tint}
              className="min-w-[170px] flex-1"
            />
          ))}
        </section>
      )}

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

      <ContactMessagesChart messages={state.generalInquiries} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section className="adm-card rounded-2xl border p-5 sm:p-6 xl:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Recent submissions</h2>
              <p className="adm-text-subtle mt-0.5 text-xs">
                Latest inquiries and applications
              </p>
            </div>
            {canReadInquiries && (
              <Link
                href="/inquiries"
                className="adm-text-subtle shrink-0 text-xs font-medium hover:text-[var(--eq-accent)]"
              >
                View all
              </Link>
            )}
          </div>

          {recentFeed.length === 0 ? (
            <p className="adm-surface-muted adm-text-subtle mt-4 rounded-xl border border-dashed px-4 py-10 text-center text-sm">
              No submissions yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--eq-border)]">
              {recentFeed.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="flex flex-col gap-2 py-3 transition-colors hover:bg-slate-500/5 sm:flex-row sm:items-center sm:justify-between sm:rounded-lg sm:px-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num adm-surface-muted rounded border px-1.5 py-0.5 text-[10px] font-semibold">
                        {item.id}
                      </span>
                      <span className="adm-text-subtle text-xs">{item.type}</span>
                    </div>
                    <p className="mt-1 truncate text-sm font-medium">{item.title}</p>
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
              <div>
                <h2 className="text-sm font-semibold tracking-tight">Recent activity</h2>
                <p className="adm-text-subtle mt-0.5 text-xs">Latest admin actions</p>
              </div>
              {canReadSettings && (
                <Link
                  href="/settings"
                  className="adm-text-subtle shrink-0 text-xs font-medium hover:text-[var(--eq-accent)]"
                >
                  Settings
                </Link>
              )}
            </div>

            {state.auditLog.length === 0 ? (
              <p className="adm-surface-muted adm-text-subtle mt-4 rounded-xl border border-dashed px-4 py-10 text-center text-sm">
                No activity recorded yet.
              </p>
            ) : (
              <ol className="mt-4 space-y-4">
                {state.auditLog.slice(0, 6).map((entry) => (
                  <li key={entry.id} className="flex items-start gap-3">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--eq-accent)]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-snug">{entry.action}</p>
                      <p className="adm-text-subtle mt-0.5 truncate text-xs">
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
