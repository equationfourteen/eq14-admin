import type { AdminUserRecord, PermissionKey, RoleName } from "@/types/admin";

export interface PermissionModuleDef {
  id: string;
  label: string;
  description: string;
  readPerm?: PermissionKey;
  writePerm?: PermissionKey;
}

export const PERMISSION_MODULES: PermissionModuleDef[] = [
  {
    id: "overview",
    label: "Command Overview",
    description: "KPI summary, weekly velocity chart, and audit feed",
    readPerm: "overview:view",
  },
  {
    id: "inquiries",
    label: "Training Inquiries",
    description: "Corporate training pipeline, notes, and exports",
    readPerm: "inquiries:read",
    writePerm: "inquiries:write",
  },
  {
    id: "messages",
    label: "Contact Messages",
    description: "Direct website contact form submissions & replies",
    readPerm: "messages:read",
    writePerm: "messages:write",
  },
  {
    id: "events",
    label: "Event Requests",
    description: "Corporate Canvas event briefs and venue holds",
    readPerm: "events:read",
    writePerm: "events:write",
  },
  {
    id: "faculty",
    label: "Resource Network",
    description: "Facilitator / trainer network applications",
    readPerm: "faculty:read",
    writePerm: "faculty:write",
  },
  {
    id: "crm",
    label: "CRM (External Leads)",
    description: "Add & manage external leads (name, company, number, email, notes) with IAM team audit",
    readPerm: "crm:read",
    writePerm: "crm:write",
  },
  {
    id: "visitors",
    label: "Visitor Logs",
    description: "Live IP, device, page-view timeline & lead correlation",
    readPerm: "visitors:read",
    writePerm: "visitors:write",
  },
  {
    id: "docs",
    label: "Docs & Publications",
    description: "Publish articles, blogs, news, and achievements to /docs",
    readPerm: "docs:read",
    writePerm: "docs:write",
  },
  {
    id: "content",
    label: "Site Content CMS",
    description: "Edit and publish Hero, About, and Contact details",
    readPerm: "content:read",
    writePerm: "content:write",
  },
  {
    id: "seo",
    label: "SEO, AEO & GEO",
    description: "Manage page meta tags, keyword swaps, rankings, FAQs, llms.txt & AI bots",
    readPerm: "seo:read",
    writePerm: "seo:write",
  },
  {
    id: "settings",
    label: "Security & Settings",
    description: "Cooldowns, honeypot spam guard & maintenance banner",
    readPerm: "settings:read",
    writePerm: "settings:write",
  },
  {
    id: "analytics",
    label: "Analytics & Activity",
    description: "View time spent, page analytics, and user activity",
    readPerm: "analytics:read",
    writePerm: "analytics:write",
  },
  {
    id: "iam",
    label: "IAM & Access Control",
    description: "Create admin user IDs, assign roles & revoke access",
    writePerm: "iam:manage",
  },
];

export const ALL_PERMISSION_KEYS: PermissionKey[] = PERMISSION_MODULES.flatMap((m) =>
  [m.readPerm, m.writePerm].filter((p): p is PermissionKey => Boolean(p))
);

export const ROLE_POLICY_META: Record<
  RoleName,
  {
    label: string;
    shortDesc: string;
    badgeTone: string;
    permissions: PermissionKey[];
  }
> = {
  super_admin: {
    label: "Super Admin",
    shortDesc: "Unrestricted full access including IAM user & policy administration.",
    badgeTone:
      "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300",
    permissions: [...ALL_PERMISSION_KEYS],
  },
  operations_manager: {
    label: "Operations Manager",
    shortDesc: "Manage Training, Contact, Event & Faculty pipelines + view Visitor Logs.",
    badgeTone:
      "bg-sky-500/15 text-sky-700 border-sky-500/30 dark:bg-sky-500/20 dark:text-sky-300",
    permissions: [
      "overview:view",
      "inquiries:read",
      "inquiries:write",
      "messages:read",
      "messages:write",
      "events:read",
      "events:write",
      "faculty:read",
      "faculty:write",
      "visitors:read",
    ],
  },
  content_editor: {
    label: "Content & Docs Editor",
    shortDesc: "Publish Docs & Publications and edit Site Builder, Content CMS & SEO.",
    badgeTone:
      "bg-teal-500/15 text-teal-700 border-teal-500/30 dark:bg-teal-500/20 dark:text-teal-300",
    permissions: [
      "overview:view",
      "docs:read",
      "docs:write",
      "content:read",
      "content:write",
      "seo:read",
      "seo:write",
    ],
  },
  analyst_viewer: {
    label: "Read-Only Auditor",
    shortDesc: "View dashboards, submissions, docs & analytics with zero edit power.",
    badgeTone:
      "bg-slate-500/12 text-slate-700 border-slate-400/30 dark:bg-slate-500/22 dark:text-slate-300",
    permissions: [
      "overview:view",
      "inquiries:read",
      "messages:read",
      "events:read",
      "faculty:read",
      "visitors:read",
      "docs:read",
      "content:read",
      "seo:read",
      "settings:read",
    ],
  },
  custom: {
    label: "Custom Policy",
    shortDesc: "Granular per-module Read and Manage permissions selected manually.",
    badgeTone:
      "bg-indigo-500/15 text-indigo-700 border-indigo-500/30 dark:bg-indigo-500/20 dark:text-indigo-300",
    permissions: ["overview:view"],
  },
};

export const ROUTE_PERMISSIONS: Record<string, PermissionKey> = {
  "/": "overview:view",
  "/inquiries": "inquiries:read",
  "/messages": "messages:read",
  "/events": "events:read",
  "/faculty": "faculty:read",
  "/crm": "crm:read",
  "/visitors": "visitors:read",
  "/docs": "docs:read",
  "/content": "content:read",
  "/site-builder": "content:read",
  "/seo": "seo:read",
  "/email": "settings:write",
  "/settings": "settings:read",
  "/users": "iam:manage",
};

export function userHasPermission(
  user: AdminUserRecord | null | undefined,
  permission: PermissionKey
): boolean {
  if (!user) return false;
  if (user.isRoot || user.permissions.includes("*")) return true;
  return user.permissions.includes(permission);
}
