export type SiteBuilderValue =
  | string
  | number
  | boolean
  | null
  | SiteBuilderValue[]
  | { [key: string]: SiteBuilderValue };

export type SiteBuilderConfig = Record<string, SiteBuilderValue>;

export interface SiteImageSlot {
  key: string;
  label: string;
  hint: string;
  acceptVideo?: boolean;
}

export const SITE_IMAGE_SLOTS: SiteImageSlot[] = [
  { key: "logo", label: "Primary logo", hint: "All Pages · Header & Footer main brand logo" },
  { key: "logoSmall", label: "Compact logo", hint: "Mobile Screens · Compact header logo variant" },
  {
    key: "heroVideo",
    label: "Home Hero Background Video",
    hint: "Home Page (/) · Top full-screen looping background video",
    acceptVideo: true,
  },
  { key: "heroPoster", label: "Home Hero Video Poster", hint: "Home Page (/) · Fallback image shown while hero video loads" },
  { key: "canvasHero", label: "Corporate Canvas Hero Background", hint: "Corporate Canvas (/corporate-canvas) · Full-screen top banner background" },
  { key: "canvasCard", label: "Home · Corporate Canvas Card Photo", hint: "Home Page (/) · Services Vertical right-side card image" },
  {
    key: "canvasRetreat",
    label: "Destination Retreats Spotlight Gallery",
    hint: "Corporate Canvas (/corporate-canvas) · Destination Retreats & Executive Offsites card (supports multi-photo auto-slide)",
  },
  {
    key: "trainingWorkshop",
    label: "Corporate Training Showcase & Card Photo",
    hint: "Home Page (/) Division Card & Corporate Training (/corporate-training) Hero Showcase (supports multi-photo auto-slide)",
  },
  {
    key: "contactTrainingImage",
    label: "Contact · Corporate Training Poster",
    hint: "Contact Page (/contact) · Left visual beside Training Requirement inquiry form",
  },
  {
    key: "contactEventImage",
    label: "Contact · Corporate Event Poster",
    hint: "Contact Page (/contact) · Left visual beside Event Planning inquiry form",
  },
  { key: "ogDefault", label: "Social Share Thumbnail (OG Image)", hint: "SEO / Social Links · Preview image when website URL is shared" },
];

export const IMAGE_FIELD_KEYS = new Set([
  "imageUrl",
  "image",
  "coverImageUrl",
  "coverImage",
  "src",
  "poster",
  "thumbnail",
  "avatarUrl",
  ...SITE_IMAGE_SLOTS.map((slot) => slot.key),
]);

export function isImageField(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    IMAGE_FIELD_KEYS.has(key) ||
    lower.endsWith("imageurl") ||
    lower.endsWith("image") ||
    lower.endsWith("photo") ||
    lower === "logo" ||
    lower === "poster" ||
    lower.includes("video")
  );
}

const MEDIA_URL_PATTERN = /\.(png|jpe?g|webp|avif|gif|svg|mp4|webm|mov|ogv)(\?|$)/i;

/** True when a string value points at an image/video (uploaded or remote). */
export function looksLikeMediaUrl(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:image/") ||
    trimmed.startsWith("data:video/")
  )
    return true;
  if (trimmed.includes("/api/public/media/")) return true;
  return MEDIA_URL_PATTERN.test(trimmed);
}
