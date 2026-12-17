import React from "react";

interface EmptyStateProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="adm-card rounded-2xl border border-dashed px-6 py-12 text-center">
      <div className="adm-surface-muted mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl border text-[#0369A1]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-sm font-bold">{title}</h3>
      <p className="adm-text-subtle mx-auto mt-1 max-w-md text-xs leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
