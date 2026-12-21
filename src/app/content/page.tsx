"use client";

import React, { useState } from "react";
import { Globe, Save } from "lucide-react";
import { adminActions, useAdminState, usePermission } from "@/lib/adminStore";
import type { SiteContent } from "@/types/admin";

export default function SiteContentPage() {
  const { siteContent, dbStatus } = useAdminState();
  const canWrite = usePermission("content:write");
  const [draft, setDraft] = useState<SiteContent>(siteContent);
  const [savedMsg, setSavedMsg] = useState("");
  const [syncedSnapshot, setSyncedSnapshot] = useState(siteContent);

  if (siteContent !== syncedSnapshot) {
    setSyncedSnapshot(siteContent);
    setDraft(siteContent);
  }

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    setSavedMsg("");

    const cleanedHeroLines = draft.hero.headlineLines
      .map((l) => l.trim())
      .filter(Boolean);
    const cleanedParagraphs = draft.about.statementParagraphs
      .map((p) => p.trim())
      .filter(Boolean);

    adminActions.updateSiteContent({
      hero: {
        ...draft.hero,
        headlineLines:
          cleanedHeroLines.length > 0
            ? cleanedHeroLines
            : siteContent.hero.headlineLines,
      },
      about: {
        ...draft.about,
        statementParagraphs:
          cleanedParagraphs.length > 0
            ? cleanedParagraphs
            : siteContent.about.statementParagraphs,
      },
      contact: draft.contact,
    });

    setSavedMsg("Published to Google Sheets — live public website reflects updates on focus/reload.");
  };

  if (!canWrite) {
    return (
      <p className="adm-surface-muted adm-text-subtle mx-auto max-w-5xl rounded-2xl border p-5 text-center text-xs">
        Read-only access — ask a Super Admin for manage permission.
      </p>
    );
  }

  return (
    <form onSubmit={handleSave} className="mx-auto max-w-5xl space-y-6">
      <div className="adm-card relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-2xl border p-5">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{
            backgroundImage:
              "linear-gradient(90deg, var(--eq-accent), var(--eq-secondary), var(--eq-gold))",
          }}
        />
        <div className="flex items-center gap-3">
          <span className="adm-accent-soft inline-flex h-10 w-10 items-center justify-center rounded-xl">
            <Globe className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold">Dynamic Public Website CMS</h2>
            <p className="adm-text-subtle text-xs">
              Edits save to Google Sheets `site_content` and stream live to the public frontend ({dbStatus === "connected" ? "Sheets Live" : "Connecting"}).
            </p>
          </div>
        </div>
        <button
          type="submit"
          className="adm-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold"
        >
          <Save className="h-4 w-4 text-[var(--eq-gold)]" aria-hidden="true" />
          <span>Publish Changes</span>
        </button>
      </div>

      {savedMsg && (
        <p
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-4 py-3 text-xs font-semibold text-emerald-700"
        >
          {savedMsg}
        </p>
      )}

      {/* Home Hero Editor */}
      <section className="adm-card space-y-4 rounded-2xl border p-5 sm:p-6">
        <h3 className="text-sm font-bold tracking-wider uppercase">
          01 · Home Page Hero
        </h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="hero-lines" className="adm-text-subtle block text-xs font-semibold uppercase">
              Headline Lines (one per line)
            </label>
            <textarea
              id="hero-lines"
              rows={3}
              value={draft.hero.headlineLines.join("\n")}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  hero: { ...draft.hero, headlineLines: e.target.value.split("\n") },
                })
              }
              className="adm-surface-muted mt-1.5 w-full rounded-xl border p-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="hero-copy" className="adm-text-subtle block text-xs font-semibold uppercase">
              Supporting Copy
            </label>
            <textarea
              id="hero-copy"
              rows={3}
              value={draft.hero.supportingCopy}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  hero: { ...draft.hero, supportingCopy: e.target.value },
                })
              }
              className="adm-surface-muted mt-1.5 w-full rounded-xl border p-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="hero-cta-1" className="adm-text-subtle block text-xs font-semibold uppercase">
              Primary Button Label
            </label>
            <input
              id="hero-cta-1"
              type="text"
              value={draft.hero.primaryCtaLabel}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  hero: { ...draft.hero, primaryCtaLabel: e.target.value },
                })
              }
              className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="hero-cta-2" className="adm-text-subtle block text-xs font-semibold uppercase">
              Secondary Button Label
            </label>
            <input
              id="hero-cta-2"
              type="text"
              value={draft.hero.secondaryCtaLabel}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  hero: { ...draft.hero, secondaryCtaLabel: e.target.value },
                })
              }
              className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
            />
          </div>
        </div>
      </section>

      {/* About Section Editor */}
      <section className="adm-card space-y-4 rounded-2xl border p-5 sm:p-6">
        <h3 className="text-sm font-bold tracking-wider uppercase">
          02 · About EQ14 Section
        </h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="about-eyebrow" className="adm-text-subtle block text-xs font-semibold uppercase">
              Eyebrow
            </label>
            <input
              id="about-eyebrow"
              type="text"
              value={draft.about.eyebrow}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  about: { ...draft.about, eyebrow: e.target.value },
                })
              }
              className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="about-title" className="adm-text-subtle block text-xs font-semibold uppercase">
              Section Heading
            </label>
            <input
              id="about-title"
              type="text"
              value={draft.about.title}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  about: { ...draft.about, title: e.target.value },
                })
              }
              className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
            />
          </div>
        </div>

        <div>
          <label htmlFor="about-paragraphs" className="adm-text-subtle block text-xs font-semibold uppercase">
            Overview Paragraphs (separate paragraphs with a blank line)
          </label>
          <textarea
            id="about-paragraphs"
            rows={4}
            value={draft.about.statementParagraphs.join("\n\n")}
            onChange={(e) =>
              setDraft({
                ...draft,
                about: {
                  ...draft.about,
                  statementParagraphs: e.target.value.split(/\n{2,}/),
                },
              })
            }
            className="adm-surface-muted mt-1.5 w-full rounded-xl border p-3 text-sm"
          />
        </div>

        <div className="adm-surface-muted space-y-4 rounded-xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-wider uppercase">
                Who We Are · Docs Updates Ticker (Right Panel)
              </p>
              <p className="adm-text-subtle mt-0.5 text-xs">
                Controls the live vertical scrolling feed of newly published Docs shown beside &ldquo;Who We Are&rdquo; on the homepage.
              </p>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={draft.about.updatesEnabled !== false}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    about: { ...draft.about, updatesEnabled: e.target.checked },
                  })
                }
                className="h-4 w-4 rounded"
              />
              <span>Show Updates Feed</span>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label htmlFor="updates-heading" className="adm-text-subtle block text-xs font-semibold uppercase">
                Ticker Panel Heading
              </label>
              <input
                id="updates-heading"
                type="text"
                value={draft.about.updatesHeading ?? "Latest Updates & Docs"}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    about: { ...draft.about, updatesHeading: e.target.value },
                  })
                }
                placeholder="Latest Updates & Docs"
                className="adm-card mt-1.5 h-10 w-full rounded-lg border px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="updates-category" className="adm-text-subtle block text-xs font-semibold uppercase">
                Category Source
              </label>
              <select
                id="updates-category"
                value={draft.about.updatesCategoryFilter ?? "All"}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    about: {
                      ...draft.about,
                      updatesCategoryFilter: e.target.value as SiteContent["about"]["updatesCategoryFilter"],
                    },
                  })
                }
                className="adm-card mt-1.5 h-10 w-full rounded-lg border px-3 text-sm"
              >
                <option value="All">All Docs Categories</option>
                <option value="Article">Articles only</option>
                <option value="Blog">Blogs only</option>
                <option value="News">News only</option>
                <option value="Achievement">Achievements only</option>
                <option value="Update">Image Updates only</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="updates-max" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Max Items
                </label>
                <input
                  id="updates-max"
                  type="number"
                  min={1}
                  max={20}
                  value={draft.about.updatesMaxItems ?? 8}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      about: {
                        ...draft.about,
                        updatesMaxItems: Math.max(1, Math.min(20, Number(e.target.value) || 8)),
                      },
                    })
                  }
                  className="adm-card mt-1.5 h-10 w-full rounded-lg border px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="updates-speed" className="adm-text-subtle block text-xs font-semibold uppercase">
                  Speed (sec)
                </label>
                <input
                  id="updates-speed"
                  type="number"
                  min={6}
                  max={60}
                  value={draft.about.updatesSpeedSeconds ?? 22}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      about: {
                        ...draft.about,
                        updatesSpeedSeconds: Math.max(6, Math.min(60, Number(e.target.value) || 22)),
                      },
                    })
                  }
                  className="adm-card mt-1.5 h-10 w-full rounded-lg border px-3 text-sm"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Contact & Footer Info */}
      <section className="adm-card space-y-4 rounded-2xl border p-5 sm:p-6">
        <h3 className="text-sm font-bold tracking-wider uppercase">
          03 · Footer &amp; Contact Desk Details
        </h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="contact-email" className="adm-text-subtle block text-xs font-semibold uppercase">
              Public Email
            </label>
            <input
              id="contact-email"
              type="email"
              value={draft.contact.email}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  contact: { ...draft.contact, email: e.target.value },
                })
              }
              className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="contact-phone" className="adm-text-subtle block text-xs font-semibold uppercase">
              Phone Number
            </label>
            <input
              id="contact-phone"
              type="tel"
              value={draft.contact.phone}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  contact: { ...draft.contact, phone: e.target.value },
                })
              }
              className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="contact-address" className="adm-text-subtle block text-xs font-semibold uppercase">
              Office Address
            </label>
            <input
              id="contact-address"
              type="text"
              value={draft.contact.address}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  contact: { ...draft.contact, address: e.target.value },
                })
              }
              className="adm-surface-muted mt-1.5 h-11 w-full rounded-xl border px-3 text-sm"
            />
          </div>
        </div>
      </section>
    </form>
  );
}
