"use client";

import React from "react";
import { MailWorkspace } from "@/components/bulk-email/MailWorkspace";
import { usePermission } from "@/lib/adminStore";

export default function EmailPage() {
  const canWrite = usePermission("settings:write");

  if (!canWrite) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="adm-card rounded-2xl border p-8 text-center text-xs">
          <p className="adm-text-subtle">
            Mail &amp; Inbox requires <code className="font-mono">settings:write</code> permission.
          </p>
        </div>
      </div>
    );
  }

  return <MailWorkspace />;
}
