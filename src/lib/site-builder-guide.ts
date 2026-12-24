import type { SiteBuilderConfig, SiteBuilderValue } from "./site-builder-types";

export interface SectionGuide {
  title: string;
  page: string;
  description: string;
}

export interface PathGuide {
  page: string;
  sectionTitle: string;
  partTitle: string;
  fieldTitle: string;
  description: string;
}

export const SECTION_GUIDE: Record<string, SectionGuide> = {
  images: {
    title: "Media & Image Galleries",
    page: "All Pages",
    description:
      "Logos, hero video, posters, and section photos across the site. Add 2+ photos to any image slot to enable automatic 2.6s sliding.",
  },
  heroContent: {
    title: "Home Hero Banner",
    page: "Home (/)",
    description:
      "Top full-screen section on the Home page: headline lines, supporting paragraph, and the two primary CTA buttons.",
  },
  siteConfig: {
    title: "Brand Identity & Contact Details",
    page: "Home, Contact & Footer",
    description:
      "Company name, Who We Are paragraphs on Home, and contact email, phone number, office address, and inquiry types.",
  },
  primaryNavigation: {
    title: "Top Navigation Bar",
    page: "All Pages (Header)",
    description:
      "Main menu links shown in the top header across every page (e.g. Home, Corporate Training, Corporate Canvas).",
  },
  footerColumns: {
    title: "Footer Link Columns",
    page: "All Pages (Footer)",
    description:
      "The link groups shown in the dark bottom footer across every page.",
  },
  faqContent: {
    title: "Frequently Asked Questions (FAQs)",
    page: "Home, Training & Canvas",
    description:
      "Expandable Q&A blocks shown near the bottom of Home, Corporate Training, and Corporate Canvas pages.",
  },
  corporateTrainingData: {
    title: "Corporate Training · Hero, 16 Tracks & Methodology",
    page: "Corporate Training (/corporate-training)",
    description:
      "Training page hero banner, the 16 specialized training capability items, and the 5-stage Assess → Improve delivery methodology.",
  },
  corporateTrainingExtendedData: {
    title: "Corporate Training · Practice Tracks",
    page: "Corporate Training (/corporate-training)",
    description:
      "Detailed cards for Track 01 (CXO ETHOS) and Track 02 (Corporate & Workforce Development), including pillars and focus areas.",
  },
  corporateCanvasData: {
    title: "Corporate Canvas · Hero & Idea to Execute",
    page: "Corporate Canvas (/corporate-canvas)",
    description:
      "Canvas page top hero section and the interactive 5-stage 'EQ14 Idea to Execute' framework tabs.",
  },
  corporateCanvasEventsData: {
    title: "Corporate Canvas · Events Portfolio",
    page: "Corporate Canvas (/corporate-canvas)",
    description:
      "Overview split next to the Destination Retreats photo slider plus the 5 interactive event portfolio categories.",
  },
  ui: {
    title: "Section Headings, Badges & UI Labels",
    page: "All Pages",
    description:
      "Section eyebrows, titles, typewriter phrases, Who We Are / Fayol 14 Principles labels, CTA cards, WhatsApp & Privacy notice text.",
  },
};

