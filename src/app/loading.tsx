import React from "react";

export default function AdminLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading admin workspace"
      className="mx-auto max-w-7xl space-y-5"
    >
      <div className="adm-card h-20 animate-pulse rounded-2xl border p-5" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="adm-card h-28 animate-pulse rounded-2xl border p-4" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="adm-card h-56 animate-pulse rounded-2xl border p-4" />
        <div className="adm-card h-56 animate-pulse rounded-2xl border p-4" />
      </div>
      <span className="sr-only">Loading admin view</span>
    </div>
  );
}
