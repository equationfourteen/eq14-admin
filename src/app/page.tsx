"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  Eye,
  Globe,
  MessageSquare,
  PhoneCall,
  RefreshCw,
  Users,
} from "lucide-react";
import { adminActions, useAdminState, usePermission } from "@/lib/adminStore";
import { cn, formatShortDate } from "@/lib/utils";
import { OverviewCharts } from "@/components/dashboard/OverviewCharts";
import { ContactMessagesChart } from "@/components/dashboard/ContactMessagesChart";
import { OverviewKpiCard } from "@/components/dashboard/OverviewKpiCard";
import { OverviewPulseSection } from "@/components/dashboard/OverviewPulseSection";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function AdminOverviewPage() {
  const state = useAdminState();
  const [refreshing, setRefreshing] = useState(false);

  const canViewOverview = usePermission("overview:view");
  const canReadInquiries = usePermission("inquiries:read");
  const canReadMessages = usePermission("messages:read");
  const canReadEvents = usePermission("events:read");
  const canReadFaculty = usePermission("faculty:read");
  const canReadCrm = usePermission("crm:read");
  const canReadSeo = usePermission("seo:read");
  const canReadVisitors = usePermission("visitors:read");
  const canWriteContent = usePermission("content:write");
  const canReadSettings = usePermission("settings:read");
  const canManageIam = usePermission("iam:manage");
  const canViewAudit = Boolean(
    state.currentUser?.isRoot || state.currentUser?.roleName === "super_admin" || canManageIam
  );

  const trainingInquiries = canReadInquiries ? state.trainingInquiries : [];
  const generalInquiries = canReadMessages ? state.generalInquiries : [];
  const eventInquiries = canReadEvents ? state.eventInquiries : [];
  const resourceApplications = canReadFaculty ? state.resourceApplications : [];
  const crmLeads = canReadCrm ? state.crmLeads : [];

  const newTraining = trainingInquiries.filter((i) => i.status === "New").length;
  const newMessages = generalInquiries.filter((i) => i.status === "New").length;
  const openEvents = eventInquiries.filter(
    (i) => i.status !== "Confirmed" && i.status !== "Archived"
  ).length;
  const pendingFaculty = resourceApplications.filter(
    (i) => i.status === "Pending Review"
  ).length;
  const activeCrm = crmLeads.filter(
    (l) => l.status !== "Lost" && l.status !== "Converted"
  ).length;
  const ga4Totals = state.seoInsights?.ga4Insights?.totals;
  const visitorCountDisplay = ga4Totals
    ? ga4Totals.pageViews
    : state.seoInsights?.totalTrackedSessions ?? 0;

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await adminActions.refresh(true);
    setRefreshing(false);
  };

  const kpis = [
    ...(canReadInquiries
      ? [
          {
            key: "training",
            label: "Training Inquiries",
            value: trainingInquiries.length,
            sub: `${newTraining} new`,
            href: "/inquiries",
            icon: Briefcase,
            accentHex: "#0369A1",
            tint: "bg-sky-500/12 text-[#0369A1] dark:bg-sky-500/20 dark:text-sky-300",
          },
        ]
      : []),
    ...(canReadMessages
      ? [
          {
            key: "messages",
            label: "Contact Messages",
            value: generalInquiries.length,
            sub: `${newMessages} unread`,
            href: "/messages",
            icon: MessageSquare,
            accentHex: "#087F82",
            tint: "bg-teal-500/12 text-[#087F82] dark:bg-teal-500/20 dark:text-teal-300",
          },
        ]
      : []),
    ...(canReadEvents
      ? [
          {
            key: "events",
            label: "Event Requests",
            value: eventInquiries.length,
            sub: `${openEvents} open`,
            href: "/events",
            icon: CalendarDays,
            accentHex: "#0284C7",
            tint: "bg-cyan-500/12 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300",
          },
        ]
      : []),
    ...(canReadFaculty
      ? [
          {
            key: "faculty",
            label: "Faculty Network",
            value: resourceApplications.length,
            sub: `${pendingFaculty} pending review`,
            href: "/faculty",
            icon: Users,
            accentHex: "#D97706",
            tint: "bg-amber-500/12 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
          },
        ]
      : []),
    ...(canReadCrm
      ? [
          {
            key: "crm",
            label: "CRM Leads",
            value: crmLeads.length,
            sub: `${activeCrm} active`,
            href: "/crm",
            icon: PhoneCall,
            accentHex: "#059669",
            tint: "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
          },
        ]
      : []),
    ...(canReadSeo || canReadVisitors
      ? [
          {
            key: "visitors",
            label: ga4Totals ? "GA4 Page Views" : "Tracked Sessions",
            value: visitorCountDisplay,
            sub: ga4Totals
              ? `${ga4Totals.activeUsers} users · ${ga4Totals.engagementRate}% eng.`
              : `${state.seoInsights?.countryBreakdown?.length ?? 0} countries`,
            href: canReadSeo ? "/seo" : "/visitors",
            icon: Eye,
            accentHex: "#7C3AED",
            tint: "bg-violet-500/12 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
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
    .sort((a, b) => {
      const tb = Date.parse(b.date);
      const ta = Date.parse(a.date);
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    })
    .slice(0, 6);

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 pb-4">
      {/* Clean Modern Header */}
      <section className="adm-card flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Operations Overview</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              <span>{state.dbStatus === "connected" ? "Live Synced" : "Connecting"}</span>
            </span>
          </div>
          <p className="adm-text-subtle mt-1 text-xs sm:text-sm">
            Real-time snapshot of website visitors, inbound leads, CRM pipeline, and team activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleManualRefresh()}
            className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors hover:border-[var(--eq-accent)] disabled:opacity-50"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
              aria-hidden="true"
            />
            <span>{refreshing ? "Refreshing..." : "Refresh Live"}</span>
          </button>

          {canReadSeo && (
            <Link
              href="/seo"
              className="adm-surface-muted inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors hover:border-[var(--eq-accent)] hover:text-[var(--eq-accent)]"
            >
              <BarChart3 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <span>SEO &amp; Traffic</span>
            </Link>
          )}

          {canWriteContent && (
            <Link
              href="/content"
              className="adm-btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
            >
              <Globe className="h-3.5 w-3.5 text-[var(--eq-gold)]" aria-hidden="true" />
              <span>Edit Website</span>
            </Link>
          )}
        </div>
      </section>

      {/* Uniform KPI Strip */}
      {kpis.length > 0 && (
        <section
          aria-label="Key performance metrics"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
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
              accentHex={kpi.accentHex}
            />
          ))}
        </section>
      )}

      {/* Primary Traffic / Inbound Trend + Pipeline Donut */}
      {canViewOverview && (
        <OverviewCharts
          state={state}
          canRead={{
            training: canReadInquiries,
            events: canReadEvents,
            faculty: canReadFaculty,
          }}
          canReadSeo={canReadSeo || canReadVisitors}
        />
      )}

      {/* Audience Countries, Devices & CRM Funnel */}
      <OverviewPulseSection
        state={state}
        canReadSeo={canReadSeo || canReadVisitors}
        canReadCrm={canReadCrm}
      />

      {/* Contact Messages Chart */}
      {canReadMessages && <ContactMessagesChart messages={generalInquiries} />}

      {/* Bottom Feed & Audit Row */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section
          className={`adm-card rounded-2xl border p-5 sm:p-6 ${
            canViewAudit ? "xl:col-span-7" : "xl:col-span-12"
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold tracking-tight">Recent submissions</h2>
              <p className="adm-text-subtle mt-0.5 text-xs">
                Latest inquiries and applications
              </p>
            </div>
            {canReadInquiries && (
              <Link
                href="/inquiries"
                className="adm-text-subtle shrink-0 text-xs font-semibold hover:text-[var(--eq-accent)]"
              >
                View all →
              </Link>
            )}
          </div>

          {recentFeed.length === 0 ? (
            <p className="adm-surface-muted adm-text-subtle mt-4 rounded-xl border border-dashed px-4 py-10 text-center text-sm">
              No submissions yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--eq-border)]">
              {recentFeed.map((item, idx) => (
                <Link
                  key={`${item.type}-${item.id}-${idx}`}
                  href={item.href}
                  className="flex flex-col gap-2 py-3 transition-colors hover:bg-slate-500/5 sm:flex-row sm:items-center sm:justify-between sm:rounded-lg sm:px-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num adm-surface-muted rounded border px-1.5 py-0.5 text-[10px] font-semibold">
                        {item.id}
                      </span>
                      <span className="adm-text-subtle text-xs font-medium">{item.type}</span>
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
              <div>
                <h2 className="text-sm font-bold tracking-tight">Recent activity</h2>
                <p className="adm-text-subtle mt-0.5 text-xs">Latest admin actions</p>
              </div>
              {canReadSettings && (
                <Link
                  href="/settings"
                  className="adm-text-subtle shrink-0 text-xs font-semibold hover:text-[var(--eq-accent)]"
                >
                  Settings →
                </Link>
              )}
            </div>

            {state.auditLog.length === 0 ? (
              <p className="adm-surface-muted adm-text-subtle mt-4 rounded-xl border border-dashed px-4 py-10 text-center text-sm">
                No activity recorded yet.
              </p>
            ) : (
              <ol className="mt-4 space-y-3.5">
                {state.auditLog.slice(0, 6).map((entry, idx) => (
                  <li key={`${entry.id}-${idx}`} className="flex items-start gap-3">
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--eq-accent)]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-snug">{entry.action}</p>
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
