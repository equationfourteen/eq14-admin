import { getApiBaseUrl } from "@/lib/adminStore";

export function looksLikeHtml(raw: string): boolean {
  return /<(p|h[1-6]|div|ul|ol|li|blockquote|figure|strong|em|u|s|a|img|br|hr)\b/i.test(
    raw || ""
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineMdToHtml(line: string, resolveSrc: (url: string) => string): string {
  let out = escapeHtml(line);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, href: string) => {
    const safeHref = /^https?:\/\//i.test(href) || href.startsWith("/") ? href : "#";
    const resolved = safeHref.startsWith("/api/") ? resolveSrc(safeHref) : safeHref;
    return `<a href="${escapeHtml(resolved)}" target="_blank" rel="noreferrer">${label}</a>`;
  });
  return out;
}

export function buildFigureHtml(
  src: string,
  caption = "",
  align: "left" | "center" | "right" | "full" = "left",
  widthPct = 42,
  uploadId?: string
): string {
  const clampedWidth = Math.min(100, Math.max(10, Math.round(Number(widthPct) || 42)));
  const effectiveWidth = align === "full" ? 100 : clampedWidth;
  const safeCaption = escapeHtml(caption.trim());
  const captionHtml = safeCaption
    ? `<figcaption>${safeCaption}</figcaption>`
    : "";
  const uploadAttr = uploadId ? ` data-eq-upload-id="${escapeHtml(uploadId)}"` : "";
  return `<figure data-eq-image="1"${uploadAttr} data-align="${align}" data-width="${effectiveWidth}" style="width: ${effectiveWidth}%;" contenteditable="false"><img src="${escapeHtml(
    src
  )}" alt="${safeCaption || "Document image"}" />${captionHtml}</figure>`;
}

export function markdownToWordHtml(
  raw: string,
  resolveSrc: (url: string) => string
): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "<p><br/></p>";

  if (looksLikeHtml(trimmed)) {
    // Hydrate relative /api/public/media/... image URLs so they display inside editor
    const doc = new DOMParser().parseFromString(trimmed, "text/html");
    doc.querySelectorAll("img").forEach((img) => {
      const src = img.getAttribute("src") || "";
      if (src.startsWith("/api/")) {
        img.setAttribute("src", resolveSrc(src));
      }
    });
    return doc.body.innerHTML || "<p><br/></p>";
  }

  const blocks = trimmed.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const htmlParts: string[] = [];

  for (const block of blocks) {
    const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(block);
    if (imgMatch) {
      const [, meta, rawUrl] = imgMatch;
      const [cap, pos] = meta.split("|").map((s) => s.trim());
      const align =
        pos === "left" || pos === "right" || pos === "full" ? pos : "center";
      htmlParts.push(
        buildFigureHtml(
          resolveSrc(rawUrl.trim()),
          cap || "",
          align,
          align === "left" || align === "right" ? 35 : align === "center" ? 60 : 100
        )
      );
      continue;
    }

    if (block.startsWith("### ")) {
      htmlParts.push(`<h3>${inlineMdToHtml(block.slice(4), resolveSrc)}</h3>`);
      continue;
    }
    if (block.startsWith("## ")) {
      htmlParts.push(`<h2>${inlineMdToHtml(block.slice(3), resolveSrc)}</h2>`);
      continue;
    }
    if (block.startsWith("# ")) {
      htmlParts.push(`<h1>${inlineMdToHtml(block.slice(2), resolveSrc)}</h1>`);
      continue;
    }
    if (block.startsWith("> ")) {
      const quoteLines = block
        .split("\n")
        .map((l) => l.replace(/^>\s?/, "").trim())
        .join("<br/>");
      htmlParts.push(`<blockquote>${inlineMdToHtml(quoteLines, resolveSrc)}</blockquote>`);
      continue;
    }

    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length > 0 && lines.every((l) => /^[-*•]\s+/.test(l))) {
      const items = lines
        .map((l) => `<li>${inlineMdToHtml(l.replace(/^[-*•]\s+/, ""), resolveSrc)}</li>`)
        .join("");
      htmlParts.push(`<ul>${items}</ul>`);
      continue;
    }
    if (lines.length > 0 && lines.every((l) => /^\d+[.)]\s+/.test(l))) {
      const items = lines
        .map((l) => `<li>${inlineMdToHtml(l.replace(/^\d+[.)]\s+/, ""), resolveSrc)}</li>`)
        .join("");
      htmlParts.push(`<ol>${items}</ol>`);
      continue;
    }

    htmlParts.push(
      `<p>${lines.map((l) => inlineMdToHtml(l, resolveSrc)).join("<br/>")}</p>`
    );
  }

  return htmlParts.join("");
}

export function toPortableMediaUrl(url: string): string {
  const src = String(url || "").trim();
  if (!src || src.startsWith("data:") || src.startsWith("blob:")) return src;
  const apiOrigin = getApiBaseUrl();
  const portable = src
    .replace(apiOrigin, "")
    .replace("http://localhost:4000", "")
    .replace("https://eq14-backend.onrender.com", "");
  return portable.startsWith("/api/") ? portable : src;
}

export function normalizeWordHtmlForStorage(rawHtml: string): string {
  if (typeof window === "undefined") return rawHtml;
  const doc = new DOMParser().parseFromString(rawHtml || "", "text/html");

  // Remove editor-only interactive attributes/tags and convert local media back to portable /api/public/media/... paths
  doc.querySelectorAll("script, style, iframe, object, embed").forEach((el) => el.remove());
  doc.querySelectorAll("*").forEach((el) => {
    el.classList.remove("eq-img-selected");
    el.removeAttribute("data-eq-upload-id");
    for (const attr of Array.from(el.attributes)) {
      if (
        attr.name.startsWith("on") ||
        attr.name === "contenteditable" ||
        attr.name === "draggable"
      ) {
        el.removeAttribute(attr.name);
      }
    }
  });

  doc.querySelectorAll("img").forEach((img) => {
    const src = (img.getAttribute("src") || "").trim();
    if (src.startsWith("data:") || src.startsWith("blob:")) {
      // Unuploaded inline blob/data should never bloat Google Sheets cells
      img.closest("figure")?.remove();
      img.remove();
      return;
    }
    img.setAttribute("src", toPortableMediaUrl(src));
  });

  return doc.body.innerHTML.replace(/\u200B/g, "").trim();
}

export function extractPlainTextFromHtml(raw: string): string {
  if (!raw) return "";
  if (typeof window === "undefined") {
    return raw
      .replace(/<[^>]+>/g, " ")
      .replace(/\u200B/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }
  const doc = new DOMParser().parseFromString(raw, "text/html");
  return (doc.body.textContent || "").replace(/\u200B/g, "").replace(/\s+/g, " ").trim();
}