const SUBSECTION_GUIDE: Record<string, { page: string; section: string; description: string }> = {
  "heroContent.eyebrow": {
    page: "Home (/)",
    section: "Hero Banner",
    description: "Small eyebrow text above the typewriter line at the top of the Home hero.",
  },
  "heroContent.headlineLines": {
    page: "Home (/)",
    section: "Hero Banner",
    description: "Large hero display title lines over the background video.",
  },
  "heroContent.supportingCopy": {
    page: "Home (/)",
    section: "Hero Banner",
    description: "Introductory paragraph directly beneath the Home hero headline.",
  },
  "heroContent.primaryCta": {
    page: "Home (/)",
    section: "Hero Banner",
    description: "Primary white button in the Home hero (label text & destination link).",
  },
  "heroContent.secondaryCta": {
    page: "Home (/)",
    section: "Hero Banner",
    description: "Secondary outlined button beside the primary button in the Home hero.",
  },
  "siteConfig.brandStatementParagraphs": {
    page: "Home (/)",
    section: "Who We Are (About Section)",
    description: "Paragraphs displayed on the left side of 'Building Capabilities Creating Possibilities'.",
  },
  "siteConfig.contact": {
    page: "Contact (/contact) & Footer",
    section: "Contact Details",
    description: "Public email, phone number, office address, and dropdown inquiry categories.",
  },
  "ui.navbar": {
    page: "All Pages",
    section: "Top Header Bar",
    description: "Labels for the Contact button and mobile menu accessibility controls in the header.",
  },
  "ui.whatsapp": {
    page: "All Pages",
    section: "Floating WhatsApp Button",
    description: "Pre-filled WhatsApp message and accessibility labels for the floating chat button.",
  },
  "ui.privacyBanner": {
    page: "All Pages",
    section: "Bottom Cookie & Privacy Notice",
    description: "Cookie consent bar text, policy link labels, and Accept button text.",
  },
  "ui.heroTypewriter": {
    page: "Home (/)",
    section: "Hero Banner · Animated Typewriter",
    description: "Fixed prefix line and rotating bold words shown below the top Home hero eyebrow.",
  },
  "ui.aboutSection": {
    page: "Home (/)",
    section: "Who We Are + Latest Updates",
    description: "Eyebrow, main heading, and title of the Docs Latest Updates card on Home.",
  },
  "ui.fayolSection": {
    page: "Home (/)",
    section: "Henri Fayol's 14 Principles",
    description: "Section heading, highlight text, subtitle, and all 14 management principle cards.",
  },
  "ui.divisionsStrip": {
    page: "Home (/)",
    section: "Our Services Vertical (Division Cards)",
    description: "Section header and copy inside the Corporate Training & Corporate Canvas cards on Home.",
  },
  "ui.finalCta": {
    page: "Home (/)",
    section: "Let's Create What's Next (Bottom CTA)",
    description: "Bottom conversion band heading, summary, and the two action cards (Training & Resource Person).",
  },
  "ui.contactPage": {
    page: "Contact (/contact)",
    section: "Contact Page Header",
    description: "Breadcrumb, eyebrow, headline, and intro paragraph above the interactive forms.",
  },
  "ui.trainingSections": {
    page: "Corporate Training (/corporate-training)",
    section: "Training Page Section Headers",
    description: "Hero pill badge, Practice Tracks heading, 16-Program Directory heading, custom CTA banner, and Methodology header.",
  },
  "ui.canvasSections": {
    page: "Corporate Canvas (/corporate-canvas)",
    section: "Canvas Section Labels & Captions",
    description: "Overview eyebrow, Destination Retreats photo caption & tag, Portfolio banner, and Idea to Execute eyebrow.",
  },
  "faqContent.home": {
    page: "Home (/)",
    section: "Home Page FAQs",
    description: "Questions & answers shown under 'Clarity on how EQ14 works' on the Home page.",
  },
  "faqContent.training": {
    page: "Corporate Training (/corporate-training)",
    section: "Corporate Training FAQs",
    description: "Questions & answers shown near the bottom of the Corporate Training page.",
  },
  "faqContent.canvas": {
    page: "Corporate Canvas (/corporate-canvas)",
    section: "Corporate Canvas FAQs",
    description: "Questions & answers shown near the bottom of the Corporate Canvas page.",
  },
  "corporateTrainingData.hero": {
    page: "Corporate Training (/corporate-training)",
    section: "Training Hero Banner",
    description: "Main headline lines and supporting text at the top of the Corporate Training page.",
  },
  "corporateTrainingData.categories": {
    page: "Corporate Training (/corporate-training)",
    section: "16 Specialized Training Programs",
    description: "The 16 training domains shown in the capability directory grid.",
  },
  "corporateTrainingData.methodology": {
    page: "Corporate Training (/corporate-training)",
    section: "Assess → Improve Delivery Methodology",
    description: "5 clickable methodology tabs (Assess, Design, Deliver, Evaluate, Improve) with activities & deliverable.",
  },
  "corporateTrainingExtendedData.tracks": {
    page: "Corporate Training (/corporate-training)",
    section: "Specialised Practice Tracks",
    description: "Track 01 (CXO ETHOS) and Track 02 (Corporate & Workforce Development) switchable detail cards.",
  },
  "corporateCanvasData.hero": {
    page: "Corporate Canvas (/corporate-canvas)",
    section: "Canvas Hero Banner",
    description: "Headline, supporting description, and primary/secondary buttons at the top of Corporate Canvas.",
  },
  "corporateCanvasData.ideaToExecute": {
    page: "Corporate Canvas (/corporate-canvas)",
    section: "EQ14 Idea to Execute Framework",
    description: "Program name, headline, and the 5 interactive stages (Ideate, Design, Validate, Develop, Execute).",
  },
  "corporateCanvasEventsData.portfolio": {
    page: "Corporate Canvas (/corporate-canvas)",
    section: "5 Event & Experience Verticals",
    description: "The 5 interactive portfolio categories on Corporate Canvas and the curated formats inside each.",
  },
  "images.logo": {
    page: "All Pages",
    section: "Header & Footer",
    description: "Primary EQ14 brand logo shown in the top navbar and dark footer.",
  },
  "images.logoSmall": {
    page: "All Pages (Mobile)",
    section: "Header & Footer",
    description: "Compact logo asset used on smaller/mobile viewports.",
  },
  "images.heroVideo": {
    page: "Home (/)",
    section: "Hero Background Video",
    description: "Looping background MP4/WebM video behind the Home hero headline.",
  },
  "images.heroPoster": {
    page: "Home (/)",
    section: "Hero Background Poster",
    description: "Image shown immediately while the Home hero background video loads.",
  },
  "images.canvasHero": {
    page: "Corporate Canvas (/corporate-canvas)",
    section: "Canvas Hero Background",
    description: "Full-width hero background visual behind 'Corporate Events, Leadership Retreats & Experiences'. Add 2+ photos for auto-sliding.",
  },
  "images.canvasCard": {
    page: "Home (/)",
    section: "Our Services Vertical · Corporate Canvas Card",
    description: "Photo inside the right-hand Corporate Canvas division card on the Home page. Supports multi-photo auto-sliding.",
  },
  "images.canvasRetreat": {
    page: "Corporate Canvas (/corporate-canvas)",
    section: "Destination Retreats & Executive Offsites Card",
    description: "Featured photo frame on Corporate Canvas next to the overview copy. Add 2+ photos for automatic 2.6s sliding.",
  },
  "images.trainingWorkshop": {
    page: "Home (/) & Corporate Training (/corporate-training)",
    section: "Training Division Card & Training Hero Showcase",
    description: "Photo shown in Home's Corporate Training card and the Corporate Training hero showcase. Supports multi-photo auto-sliding.",
  },
  "images.contactTrainingImage": {
    page: "Contact (/contact)",
    section: "Training Inquiry Form Side Visual",
    description: "Visual shown alongside the 'Corporate Training Requirements' inquiry form.",
  },
  "images.contactEventImage": {
    page: "Contact (/contact)",
    section: "Event Planning Form Side Visual",
    description: "Visual shown alongside the 'Plan a Corporate Event' inquiry form.",
  },
  "images.ogDefault": {
    page: "SEO & Social Sharing",
    section: "Link Preview Image",
    description: "Default social preview image when pages are shared on WhatsApp, LinkedIn, or X.",
  },
};

