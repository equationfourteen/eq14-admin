"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

interface DetailDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function DetailDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: DetailDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <button
        type="button"
        aria-label="Close detail dialog"
        onClick={onClose}
        className="fixed inset-0 cursor-pointer bg-slate-950/60 backdrop-blur-sm"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="adm-card relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-[0_32px_90px_-15px_rgba(15,23,42,0.55)] sm:rounded-3xl"
      >
        <div
          className="h-[3px] w-full shrink-0"
          style={{
            backgroundImage:
              "linear-gradient(90deg, var(--eq-gold), var(--eq-accent), var(--eq-secondary))",
          }}
        />
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--eq-border)] px-5 py-4 sm:px-7 sm:py-5">
          <div className="min-w-0">
            {subtitle && (
              <p className="font-mono-num adm-accent-text text-[11px] font-semibold tracking-wider uppercase">
                {subtitle}
              </p>
            )}
            <h2 className="mt-0.5 truncate text-lg font-bold tracking-tight sm:text-xl">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="adm-surface-muted adm-accent-border inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          {children}
        </div>
      </aside>
    </div>
  );
}
