"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Globe, MonitorSmartphone, PhoneCall, Sparkles } from "lucide-react";
import type { AdminState } from "@/lib/adminStore";

interface OverviewPulseSectionProps {
  state: AdminState;
  canReadSeo: boolean;
  canReadCrm: boolean;
}

const COUNTRY_COLORS = ["#0369A1", "#087F82", "#7C3AED", "#D97706", "#059669"];

export function OverviewPulseSection({
  state,
  canReadSeo,
  canReadCrm,
}: OverviewPulseSectionProps) {
  const seoInsights = state.seoInsights;
  const crmLeads = state.crmLeads;

  const ga4Countries = seoInsights?.ga4Insights?.countries;
  const sheetsCountries = seoInsights?.countryBreakdown;

  const countryList = useMemo(() => {
    if (!canReadSeo) return [];
    if (ga4Countries && ga4Countries.length > 0) {
      return ga4Countries.slice(0, 5).map((c) => ({
        label: c.country,
        sessions: c.sessions,
        sub: `${c.activeUsers} users`,
      }));
    }
    return (sheetsCountries ?? []).slice(0, 5).map((c) => ({
      label: c.country,
      sessions: c.sessions,
      sub: c.topCity || "Visitor logs",
    }));
  }, [canReadSeo, ga4Countries, sheetsCountries]);

  const deviceList = useMemo(() => {
    if (!canReadSeo) return [];
    const ga4Devices = seoInsights?.ga4Insights?.devices;
    if (ga4Devices && ga4Devices.length > 0) {
      return ga4Devices.slice(0, 4).map((d) => ({
        label: d.device.charAt(0).toUpperCase() + d.device.slice(1),
        sessions: d.sessions,
      }));
    }
    return (seoInsights?.deviceBreakdown ?? []).slice(0, 4).map((d) => ({
      label: d.device,
      sessions: d.sessions,
    }));
  }, [canReadSeo, seoInsights]);

  const crmStages = useMemo(() => {
    if (!canReadCrm) return [];
    let newCount = 0;
    let contactedCount = 0;
    let qualifiedCount = 0;
    let convertedCount = 0;
    for (const lead of crmLeads) {
      if (lead.status === "Contacted") contactedCount += 1;
      else if (lead.status === "Qualified" || lead.status === "Proposal Sent") qualifiedCount += 1;
      else if (lead.status === "Converted") convertedCount += 1;
      else if (lead.status !== "Lost") newCount += 1;
    }
    return [
      { label: "New / Queue", count: newCount, color: "#0369A1" },
      { label: "Contacted", count: contactedCount, color: "#087F82" },
      { label: "Qualified / Proposal", count: qualifiedCount, color: "#7C3AED" },
      { label: "Converted", count: convertedCount, color: "#059669" },
    ];
  }, [canReadCrm, crmLeads]);

  if (!canReadSeo && !canReadCrm) return null;

  const maxCountry = Math.max(1, ...countryList.map((c) => c.sessions));
  const totalDevice = Math.max(1, deviceList.reduce((s, d) => s + d.sessions, 0));
  const maxCrm = Math.max(1, crmLeads.length);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Visitor Countries & Devices Snapshot */}
      {canReadSeo && (
        <section className="adm-card rounded-2xl border p-5 sm:p-6 xl:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                <Globe className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold tracking-tight">Visitor Countries &amp; Devices</h2>
                <p className="adm-text-subtle text-xs">
                  Where live traffic comes from and device split
                </p>
              </div>
            </div>
            <Link
              href="/seo"
              className="adm-surface-muted inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold hover:border-[var(--eq-accent)] hover:text-[var(--eq-accent)]"
            >
              <span>SEO Graphs</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="space-y-2.5">
              <p className="adm-text-subtle text-[11px] font-bold uppercase tracking-wider">
                Top Countries
              </p>
              {countryList.length === 0 ? (
                <p className="adm-text-subtle text-xs">Waiting for visitor country telemetry.</p>
              ) : (
                countryList.map((c, idx) => {
                  const pct = Math.max(8, Math.round((c.sessions / maxCountry) * 100));
                  const hex = COUNTRY_COLORS.at(idx % COUNTRY_COLORS.length) ?? "#0369A1";
                  return (
                    <div key={`${c.label}-${idx}`} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="truncate font-semibold">{c.label}</span>
                        <span className="font-mono-num font-bold">
                          {c.sessions}{" "}
                          <span className="adm-text-subtle font-normal text-[10.5px]">
                            ({c.sub})
                          </span>
                        </span>
                      </div>
                      <div className="adm-surface-muted h-1.5 w-full overflow-hidden rounded-full">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: hex }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-2.5">
              <p className="adm-text-subtle flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider">
                <MonitorSmartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Device Split</span>
              </p>
              {deviceList.length === 0 ? (
                <p className="adm-text-subtle text-xs">No device telemetry yet.</p>
              ) : (
                deviceList.map((d, idx) => {
                  const pct = Math.round((d.sessions / totalDevice) * 100);
                  const hex = COUNTRY_COLORS.at((idx + 1) % COUNTRY_COLORS.length) ?? "#087F82";
                  return (
                    <div key={`${d.label}-${idx}`} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">{d.label}</span>
                        <span className="font-mono-num font-bold">
                          {d.sessions}{" "}
                          <span className="adm-text-subtle font-normal">({pct}%)</span>
                        </span>
                      </div>
                      <div className="adm-surface-muted h-1.5 w-full overflow-hidden rounded-full">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(d.sessions > 0 ? 6 : 0, pct)}%`,
                            backgroundColor: hex,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      )}

      {/* CRM Pipeline & Docs / SEO Health */}
      {canReadCrm && (
        <section
          className={`adm-card rounded-2xl border p-5 sm:p-6 ${
            canReadSeo ? "xl:col-span-6" : "xl:col-span-12"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold tracking-tight">CRM Lead Funnel</h2>
                <p className="adm-text-subtle text-xs">
                  {crmLeads.length} external leads across outreach stages
                </p>
              </div>
            </div>
            <Link
              href="/crm"
              className="adm-surface-muted inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold hover:border-[var(--eq-accent)] hover:text-[var(--eq-accent)]"
            >
              <span>Open CRM</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-4 space-y-3">
            {crmStages.map((stage) => {
              const pct = Math.round((stage.count / maxCrm) * 100);
              return (
                <div key={stage.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{stage.label}</span>
                    <span className="font-mono-num font-bold">
                      {stage.count}{" "}
                      <span className="adm-text-subtle font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="adm-surface-muted h-2 w-full overflow-hidden rounded-full">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(stage.count > 0 ? 6 : 0, pct)}%`,
                        backgroundColor: stage.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="adm-surface-muted mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs">
            <span className="flex items-center gap-1.5 font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              <span>Docs &amp; Publications Live: {state.docs?.length ?? 0}</span>
            </span>
            <Link href="/docs" className="font-semibold text-[var(--eq-accent)] hover:underline">
              Manage Docs →
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