const FIELD_DESCRIPTIONS: Record<string, { title: string; hint: string }> = {
  eyebrow: {
    title: "Section Eyebrow Tag",
    hint: "Small accent label displayed directly above the section heading.",
  },
  heading: {
    title: "Section Heading",
    hint: "Main visible heading for this section.",
  },
  subheading: {
    title: "Section Subtitle",
    hint: "Short supporting line shown underneath the section heading.",
  },
  headlineLines: {
    title: "Hero Headline Lines",
    hint: "Each line renders as one visual line of the large hero title.",
  },
  supportingCopy: {
    title: "Supporting Description",
    hint: "Introductory paragraph placed below the hero headline.",
  },
  description: {
    title: "Description Text",
    hint: "Body copy explaining this card, stage, or section.",
  },
  summary: {
    title: "Stage Summary",
    hint: "Main overview text inside this active tab or card.",
  },
  title: {
    title: "Title",
    hint: "Display heading shown on this card, tab, or link column.",
  },
  subtitle: {
    title: "Subtitle",
    hint: "Short descriptor shown beneath the card title.",
  },
  label: {
    title: "Button / Link Label",
    hint: "Visible clickable text shown to visitors.",
  },
  href: {
    title: "Destination URL / Route",
    hint: "Where visitors go when clicking this link or button (e.g. /contact or /corporate-canvas).",
  },
  cta: {
    title: "Call-to-Action Label",
    hint: "Action link text shown at the bottom of the card.",
  },
  question: {
    title: "FAQ Question",
    hint: "Clickable question line in the FAQ accordion.",
  },
  answer: {
    title: "FAQ Answer",
    hint: "Detailed answer revealed when the visitor expands the question.",
  },
  tagline: {
    title: "Card Tagline",
    hint: "Highlighted lead sentence inside the practice track card.",
  },
  pillarsLabel: {
    title: "Pillars Summary Line",
    hint: "Short tag line shown at the top-right of the practice track card.",
  },
  focusAreas: {
    title: "Key Focus Areas List",
    hint: "Grid of checkmark capability bullets displayed beside the track card.",
  },
  activities: {
    title: "Core Activities Bullet List",
    hint: "Bullet points listed in the middle column when this stage tab is selected.",
  },
  tools: {
    title: "Strategic Tools List",
    hint: "Frameworks/tools shown in the third column of this stage.",
  },
  deliverables: {
    title: "Deliverables",
    hint: "Key outputs listed in the final column of this stage.",
  },
  deliverable: {
    title: "Primary Output",
    hint: "Output badge shown on the right side of this methodology stage.",
  },
  items: {
    title: "Items List",
    hint: "Entries displayed inside this section or vertical.",
  },
  retreatCaption: {
    title: "Spotlight Card Caption",
    hint: "Bottom-left label shown below the Destination Retreats photo slider.",
  },
  retreatTag: {
    title: "Spotlight Right Tag",
    hint: "Small muted tag shown on the bottom-right below the photo slider.",
  },
  portfolioBanner: {
    title: "Portfolio Strip Label",
    hint: "Small banner line directly above the 5 Event Vertical tabs.",
  },
  heroBadge: {
    title: "Hero Division Pill",
    hint: "Pill badge at the very top of the Corporate Training hero.",
  },
  updatesHeading: {
    title: "Updates Card Title",
    hint: "Title at the top-left of the scrolling Docs Updates card on Home.",
  },
  fixedLine: {
    title: "Typewriter Prefix",
    hint: "Static beginning text before the rotating yellow/white phrases.",
  },
  rotatingLines: {
    title: "Rotating Phrases",
    hint: "Phrases that cycle with a typewriter animation in the Home hero.",
  },
  badge: {
    title: "Division Badge",
    hint: "Small colored tag at the top of the division card on Home.",
  },
  imageAlt: {
    title: "Image Accessibility Text (Alt)",
    hint: "Screen-reader & SEO description of the card's photo.",
  },
};

