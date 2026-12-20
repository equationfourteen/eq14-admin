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
  { key: "logo", label: "Primary logo", hint: "Header and footer brand mark" },
  { key: "logoSmall", label: "Compact logo", hint: "Small/mobile brand mark" },
  {
    key: "heroVideo",
    label: "Hero video",
    hint: "Homepage background video",
    acceptVideo: true,
  },
  { key: "heroPoster", label: "Hero poster", hint: "Shown while the video loads" },
  { key: "about", label: "About image", hint: "About section visual" },
  { key: "canvasHero", label: "Canvas hero image", hint: "Corporate Canvas hero visual" },
  { key: "canvasCard", label: "Canvas card image", hint: "Canvas division card visual" },
  {
    key: "canvasRetreat",
    label: "Canvas retreat image",
    hint: "Retreat spotlight visual",
  },
  {
    key: "trainingWorkshop",
    label: "Training workshop image",
    hint: "Training section visuals",
  },
  { key: "ogDefault", label: "Default OG image", hint: "Social sharing fallback" },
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
]);

export function isImageField(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    IMAGE_FIELD_KEYS.has(key) ||
    lower.endsWith("imageurl") ||
    lower.endsWith("image") ||
    lower.endsWith("photo") ||
    lower === "logo" ||
    lower === "poster"
  );
}
