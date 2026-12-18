"use client";

import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const CHECK_EVENT = "eq14-server-status-check";

type ServerStatus = "checking" | "live" | "offline";

export function ServerStatusChip() {
  const [status, setStatus] = useState<ServerStatus>("checking");
  const [lastChecked, setLastChecked] = useState("");

  useEffect(() => {
    let mounted = true;

    const check = async () => {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 4000);
      try {
        const res = await fetch(`${API_BASE}/api/health`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!mounted) return;
        setStatus(res.ok ? "live" : "offline");
        setLastChecked(
          new Date().toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          })
        );
      } catch {
        if (!mounted) return;
        setStatus("offline");
        setLastChecked("");
      } finally {
        window.clearTimeout(timeout);
      }
    };

    void check();
    const interval = window.setInterval(() => void check(), 15000);
    window.addEventListener(CHECK_EVENT, check);
    return () => {
      mounted = false;
      window.clearInterval(interval);
      window.removeEventListener(CHECK_EVENT, check);
    };
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      title={`Backend API: ${API_BASE}${lastChecked ? ` · checked ${lastChecked}` : ""}`}
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors sm:h-11 sm:px-3",
        status === "live"
          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : status === "offline"
            ? "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300"
            : "border-[var(--eq-border)] bg-[var(--eq-surface-muted)] adm-text-muted"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-2 w-2 shrink-0 rounded-full",
          status === "live"
            ? "bg-emerald-500 adm-live-dot"
            : status === "offline"
              ? "bg-rose-500"
              : "bg-slate-400 animate-pulse"
        )}
      />
      <span className="flex min-w-0 flex-col items-start leading-none">
        <span className="text-[9px] font-semibold uppercase tracking-[0.12em] opacity-70">Status</span>
        <span className="mt-0.5 truncate">
          {status === "live" ? "Server Live" : status === "offline" ? "Server Offline" : "Checking..."}
        </span>
      </span>
      {status === "live" && lastChecked && (
        <span className="adm-text-subtle hidden font-mono-num lg:inline">{lastChecked}</span>
      )}
    </div>
  );
}
