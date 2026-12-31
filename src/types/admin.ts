export type InquiryStatus = "New" | "In Review" | "Proposal Sent" | "Confirmed" | "Archived";
export type GeneralInquiryStatus = "New" | "Replied" | "Archived";
export type EventStatus = "New" | "Scoping" | "Venue Hold" | "Confirmed" | "Archived";
export type FacultyStatus = "Pending Review" | "Shortlisted" | "Interviewed" | "Onboarded" | "Declined";
export type CrmStatus = "New" | "Contacted" | "Qualified" | "Proposal Sent" | "Converted" | "Lost";
export type CrmCallStatus =
  | "Not Called"
  | "Call Connected"
  | "Call Not Connected"
  | "No Answer"
  | "Busy / Callback"
  | "Switched Off"
  | "Wrong Number";
export type DocsCategory = "Article" | "Blog" | "News" | "Achievement" | "Update";

export interface CrmNoteEntry {
  id: string;
  authorName: string;
  authorEmail: string;
  action: string;
  note: string;
  createdAt: string;
}

export interface CrmLeadRecord {
  id: string;
  fullName: string;
  company: string;
  phone: string;
  email: string;
  source: string;
  status: CrmStatus;
  callStatus?: CrmCallStatus;
  notes: string;
  noteHistory: CrmNoteEntry[];
  createdById: string;
  createdByName: string;
  createdByEmail: string;
  updatedByName: string;
  updatedByEmail: string;
  assignedToId?: string;
  assignedToName?: string;
  assignedToEmail?: string;
  createdAt: string;
  updatedAt: string;
}
export type DocsStatus = "Published" | "Draft" | "Archived";

export interface GeneralInquiryRecord {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  message: string;
  status: GeneralInquiryStatus;
  notes: string;
  createdAt: string;
}

export interface TrainingInquiryRecord {
  id: string;
  fullName: string;
  company: string;
  email: string;
  phone: string;
  designation: string;
  industry: string;
  employees: string;
  trainingRequired: string;
  topics: string;
  trainingMode: "Online" | "Offline" | "Hybrid";
  location: string;
  expectedDate: string;
  duration: string;
  message: string;
  status: InquiryStatus;
  notes: string;
  createdAt: string;
}

export interface EventInquiryRecord {
  id: string;
  fullName: string;
  company: string;
  email: string;
  phone: string;
  designation: string;
  eventType: string;
  attendees: string;
  preferredDate: string;
  location: string;
  duration: string;
  budgetRange: string;
  message: string;
  status: EventStatus;
  notes: string;
  createdAt: string;
}

export interface ResourcePersonRecord {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  currentLocation: string;
  currentDesignation: string;
  currentOrganization: string;
  totalExperience: string;
  trainingExperience: string;
  expertise: string;
  topics: string;
  industries: string;
  engagementType: "Trainer" | "Consultant" | "Guest Faculty" | "Industry Expert";
  trainingMode: "Online" | "Offline" | "Hybrid";
  availability: string;
  linkedin: string;
  resumeFileName: string;
  bio: string;
  status: FacultyStatus;
  notes: string;
  createdAt: string;
}

export type DocsCoverPosition =
  | "top-banner"
  | "hero-wide"
  | "left-split"
  | "right-split"
  | "compact-inline"
  | "none";

export interface DocsGalleryImage {
  id: string;
  url: string;
  caption?: string;
  layout?: "grid" | "full-width" | "left-float" | "right-float";
}

export interface DocsItem {
  id: string;
  category: DocsCategory;
  slug: string;
  title: string;
  summary: string;
  content: string;
  author: string;
  tag: string;
  coverImageUrl: string;
  coverPosition?: DocsCoverPosition;
  galleryImages?: DocsGalleryImage[];
  publishedDate: string;
  featured: boolean;
  showInUpdates?: boolean;
  status: DocsStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminSettings {
  contactEmail: string;
  webhookEndpoint: string;
  enableHoneypot: boolean;
  rateLimitSeconds: number;
  maintenanceBanner: boolean;
  maintenanceMessage: string;
  emailConfig?: EmailConfig;
}

export interface EmailConfig {
  mode: "smtp" | "oauth";
  rateLimitSeconds?: number;
  smtp?: SmtpConfig;
  oauth?: OauthConfig;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean; // use TLS/SSL
  username: string;
  password: string;
  fromName?: string;
  fromEmail?: string;
  imapHost?: string;
  imapPort?: number;
}

export interface OauthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  refreshToken: string;
  provider: "zoho" | "google" | "other";
  fromName?: string;
  fromEmail?: string;
}

export type EmailQueueStatus = "queued" | "sending" | "sent" | "rejected" | "failed";