function humanizeSegment(part: string | number): string {
  if (typeof part === "number") return `#${part + 1}`;
  return part
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

export function describeFieldKey(key: string): { title: string; hint: string } {
  const known = FIELD_DESCRIPTIONS[key];
  if (known) return known;
  return {
    title: humanizeSegment(key),
    hint: "",
  };
}

function getArrayItemName(draft: SiteBuilderConfig | undefined, arrayPath: (string | number)[], index: number): string {
  if (!draft) return `#${index + 1}`;
  let node: SiteBuilderValue | undefined = draft;
  for (const seg of arrayPath) {
    if (!node || typeof node !== "object") return `#${index + 1}`;
    node = (node as Record<string | number, SiteBuilderValue>)[seg];
  }
  if (!Array.isArray(node)) return `#${index + 1}`;
  const item = node[index];
  if (item && typeof item === "object" && !Array.isArray(item)) {
    const obj = item as Record<string, SiteBuilderValue>;
    const named = obj.title || obj.label || obj.step || obj.question || obj.number;
    if (typeof named === "string" && named.trim()) {
      const clean = named.trim();
      return clean.length > 34 ? `${clean.slice(0, 32)}…` : clean;
    }
  }
  return `#${index + 1}`;
}

export function describePath(
  path: (string | number)[],
  draft?: SiteBuilderConfig
): PathGuide {
  const rootKey = String(path[0] ?? "");
  const rootMeta = SECTION_GUIDE[rootKey] ?? {
    title: humanizeSegment(rootKey),
    page: "Website",
    description: "",
  };

  // Match longest prefix in SUBSECTION_GUIDE
  let subMatch: { page: string; section: string; description: string } | undefined;
  for (let len = Math.min(path.length, 3); len >= 2; len -= 1) {
    const prefix = path.slice(0, len).map(String).join(".");
    if (SUBSECTION_GUIDE[prefix]) {
      subMatch = SUBSECTION_GUIDE[prefix];
      break;
    }
  }

  const page = subMatch?.page ?? rootMeta.page;
  const sectionTitle = subMatch?.section ?? rootMeta.title;

  // Find named item context if inside an array (e.g. portfolio item #1 "Corporate Conferences")
  const contextParts: string[] = [];
  for (let i = 0; i < path.length; i += 1) {
    const seg = path[i];
    if (typeof seg === "number") {
      const itemLabel = getArrayItemName(draft, path.slice(0, i), seg);
      contextParts.push(`Item ${seg + 1}${itemLabel !== `#${seg + 1}` ? ` (${itemLabel})` : ""}`);
    } else if (i >= 2 && i < path.length - 1) {
      contextParts.push(humanizeSegment(seg));
    }
  }

  const leaf = path[path.length - 1];
  const fieldInfo =
    typeof leaf === "string"
      ? describeFieldKey(leaf)
      : { title: `Line / Item #${Number(leaf) + 1}`, hint: "" };

  const partTitle =
    contextParts.length > 0
      ? `${contextParts.join(" · ")} › ${fieldInfo.title}`
      : path.length > 1
        ? fieldInfo.title
        : sectionTitle;

  const description =
    fieldInfo.hint ||
    subMatch?.description ||
    rootMeta.description;

  return {
    page,
    sectionTitle,
    partTitle,
    fieldTitle: fieldInfo.title,
    description,
  };
}
