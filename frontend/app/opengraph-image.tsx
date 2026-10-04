import { ImageResponse } from "next/og";

import { SITE } from "@/lib/site";

/**
 * The card shown when a link to the site is pasted into Slack, WhatsApp,
 * LinkedIn or a search result.
 *
 * There was no image at all before, which is why shared links rendered as a
 * bare URL with no preview. It is generated at build time from the same
 * wordmark and the same sentence the page itself uses, so the card cannot
 * drift away from what the site actually says.
 *
 * Deliberately typographic: no screenshot. A screenshot of a dashboard full of
 * one institution's student names is not something to put in a link preview.
 */
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = `${SITE.name} — ${SITE.tagline}`;

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#141210",
          padding: 72,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 56,
              height: 56,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "#E8590C",
              borderRadius: 14,
            }}
          >
            <svg width="34" height="34" viewBox="0 0 20 20" fill="none">
              <path d="M2 6.5V3.8C2 2.8 2.8 2 3.8 2H6.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M18 6.5V3.8C18 2.8 17.2 2 16.2 2H13.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M2 13.5V16.2C2 17.2 2.8 18 3.8 18H6.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M18 13.5V16.2C18 17.2 17.2 18 16.2 18H13.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="7.4" cy="8" r="1.4" fill="#fff" />
              <circle cx="12.6" cy="8" r="1.4" fill="#fff" />
              <circle cx="10" cy="13" r="1.4" fill="#fff" />
            </svg>
          </div>
          <div style={{ color: "#FAF7F5", fontSize: 34, fontWeight: 600, letterSpacing: -0.5 }}>
            {SITE.name}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
          <div
            style={{
              color: "#FAF7F5",
              fontSize: 68,
              fontWeight: 600,
              lineHeight: 1.08,
              letterSpacing: -2,
              maxWidth: 940,
            }}
          >
            Online exams your department can actually trust.
          </div>
          <div style={{ color: "#A8A09B", fontSize: 28, lineHeight: 1.4, maxWidth: 880 }}>
            Flags with evidence. Decisions that stay with the teacher.
          </div>
        </div>

        {/* The same three limits the site's own footer publishes. A social
            card that oversells what the product does is the easiest place for
            a claim to escape unchecked. */}
        <div style={{ display: "flex", gap: 14, color: "#7E7671", fontSize: 21 }}>
          <div>No audio capture</div>
          <div>·</div>
          <div>No identity matching</div>
          <div>·</div>
          <div>No continuous recording</div>
        </div>
      </div>
    ),
    size,
  );
}
