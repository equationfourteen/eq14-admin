import type { AiDraftContactInput, EmailAttachmentInput } from "@/types/admin";

export interface BuiltinEmailTemplate {
  id: string;
  name: string;
  category: string;
  accentColor: string;
  subject: string;
  htmlBody: string;
}

export interface HtmlLayoutDesignInput {
  accentColor: string;
  eyebrow: string;
  headline: string;
  greeting: string;
  intro: string;
  highlightsText: string;
  ctaLabel: string;
  ctaUrl: string;
  signOff: string;
}

export const MAX_ATTACHMENTS = 5;
export const MAX_TOTAL_ATTACHMENT_BYTES = 8 * 1024 * 1024;
export const MAX_SINGLE_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export function escapeHtmlText(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatFileSize(bytes?: number): string {
  const b = Number(bytes || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export function sanitizeHexColor(color?: string): string {
  const raw = String(color || "").trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(raw) ? raw : "#0369a1";
}

export function sanitizeCtaUrl(url?: string): string {
  const raw = String(url || "").trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  return "https://www.equation14.com/contact";
}

export function buildDesignedHtmlEmail(input: HtmlLayoutDesignInput): string {
  const accent = sanitizeHexColor(input.accentColor);
  const eyebrow = escapeHtmlText(input.eyebrow || "EQ14 CORPORATE ADVISORY");
  const headline = escapeHtmlText(
    input.headline || "Strengthening Leadership & Organisational Readiness"
  );
  const greeting = escapeHtmlText(input.greeting || "Hello {{first_name}},");
  const introParagraphs = String(input.intro || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const bulletLines = String(input.highlightsText || "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean);
  const ctaLabel = escapeHtmlText(input.ctaLabel || "Schedule a 15-Minute Discovery Call");
  const ctaUrl = escapeHtmlText(sanitizeCtaUrl(input.ctaUrl));
  const signOff = escapeHtmlText(input.signOff || "Warm regards,\nTeam EQ14 · www.equation14.com")
    .replace(/\n/g, "<br/>");

  const introHtml = (
    introParagraphs.length > 0
      ? introParagraphs
      : [
          "We partner with {{company}} to design high-impact learning journeys, leadership intensives, and AI capability programs tailored to measurable business outcomes.",
        ]
  )
    .map(
      (p) =>
        `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.65;color:#334155;">${escapeHtmlText(
          p
        )}</p>`
    )
    .join("\n              ");

  const bulletsHtml =
    bulletLines.length > 0
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
                <tr>
                  <td style="padding:14px 18px;">
                    <ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.65;color:#1e293b;">
                      ${bulletLines
                        .map((b) => `<li style="margin:4px 0;">${escapeHtmlText(b)}</li>`)
                        .join("\n                      ")}
                    </ul>
                  </td>
                </tr>
              </table>`
      : "";

  const ctaHtml = input.ctaLabel.trim()
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0 8px 0;">
                <tr>
                  <td align="center" style="border-radius:8px;background:${accent};">
                    <a href="${ctaUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-family:Inter,Arial,sans-serif;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">
                      ${ctaLabel}
                    </a>
                  </td>
                </tr>
              </table>`
    : "";

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:24px 12px;font-family:Inter,Arial,sans-serif;">
  <tr>
    <td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
        <tr>
          <td style="height:5px;background:${accent};font-size:0;line-height:0;">&nbsp;</td>
        </tr>
        <tr>
          <td style="padding:26px 28px 18px 28px;border-bottom:1px solid #f1f5f9;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${accent};margin-bottom:6px;">
              ${eyebrow}
            </div>
            <h1 style="margin:0;font-size:21px;line-height:1.3;font-weight:700;color:#0f172a;">
              ${headline}
            </h1>
          </td>
        </tr>
        <tr>
          <td style="padding:24px 28px;">
            <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;font-weight:600;color:#0f172a;">
              ${greeting}
            </p>
            ${introHtml}
            ${bulletsHtml}
            ${ctaHtml}
            <p style="margin:22px 0 0 0;font-size:14px;line-height:1.6;color:#475569;border-top:1px solid #f1f5f9;padding-top:16px;">
              ${signOff}
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;
}

export const STARTER_HTML_TEMPLATES: BuiltinEmailTemplate[] = [
  {
    id: "starter-training",
    name: "Corporate Training Brief",
    category: "Training",
    accentColor: "#0369a1",
    subject: "Customised Corporate L&D & Leadership Programs for {{company}}",
    htmlBody: buildDesignedHtmlEmail({
      accentColor: "#0369a1",
      eyebrow: "EQ14 CORPORATE TRAINING",
      headline: "Leadership & Capability Acceleration for {{company}}",
      greeting: "Hello {{first_name}},",
      intro:
        "At EQ14, we partner with organisations like {{company}} to bridge capability gaps, build first-time and senior leadership pipelines, and accelerate AI adoption across teams.\n\nEvery engagement begins with role-specific diagnostics so your participants walk away with practical frameworks they apply on Monday morning.",
      highlightsText:
        "Executive & Mid-Level Leadership Tracks\nApplied Generative AI & Productivity Labs\nCustomised Competency Mapping & Pre/Post Impact Reports",
      ctaLabel: "Explore Custom Program Options",
      ctaUrl: "https://www.equation14.com/training",
      signOff: "Warm regards,\nTeam EQ14 · Corporate Learning & Transformation",
    }),
  },
  {
    id: "starter-canvas",
    name: "Corporate Canvas Offsite",
    category: "Events & Offsites",
    accentColor: "#0f766e",
    subject: "Curated Executive Offsites & Leadership Retreats — {{company}}",
    htmlBody: buildDesignedHtmlEmail({
      accentColor: "#0f766e",
      eyebrow: "EQ14 CORPORATE CANVAS",
      headline: "Experiential Offsites Designed Around Strategy & Cohesion",
      greeting: "Dear {{first_name}},",
      intro:
        "EQ14 Corporate Canvas designs high-trust leadership retreats, annual townhalls, and cross-functional alignment offsites across curated destinations.\n\nWe manage venue curation, experiential learning modules, and facilitation end-to-end so your leadership team stays focused on strategy.",
      highlightsText:
        "Curated Boutique Resorts & Heritage Venues\nFacilitated Strategy & Innovation Sprints\nEnd-to-End Logistics, AV & Hospitality Desk",
      ctaLabel: "Request Offsite Proposal",
      ctaUrl: "https://www.equation14.com/corporate-canvas",
      signOff: "Best regards,\nEQ14 Corporate Canvas Desk",
    }),
  },
  {
    id: "starter-ai-summit",
    name: "AI & Transformation Pitch",
    category: "AI Consulting",
    accentColor: "#4338ca",
    subject: "Practical AI Transformation Roadmap for {{company}}",
    htmlBody: buildDesignedHtmlEmail({
      accentColor: "#4338ca",
      eyebrow: "EQ14 AI TRANSFORMATION",
      headline: "From AI Curiosity to Measurable Team Velocity",
      greeting: "Hi {{first_name}},",
      intro:
        "Most organisations already have AI tools available, yet adoption stays uneven across functions. Our hands-on AI Transformation Lab helps department heads at {{company}} ship real workflow automations safely.",
      highlightsText:
        "90-Minute Executive Briefing for Decision Makers\nFunction-Wise Prompt & Workflow Playbooks\nGovernance, Privacy & Quality Guardrails",
      ctaLabel: "Book an Executive Briefing",
      ctaUrl: "https://www.equation14.com/contact",
      signOff: "Warm regards,\nEQ14 Advisory Desk · www.equation14.com",
    }),
  },
  {
    id: "starter-followup",
    name: "Clean Executive Follow-Up",
    category: "Follow-Up",
    accentColor: "#1d4ed8",
    subject: "Following up — {{company}} x EQ14",
    htmlBody: `<div style="font-family:Inter,Arial,sans-serif;color:#0f172a;line-height:1.65;max-width:600px;padding:8px 4px;">
  <p style="margin:0 0 12px 0;">Hi {{first_name}},</p>
  <p style="margin:0 0 12px 0;">Following up briefly to see if you had a chance to review our previous note regarding upcoming L&amp;D or team initiatives at <strong>{{company}}</strong>.</p>
  <p style="margin:0 0 16px 0;">Happy to share a short 1-page capability deck or schedule a quick 15-minute call this week.</p>
  <p style="margin:0;color:#475569;">Best regards,<br/><strong style="color:#0f172a;">Team EQ14</strong> · www.equation14.com</p>
</div>`,
  },
];

export function applyPreviewMergeTags(
  template: string,
  contact?: Partial<AiDraftContactInput> | null,
  escapeHtml = false
): string {
  const email = String(contact?.email || "alex.sharma@company.com").trim();
  const rawName = String(contact?.name || "").trim();
  const resolvedName = rawName || "Alex Sharma";
  const firstName = resolvedName.split(/\s+/)[0] || resolvedName;
  const company = String(contact?.company || "").trim() || "Acme Corp";
  const role = String(contact?.role || "").trim() || "HR Leader";

  const formatVal = (val: string) => (escapeHtml ? escapeHtmlText(val) : val);

  return String(template || "").replace(
    /\{\{\s*(name|first_name|company|email|role)\s*\}\}/gi,
    (_match, key) => {
      switch (String(key).toLowerCase()) {
        case "name":
          return formatVal(resolvedName);
        case "first_name":
          return formatVal(firstName);
        case "company":
          return formatVal(company);
        case "email":
          return formatVal(email);
        case "role":
          return formatVal(role);
        default:
          return "";
      }
    }
  );
}

export function buildSandboxedEmailHtml(
  rawBody: string,
  previewContact?: Partial<AiDraftContactInput> | null
): string {
  const trimmed = String(rawBody || "").trim();
  if (!trimmed) {
    return `<!doctype html><html><body style="font-family:Inter,system-ui,sans-serif;color:#64748b;padding:24px;margin:0;font-size:14px;">Nothing written yet. Choose a template or start composing above.</body></html>`;
  }
  const hasHtml = /<[a-z][\w:-]*(?:\s|>)/i.test(trimmed);
  const substituted = applyPreviewMergeTags(trimmed, previewContact, hasHtml);
  const content = hasHtml
    ? substituted
    : `<div style="white-space:pre-wrap;font-family:Inter,system-ui,sans-serif;color:#0f172a;line-height:1.65;font-size:14px;padding:18px;">${escapeHtmlText(
        substituted
      )}</div>`;
  return `<!doctype html><html><head><meta charset="utf-8" /><style>body{margin:0;padding:12px;background:#f8fafc;color:#0f172a;font-family:Inter,system-ui,-apple-system,sans-serif;font-size:14px;line-height:1.65;}a{color:#0369a1;}img{max-width:100%;height:auto;}</style></head><body>${content}</body></html>`;
}

export type FormatSnippetAction =
  | "bold"
  | "italic"
  | "heading"
  | "paragraph"
  | "bullet"
  | "link"
  | "button"
  | "callout"
  | "divider";

export function insertHtmlSnippet(
  current: string,
  action: FormatSnippetAction,
  selStart: number,
  selEnd: number
): { nextValue: string; caretPos: number } {
  const before = current.slice(0, selStart);
  const selected = current.slice(selStart, selEnd);
  const after = current.slice(selEnd);

  let snippet = "";
  switch (action) {
    case "bold":
      snippet = `<strong>${selected || "important text"}</strong>`;
      break;
    case "italic":
      snippet = `<em>${selected || "emphasis"}</em>`;
      break;
    case "heading":
      snippet = `<h2 style="margin:16px 0 8px 0;font-size:18px;font-weight:700;color:#0f172a;">${
        selected || "Section Headline"
      }</h2>`;
      break;
    case "paragraph":
      snippet = `<p style="margin:0 0 12px 0;font-size:15px;line-height:1.65;color:#334155;">${
        selected || "Write paragraph content here..."
      }</p>`;
      break;
    case "bullet":
      snippet = `\n<ul style="margin:10px 0;padding-left:20px;color:#1e293b;">\n  <li>${
        selected || "Key program highlight"
      }</li>\n  <li>Second takeaway</li>\n</ul>`;
      break;
    case "link":
      snippet = `<a href="https://www.equation14.com" style="color:#0369a1;font-weight:600;text-decoration:underline;">${
        selected || "Learn more"
      }</a>`;
      break;
    case "button":
      snippet = `\n<p style="margin:18px 0;">\n  <a href="https://www.equation14.com/contact" style="display:inline-block;padding:11px 22px;background:#0369a1;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;border-radius:8px;">${
        selected || "Schedule a Call"
      }</a>\n</p>`;
      break;
    case "callout":
      snippet = `\n<div style="margin:14px 0;padding:14px 16px;background:#f8fafc;border-left:4px solid #0369a1;border-radius:6px;color:#1e293b;">\n  <strong>Key Highlight:</strong> ${
        selected || "Tailored corporate training aligned to measurable KPIs."
      }\n</div>`;
      break;
    case "divider":
      snippet = `\n<hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0;" />`;
      break;
  }

  const nextValue = `${before}${snippet}${after}`;
  return {
    nextValue,
    caretPos: before.length + snippet.length,
  };
}

export async function readFilesAsAttachments(
  files: FileList | null,
  existing: EmailAttachmentInput[]
): Promise<{
  added: EmailAttachmentInput[];
  error?: string;
}> {
  if (!files || files.length === 0) return { added: [] };

  const currentBytes = existing.reduce((sum, a) => sum + Number(a.size || 0), 0);
  const availableSlots = MAX_ATTACHMENTS - existing.length;
  if (availableSlots <= 0) {
    return { added: [], error: `Maximum ${MAX_ATTACHMENTS} attachments allowed per email.` };
  }

  const picked = Array.from(files).slice(0, availableSlots);
  let runningBytes = currentBytes;
  const added: EmailAttachmentInput[] = [];

  for (const file of picked) {
    if (file.size > MAX_SINGLE_ATTACHMENT_BYTES) {
      return {
        added,
        error: `"${file.name}" exceeds the 5 MB per-file attachment limit.`,
      };
    }
    if (runningBytes + file.size > MAX_TOTAL_ATTACHMENT_BYTES) {
      return {
        added,
        error: "Total attachment size cannot exceed 8 MB per email.",
      };
    }

    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const commaIdx = result.indexOf(",");
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
      reader.readAsDataURL(file);
    });

    runningBytes += file.size;
    added.push({
      filename: file.name,
      contentBase64: base64,
      contentType: file.type || "application/octet-stream",
      size: file.size,
    });
  }

  return { added };
}