export interface EmailQueueStats {
  total: number;
  sent: number;
  queued: number;
  rejected: number;
  remaining: number;
}

export interface EmailQueueItem {
  id: string;
  recipientEmail: string;
  recipientName: string;
  company: string;
  contextSummary: string;
  subject: string;
  body: string;
  status: EmailQueueStatus;
  approved: boolean;
  sourceFile: string;
  aiEngine: string;
  error: string;
  createdAt: string;
  sentAt: string;
  createdBy: string;
}

export interface AiDraftContactInput {
  email: string;
  name?: string;
  company?: string;
  role?: string;
  industry?: string;
  city?: string;
  notes?: string;
  extraFields?: Record<string, string>;
}

export interface EmailAttachmentInput {
  filename: string;
  contentBase64: string;
  contentType: string;
  size?: number;
}

export interface EmailTemplateRecord {
  id: string;
  name: string;
  category: string;
  subject: string;
  htmlBody: string;
  accentColor: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface ImapInboxMessage {
  id: string;
  uid: string;
  fromName: string;
  fromEmail: string;
  to: string;
  subject: string;
  body: string;
  snippet: string;
  receivedAt: string;
  unread: boolean;
}

export interface SiteHeroContent {
  headlineLines: string[];
  supportingCopy: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
}

export interface SiteAboutContent {
  eyebrow: string;
  title: string;
  statementParagraphs: string[];
  updatesEnabled?: boolean;
  updatesHeading?: string;
  updatesCategoryFilter?: "All" | DocsCategory;
  updatesMaxItems?: number;
  updatesSpeedSeconds?: number;
}

export interface SiteContactContent {
  email: string;
  phone: string;
  address: string;
}

export interface SiteContent {
  hero: SiteHeroContent;
  about: SiteAboutContent;
  contact: SiteContactContent;
}

export interface DailyActivityPoint {
  dateKey: string;
  label: string;
  training: number;
  events: number;
  faculty: number;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
}

export type RoleName =
  | "super_admin"
  | "operations_manager"
  | "content_editor"
  | "analyst_viewer"
  | "custom";

export type PermissionKey =
  | "overview:view"
  | "inquiries:read"
  | "inquiries:write"
  | "messages:read"
  | "messages:write"
  | "events:read"
  | "events:write"
  | "faculty:read"
  | "faculty:write"
  | "crm:read"
  | "crm:write"
  | "visitors:read"
  | "visitors:write"
  | "docs:read"
  | "docs:write"
  | "content:read"
  | "content:write"
  | "seo:read"
  | "seo:write"
  | "settings:read"
  | "settings:write"
  | "analytics:read"
  | "analytics:write"
  | "iam:manage";

export interface AdminUserRecord {
  id: string;
  fullName: string;
  email: string;
  roleName: RoleName;
  permissions: string[];
  isActive: boolean;
  isRoot: boolean;
  lastLoginAt: string;
  createdBy: string;
  createdAt: string;
  avatarUrl: string;
  activeSeconds: number;
  lastSeenAt: string;
  lastPagePath: string;
}

export interface VisitorPageViewRecord {
  id: string;
  pagePath: string;
  pageTitle: string;
  timeSpentSeconds: number;
  viewedAt: string;
}

export interface VisitorSessionRecord {
  sessionId: string;
  ipAddress: string;
  country: string;
  city: string;
  deviceType: string;
  browser: string;
  os: string;
  userAgent: string;
  referrer: string;
  landingPage: string;
  lastPage: string;
  pageCount: number;
  totalTimeSeconds: number;
  leadId: string;
  leadType: string;
  leadName: string;
  leadEmail: string;
  leadPhone: string;
  leadCompany: string;
  consentGiven: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  pageViews: VisitorPageViewRecord[];
}

export type SeoKeywordStatus = "active" | "performing" | "underperforming" | "paused";

export interface SeoKeywordEntry {
  keyword: string;
  status: SeoKeywordStatus;
  source: "manual" | "gsc" | "utm" | "trend" | "referrer";
  impressions: number;
  clicks: number;
  position: number | null;
  ctr: number;
  replacedFrom?: string;
  updatedAt: string;
}

export interface SeoPageConfig {
  path: string;
  label: string;
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  indexable: boolean;
  follow: boolean;
  priority: number;
  changeFrequency: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  keywords: SeoKeywordEntry[];
}

export interface SeoFaqItem {
  question: string;
  answer: string;
}

export interface SeoFaqCollection {
  eyebrow: string;
  heading: string;
  subheading: string;
  path: string;
  items: SeoFaqItem[];
}

export interface SeoConfig {
  pages: SeoPageConfig[];
  aeo: {
    organization: {
      name: string;
      legalName: string;
      slogan: string;
      description: string;
      email: string;
      phone: string;
      streetAddress: string;
      addressLocality: string;
      addressCountry: string;
      areaServed: string;
    };
    faqs: {
      home: SeoFaqCollection;
      training: SeoFaqCollection;
      canvas: SeoFaqCollection;
    };
  };
  geo: {
    llmsTxt: string;
    aiCrawlers: Array<{ userAgent: string; allow: boolean }>;
    rebuildWebhookUrl: string;
  };
  gscConfig?: {
    connected: boolean;
    siteUrl: string;
    lastSyncedAt: string;
  };
  ga4Config?: {
    connected: boolean;
    propertyId: string;
    measurementId: string;
    lastSyncedAt: string;
  };
}

export interface Ga4InsightsSummary {
  propertyId: string;
  measurementId: string;
  days: number;
  fetchedAt: string;
  totals: {
    activeUsers: number;
    sessions: number;
    pageViews: number;
    avgSessionDurationSec: number;
    engagementRate: number;
  };
  topPages: Array<{
    pagePath: string;
    pageViews: number;
    activeUsers: number;
    avgDurationSec: number;
  }>;
  channels: Array<{
    channel: string;
    sessions: number;
    activeUsers: number;
  }>;
  countries?: Array<{
    country: string;
    sessions: number;
    activeUsers: number;
    pageViews: number;
  }>;
  dailyTrend?: Array<{
    dateKey: string;
    label: string;
    sessions: number;
    activeUsers: number;
    pageViews: number;
  }>;
  devices?: Array<{
    device: string;
    sessions: number;
    activeUsers: number;
  }>;
  cities?: Array<{
    city: string;
    country: string;
    sessions: number;
    activeUsers: number;
  }>;
}

export interface SeoKeywordMetricRow {
  id: string;
  keyword: string;
  pagePath: string;
  source: string;
  impressions: number;
  clicks: number;
  position: number | null;
  ctr: number;
  lastSeenAt: string;
}

export interface SeoIntegrationHealth {
  databaseProvider: "google-sheets" | "local-file" | string;
  spreadsheetId: string;
  serviceAccountEmail: string;
  googleError: string;
  gscSiteUrl: string;
  ga4MeasurementId: string;
  ga4PropertyId: string;
  hasEnvGscToken: boolean;
  hasEnvGa4Token: boolean;
}

export interface GscInsightsSummary {
  siteUrl: string;
  days: number;
  fetchedAt: string;
  totals: {
    clicks: number;
    impressions: number;
    ctr: number;
    position: number | null;
  };
  topPages: Array<{
    pagePath: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number | null;
  }>;
  dailyTrend?: Array<{
    dateKey: string;
    label: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number | null;
  }>;
  sitemaps: Array<{
    path: string;
    lastSubmitted: string;
    lastDownloaded: string;
    warnings: number;
    errors: number;
    submitted: number;
    indexed: number;
  }>;
}

export interface SeoInsightsSummary {
  keywordMetrics: SeoKeywordMetricRow[];
  referrerBreakdown: Array<{ channel: string; sessions: number; leads: number }>;
  countryBreakdown?: Array<{ country: string; sessions: number; leads: number; topCity: string }>;
  cityBreakdown?: Array<{ city: string; country: string; sessions: number; leads: number }>;
  deviceBreakdown?: Array<{ device: string; sessions: number; leads: number }>;
  browserBreakdown?: Array<{ browser: string; sessions: number }>;
  botBreakdown?: Array<{ bot: string; hits: number; category: "ai" | "search" | "automation" | string }>;
  hourlyActivity?: Array<{ hour: number; label: string; sessions: number }>;
  dailySessions?: Array<{ dateKey: string; label: string; sessions: number; leads: number }>;
  pagePerformance: Array<{ pagePath: string; views: number; avgTimeSeconds: number; leads: number }>;
  capturedQueries: Array<{ query: string; pagePath: string; source: string; hits: number; leads: number }>;
  totalTrackedSessions: number;
  ga4Insights?: Ga4InsightsSummary | null;
  gscInsights?: GscInsightsSummary | null;
  integrationHealth?: SeoIntegrationHealth;
}

export interface SeoEndpointVerification {
  checkedAt: string;
  siteOrigin: string;
  checks: {
    robotsTxt: { ok: boolean; status: number; allowedDirectives: number };
    llmsTxt: { ok: boolean; status: number; bytes: number };
    sitemapXml: { ok: boolean; status: number; urls: number };
    faqSchema: { ok: boolean };
    orgSchema: { ok: boolean };
    ga4Tag: { ok: boolean };
  };
}

export interface MarketTrendSuggestion {
  keyword: string;
  seed: string;
  rankOrder: number;
  alreadyTargeted: boolean;
  source: string;
}
