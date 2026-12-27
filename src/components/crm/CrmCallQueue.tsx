"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ListFilter,
  Mail,
  MessageSquarePlus,
  Phone,
  SkipForward,
  Sparkles,
} from "lucide-react";
import { adminActions } from "@/lib/adminStore";
import { cn, formatShortDate } from "@/lib/utils";
import type { CrmCallStatus, CrmLeadRecord, CrmStatus } from "@/types/admin";
import { StatusBadge } from "@/components/ui/StatusBadge";

const CRM_STATUS_OPTIONS: CrmStatus[] = [
  "New",
  "Contacted",
  "Qualified",
  "Proposal Sent",
  "Converted",
  "Lost",
];

const CRM_CALL_STATUS_OPTIONS: CrmCallStatus[] = [
  "Not Called",
  "Call Connected",
  "Call Not Connected",
  "No Answer",
  "Busy / Callback",
  "Switched Off",
  "Wrong Number",
];

function getDialablePhone(rawPhone?: string): string {
  const raw = String(rawPhone || "").trim();
  if (!raw) return "";
  const parts = raw
    .split(/[,/;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const mobileFirst = parts.find((p) => p.replace(/\D/g, "").length >= 10);
  return (mobileFirst || parts[0] || "").replace(/[^\d+]/g, "");
}

function callPillTone(option: CrmCallStatus, selected: boolean): string {
  if (!selected) {
    return "adm-surface-muted adm-text-muted border-[var(--eq-border)] hover:border-[var(--eq-accent)]";
  }
  switch (option) {
    case "Call Connected":
      return "border-emerald-500 bg-emerald-500/18 text-emerald-700 dark:text-emerald-300";
    case "Call Not Connected":
    case "Wrong Number":
      return "border-rose-500 bg-rose-500/16 text-rose-700 dark:text-rose-300";
    case "No Answer":
    case "Busy / Callback":
    case "Switched Off":
      return "border-amber-500 bg-amber-500/18 text-amber-800 dark:text-amber-300";
    default:
      return "border-sky-500 bg-sky-500/16 text-sky-700 dark:text-sky-300";
  }
}

interface CrmCallQueueProps {
  leads: CrmLeadRecord[];
  currentUserEmail: string;
  canWrite: boolean;
  canCallAction: boolean;
  onSavedCall: (summary: {
    leadName: string;
    callStatus: CrmCallStatus;
    advanced: boolean;
    note?: string;
  }) => void;
  onError: (msg: string) => void;
  onSwitchToAllLeads: () => void;
}

export function CrmCallQueue({
  leads,
  currentUserEmail,
  canWrite,
  canCallAction,
  onSavedCall,
  onError,
  onSwitchToAllLeads,
}: CrmCallQueueProps) {
  const [queueMode, setQueueMode] = useState<"pending" | "all">("pending");
  const [activeLeadId, setActiveLeadId] = useState<string>("");
  const [draftForLeadId, setDraftForLeadId] = useState<string>("");
  const [draftCallStatus, setDraftCallStatus] = useState<CrmCallStatus>("Not Called");
  const [draftStatus, setDraftStatus] = useState<CrmStatus>("New");
  const [draftNote, setDraftNote] = useState<string>("");
  const [saving, setSaving] = useState(false);

  const prioritizedLeads = useMemo(() => {
    const myEmail = currentUserEmail.trim().toLowerCase();
    return [...leads].sort((a, b) => {
      const aMine = Boolean(a.assignedToEmail) && a.assignedToEmail?.toLowerCase() === myEmail;
      const bMine = Boolean(b.assignedToEmail) && b.assignedToEmail?.toLowerCase() === myEmail;
      if (aMine !== bMine) return aMine ? -1 : 1;
      const aPending = (a.callStatus || "Not Called") === "Not Called";
      const bPending = (b.callStatus || "Not Called") === "Not Called";
      if (aPending !== bPending) return aPending ? -1 : 1;
      return 0;
    });
  }, [leads, currentUserEmail]);

  const pendingLeads = useMemo(
    () => prioritizedLeads.filter((l) => (l.callStatus || "Not Called") === "Not Called"),
    [prioritizedLeads]
  );

  const queueList = queueMode === "pending" ? pendingLeads : prioritizedLeads;

  const currentIndex = useMemo(() => {
    if (queueList.length === 0) return -1;
    const found = queueList.findIndex((l) => l.id === activeLeadId);
    return found >= 0 ? found : 0;
  }, [queueList, activeLeadId]);

  const currentLead = currentIndex >= 0 ? queueList[currentIndex] : null;

  const effectiveCallStatus: CrmCallStatus =
    currentLead && draftForLeadId === currentLead.id
      ? draftCallStatus
      : ((currentLead?.callStatus as CrmCallStatus) || "Not Called");

  const effectiveStatus: CrmStatus =
    currentLead && draftForLeadId === currentLead.id
      ? draftStatus
      : (currentLead?.status || "New");

  const effectiveNote: string =
    currentLead && draftForLeadId === currentLead.id ? draftNote : "";

  const ensureDraftSeeded = (lead: CrmLeadRecord) => {
    if (draftForLeadId !== lead.id) {
      setDraftForLeadId(lead.id);
      setDraftCallStatus((lead.callStatus as CrmCallStatus) || "Not Called");
      setDraftStatus(lead.status || "New");
      setDraftNote("");
    }
  };

  const selectLeadAtIndex = (idx: number) => {
    if (queueList.length === 0) return;
    const safeIdx = ((idx % queueList.length) + queueList.length) % queueList.length;
    const next = queueList[safeIdx];
    if (next) {
      setActiveLeadId(next.id);
      setDraftForLeadId(next.id);
      setDraftCallStatus((next.callStatus as CrmCallStatus) || "Not Called");
      setDraftStatus(next.status || "New");
      setDraftNote("");
    }
  };

  const handleSaveCall = async (advanceToNext: boolean) => {
    if (!currentLead || !canCallAction) return;
    const cleanNote = effectiveNote.trim();
    const targetCall = effectiveCallStatus;
    const targetStatus = effectiveStatus;

    const currentPos = queueList.findIndex((l) => l.id === currentLead.id);
    let nextCandidateId = "";
    if (advanceToNext && queueList.length > 1) {
      const remainingPool =
        queueMode === "pending" && targetCall !== "Not Called"
          ? queueList.filter((l) => l.id !== currentLead.id)
          : queueList;
      if (remainingPool.length > 0) {
        const nextIdx =
          queueMode === "pending" && targetCall !== "Not Called"
            ? currentPos % remainingPool.length
            : (currentPos + 1) % remainingPool.length;
        nextCandidateId = remainingPool[nextIdx]?.id || remainingPool[0].id;
      }
    }

    setSaving(true);
    const res = canWrite
      ? await adminActions.updateCrmLead(currentLead.id, {
          callStatus: targetCall,
          status: targetStatus,
          ...(cleanNote ? { appendNote: cleanNote } : {}),
        })
      : await adminActions.updateCrmCallStatus(currentLead.id, {
          callStatus: targetCall,
          status: targetStatus,
          ...(cleanNote ? { appendNote: cleanNote } : {}),
        });
    setSaving(false);

    if (!res.ok) {
      onError(res.error || `Failed to save call update for ${currentLead.fullName}.`);
      return;
    }

    setDraftNote("");
    setDraftForLeadId("");
    if (advanceToNext && nextCandidateId) {
      setActiveLeadId(nextCandidateId);
    }

    onSavedCall({
      leadName: currentLead.fullName,
      callStatus: targetCall,
      advanced: advanceToNext,
      ...(cleanNote ? { note: cleanNote } : {}),
    });
  };

  const completedCount = leads.length - pendingLeads.length;
  const progressPct =
    leads.length > 0 ? Math.round((completedCount / leads.length) * 100) : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* Queue Header & Mode Switcher */}
      <div className="adm-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setQueueMode("pending");
                setActiveLeadId("");
              }}
              className={cn(
                "cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition-all",
                queueMode === "pending"
                  ? "adm-pill-active"
                  : "adm-surface-muted adm-text-muted border hover:border-[var(--eq-accent)]"
              )}
            >
              Pending Calls ({pendingLeads.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setQueueMode("all");
                setActiveLeadId("");
              }}
              className={cn(
                "cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition-all",
                queueMode === "all"
                  ? "adm-pill-active"
                  : "adm-surface-muted adm-text-muted border hover:border-[var(--eq-accent)]"
              )}
            >
              All Assigned &amp; Pool ({prioritizedLeads.length})
            </button>
          </div>
          <p className="adm-text-subtle text-[11px]">
            Called {completedCount} of {leads.length} lead{leads.length === 1 ? "" : "s"} ({progressPct}%)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={queueList.length <= 1}
            onClick={() => selectLeadAtIndex(currentIndex - 1)}
            className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border px-3 text-xs font-semibold disabled:opacity-45"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Prev</span>
          </button>
          <span className="font-mono-num adm-text-subtle min-w-[74px] text-center text-xs font-bold">
            {queueList.length > 0 ? `${currentIndex + 1} / ${queueList.length}` : "0 / 0"}
          </span>
          <button
            type="button"
            disabled={queueList.length <= 1}
            onClick={() => selectLeadAtIndex(currentIndex + 1)}
            className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border px-3 text-xs font-semibold disabled:opacity-45"
          >
            <span>Skip / Next</span>
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Single Focused Lead Card */}
      {!currentLead ? (
        <div className="adm-card rounded-2xl border p-8 text-center">
          <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="text-base font-bold">
            {leads.length === 0
              ? "No Leads Available in CRM Yet"
              : "All Pending Calls Completed!"}
          </h3>
          <p className="adm-text-subtle mx-auto mt-1 max-w-md text-xs leading-relaxed">
            {leads.length === 0
              ? "Leads added by Admin or assigned to your account will appear here one by one."
              : "You have logged call outcomes for every lead in your pending queue. You can review called leads or open the full All Leads tab."}
          </p>
          {leads.length > 0 && (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setQueueMode("all")}
                className="adm-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
              >
                <span>Browse All {leads.length} Leads</span>
              </button>
              <button
                type="button"
                onClick={onSwitchToAllLeads}
                className="adm-surface-muted inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-4 text-xs font-semibold"
              >
                <ListFilter className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open All Leads Table</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="adm-card relative overflow-hidden rounded-2xl border p-5 sm:p-6">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[3px]"
            style={{
              backgroundImage:
                "linear-gradient(90deg, var(--eq-accent), var(--eq-secondary), var(--eq-gold))",
            }}
          />

          {/* Lead Identity + Direct Dial */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--eq-border)] pb-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-num text-xs font-bold text-[var(--eq-accent)]">
                  {currentLead.id}
                </span>
                <span className="adm-text-subtle text-[11px]">
                  · {formatShortDate(currentLead.createdAt)} · {currentLead.source}
                </span>
                {currentLead.assignedToEmail &&
                currentLead.assignedToEmail.toLowerCase() ===
                  currentUserEmail.trim().toLowerCase() ? (
                  <span className="rounded-full border border-sky-500/35 bg-sky-500/12 px-2 py-0.5 text-[10.5px] font-bold text-sky-700 dark:text-sky-300">
                    Assigned to You
                  </span>
                ) : (
                  <span className="adm-surface-muted adm-text-subtle rounded-full border px-2 py-0.5 text-[10.5px] font-semibold">
                    {currentLead.assignedToName
                      ? `Assigned: ${currentLead.assignedToName}`
                      : "Shared Pool"}
                  </span>
                )}
                <StatusBadge status={currentLead.status} />
              </div>

              <h3 className="text-xl font-bold tracking-tight">{currentLead.fullName}</h3>
              <p className="adm-text-subtle flex flex-wrap items-center gap-2 text-sm">
                <Building2 className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
                <span className="font-medium">{currentLead.company || "Independent / External"}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {getDialablePhone(currentLead.phone) && (
                <a
                  href={`tel:${getDialablePhone(currentLead.phone)}`}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-500/25 dark:text-emerald-300"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  <span>Call {getDialablePhone(currentLead.phone)}</span>
                </a>
              )}
              {currentLead.email && (
                <a
                  href={`mailto:${currentLead.email}`}
                  className="adm-surface-muted inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold hover:border-[var(--eq-accent)]"
                >
                  <Mail className="h-3.5 w-3.5 text-[var(--eq-accent)]" aria-hidden="true" />
                  <span>{currentLead.email}</span>
                </a>
              )}
            </div>
          </div>

          {/* Contact & Address / Current Note */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="adm-surface-muted rounded-xl border p-3.5 text-xs">
              <p className="adm-text-muted text-[10.5px] font-semibold uppercase">Phone Number(s)</p>
              <p className="font-mono-num mt-1 text-sm font-semibold">
                {currentLead.phone || "No phone listed"}
              </p>
            </div>
            <div className="adm-surface-muted rounded-xl border p-3.5 text-xs">
              <p className="adm-text-muted text-[10.5px] font-semibold uppercase">
                Current Notes / Details
              </p>
              <p className="mt-1 leading-relaxed">
                {currentLead.notes || "No prior note recorded yet."}
              </p>
            </div>
          </div>

          {/* Interactive Call Action & Notes Form */}
          <div className="mt-5 space-y-4 border-t border-[var(--eq-border)] pt-5">
            <div>
              <label className="adm-text-subtle mb-2 block text-xs font-bold tracking-wider uppercase">
                1. Call Outcome (Did the call connect?)
              </label>
              <div className="flex flex-wrap gap-2">
                {CRM_CALL_STATUS_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    disabled={!canCallAction || saving}
                    onClick={() => {
                      ensureDraftSeeded(currentLead);
                      setDraftCallStatus(option);
                      if (
                        option === "Call Connected" &&
                        effectiveStatus === "New"
                      ) {
                        setDraftStatus("Contacted");
                      }
                    }}
                    className={cn(
                      "cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-all disabled:opacity-50",
                      callPillTone(option, effectiveCallStatus === option)
                    )}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="crm-queue-status"
                  className="adm-text-subtle block text-xs font-bold tracking-wider uppercase"
                >
                  2. Lead Stage
                </label>
                <select
                  id="crm-queue-status"
                  disabled={!canCallAction || saving}
                  value={effectiveStatus}
                  onChange={(e) => {
                    ensureDraftSeeded(currentLead);
                    setDraftStatus(e.target.value as CrmStatus);
                  }}
                  className="adm-surface-muted mt-1.5 h-10 w-full rounded-xl border px-3 text-xs font-semibold"
                >
                  {CRM_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="crm-queue-note"
                  className="adm-text-subtle flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>3. Call Notes &amp; Action Taken</span>
                </label>
                <textarea
                  id="crm-queue-note"
                  rows={3}
                  disabled={!canCallAction || saving}
                  placeholder="Write what happened on the call, action taken, requirement, or callback time..."
                  value={effectiveNote}
                  onChange={(e) => {
                    ensureDraftSeeded(currentLead);
                    setDraftNote(e.target.value);
                  }}
                  className="adm-surface-muted mt-1.5 w-full rounded-xl border p-3 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--eq-border)] pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => selectLeadAtIndex(currentIndex + 1)}
                className="adm-surface-muted inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-4 text-xs font-semibold disabled:opacity-50"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Skip Lead</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!canCallAction || saving}
                  onClick={() => void handleSaveCall(false)}
                  className="adm-surface-muted inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-4 text-xs font-semibold hover:border-[var(--eq-accent)] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>{saving ? "Saving..." : "Save Current"}</span>
                </button>
                <button
                  type="button"
                  disabled={!canCallAction || saving}
                  onClick={() => void handleSaveCall(true)}
                  className="adm-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-5 text-xs font-semibold disabled:opacity-50"
                >
                  <span>{saving ? "Saving..." : "Save & Next Lead"}</span>
                  <ArrowRight className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
