"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Globe,
  Layers,
  MessageSquare,
  Plus,
  Users,
} from "lucide-react";
import { useAdminState, usePermission } from "@/lib/adminStore";
import { formatShortDate } from "@/lib/utils";
import { OverviewCharts } from "@/components/dashboard/OverviewCharts";
import { ContactMessagesChart } from "@/components/dashboard/ContactMessagesChart";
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

  const totalSubmissions =
    trainingInquiries.length +
    generalInquiries.length +
    eventInquiries.length +
    resourceApplications.length;

  const kpis = [
    ...(canReadInquiries
      ? [
          {
            label: "Training Inquiries",
            value: trainingInquiries.length,
            sub: `${newTraining} awaiting review`,
            href: "/inquiries",
            icon: Briefcase,
            topBar: "from-[#0369A1] to-sky-400",
            iconTone: "bg-sky-500/12 text-[#0369A1] dark:bg-sky-500/20 dark:text-sky-300",
            fillPct: Math.min(
              Math.round((trainingInquiries.length / Math.max(totalSubmissions, 1)) * 100),
              100
            ),
            barColor: "bg-[#0369A1]",
          },
        ]
      : []),
    ...(canReadMessages
      ? [
          {
            label: "Contact Messages",
            value: generalInquiries.length,
            sub: `${newMessages} awaiting reply`,
            href: "/messages",
            icon: MessageSquare,
            topBar: "from-sky-500 to-[#087F82]",
            iconTone: "bg-sky-500/12 text-[#0369A1] dark:bg-sky-500/20 dark:text-sky-300",
            fillPct: Math.min(
              Math.round((generalInquiries.length / Math.max(totalSubmissions, 1)) * 100),
              100
            ),
            barColor: "bg-[#0369A1]",
          },
        ]
      : []),
    ...(canReadEvents
      ? [
          {
            label: "Event Requests",
            value: eventInquiries.length,
            sub: `${openEvents} in active scoping`,
            href: "/events",
            icon: CalendarDays,
            topBar: "from-[#087F82] to-teal-400",
            iconTone: "bg-teal-500/12 text-[#087F82] dark:bg-teal-500/20 dark:text-teal-300",
            fillPct: Math.min(
              Math.round((eventInquiries.length / Math.max(totalSubmissions, 1)) * 100),
              100
            ),
            barColor: "bg-[#087F82]",
          },
        ]
      : []),
    ...(canReadFaculty
      ? [
          {
            label: "Resource Applicants",
            value: resourceApplications.length,
            sub: `${pendingFaculty} pending triage`,
            href: "/faculty",
            icon: Users,
            topBar: "from-[#FFCA20] to-amber-400",
            iconTone: "bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
            fillPct: Math.min(
              Math.round((resourceApplications.length / Math.max(totalSubmissions, 1)) * 100),
              100
            ),
            barColor: "bg-[#FFCA20]",
          },
        ]
      : []),
    ...(canReadCatalog
      ? [
          {
            label: "Published Catalog",
            value: activeOfferings,
            sub: `${catalog.length} total catalog items`,
            href: "/catalog",
            icon: Layers,
            topBar: "from-emerald-500 to-teal-500",
            iconTone:
              "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
            fillPct: catalog.length > 0 ? Math.round((activeOfferings / catalog.length) * 100) : 0,
            barColor: "bg-emerald-600",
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
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Executive Command Strip */}
      <section className="adm-card relative flex flex-col justify-between gap-4 overflow-hidden rounded-2xl border p-5 sm:flex-row sm:items-center">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{
            backgroundImage:
              "linear-gradient(90deg, var(--eq-accent), var(--eq-secondary), var(--eq-gold))",
          }}
        />
        <div>
          <p className="adm-accent-text text-[11px] font-bold tracking-wider uppercase">
            Live Operations Desk
          </p>
          <h2 className="mt-0.5 text-lg font-bold tracking-tight sm:text-xl">
            EQ14 Executive Command Summary
          </h2>
          <p className="adm-text-subtle mt-0.5 text-xs">
            Real-time queue health across Corporate Training, Corporate Canvas, and live website CMS.
          </p>
        </div>

        {(canWriteCatalog || canWriteContent) && (
          <div className="flex flex-wrap items-center gap-2.5">
            {canWriteCatalog && (
              <Link
                href="/catalog"
                className="adm-btn-primary inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5 text-[var(--eq-gold)]" aria-hidden="true" />
                <span>Add Catalog Offering</span>
              </Link>
            )}
            {canWriteContent && (
              <Link
                href="/content"
                className="adm-surface-muted adm-accent-border inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors"
              >
                <Globe className="adm-accent-text h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit Live Website</span>
              </Link>
            )}
          </div>
        )}
      </section>

      {/* Bento KPI Grid with Bullet Progress */}
      <section
        aria-label="Key performance metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.label}
              href={kpi.href}
              className="adm-card adm-card-interactive group relative overflow-hidden rounded-2xl border p-5 hover:-translate-y-0.5"
            >
              <span
                aria-hidden="true"
                className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${kpi.topBar}`}
              />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="adm-text-muted text-xs font-semibold">{kpi.label}</p>
                  <p className="font-mono-num mt-2 text-3xl font-bold tracking-tight">
                    {kpi.value}
                  </p>
                </div>
                <span
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${kpi.iconTone}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>

              {/* Compact KPI Bullet Bar */}
              <div className="adm-surface-muted mt-4 h-1.5 w-full overflow-hidden rounded-full border">
                <div
                  className={`h-full rounded-full ${kpi.barColor}`}
                  style={{ width: `${kpi.fillPct}%` }}
                />
              </div>

              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="adm-text-subtle font-medium">{kpi.sub}</span>
                <ArrowRight
                  aria-hidden="true"
                  className="adm-text-subtle h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0369A1]"
                />
              </div>
            </Link>
          );
        })}
      </section>

      {/* Analytics Row */}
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

      {/* Contact Messages Graph & Status */}
      <ContactMessagesChart messages={state.generalInquiries} />

      {/* Bottom Feed & Timeline */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section
          className={`adm-card rounded-2xl border p-5 sm:p-6 ${
            canViewAudit ? "lg:col-span-7" : "lg:col-span-12"
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold tracking-tight">Recent Submissions Queue</h2>
              <p className="adm-text-subtle text-xs">Latest inbound inquiries and applications</p>
            </div>
            {canReadInquiries && (
              <Link
                href="/inquiries"
                className="text-xs font-semibold text-[#0369A1] hover:underline"
              >
                View all inquiries
              </Link>
            )}
          </div>

          {recentFeed.length === 0 ? (
            <p className="adm-surface-muted adm-text-subtle mt-4 rounded-xl border border-dashed px-4 py-10 text-center text-xs">
              No inbound submissions in Google Sheets yet. Forms submitted on the live website will appear here automatically.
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
          <section className="adm-card rounded-2xl border p-5 sm:p-6 lg:col-span-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold tracking-tight">Operator Audit Timeline</h2>
                <p className="adm-text-subtle text-xs">Recorded Google Sheets actions</p>
              </div>
              {canReadSettings && (
                <Link
                  href="/settings"
                  className="text-xs font-semibold text-[#0369A1] hover:underline"
                >
                  Security Desk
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
