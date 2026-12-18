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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="adm-card h-36 animate-pulse rounded-2xl border p-5" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="adm-card h-72 animate-pulse rounded-2xl border p-5 lg:col-span-7" />
        <div className="adm-card h-72 animate-pulse rounded-2xl border p-5 lg:col-span-5" />
      </div>
      <span className="sr-only">Loading admin view</span>
    </div>
  );
}
