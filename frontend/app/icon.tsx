import { ImageResponse } from "next/og";

/**
 * The browser-tab icon.
 *
 * This replaced app/favicon.ico, which was still the one create-next-app
 * ships — the Next.js logo sitting in the tab of a product that is not
 * Next.js. It is generated rather than committed as a binary so it stays the
 * same mark as the one in the header: the viewfinder brackets with three
 * points inside, which is the idea the product is built on.
 *
 * Drawn at 32px with the brackets thickened and the connecting lines dropped,
 * because at tab size the full mark turns to mush.
 */
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#E8590C",
          borderRadius: 7,
        }}
      >
        <svg width="22" height="22" viewBox="0 0 20 20" fill="none">
          <path d="M2 6.5V3.8C2 2.8 2.8 2 3.8 2H6.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <path d="M18 6.5V3.8C18 2.8 17.2 2 16.2 2H13.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <path d="M2 13.5V16.2C2 17.2 2.8 18 3.8 18H6.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <path d="M18 13.5V16.2C18 17.2 17.2 18 16.2 18H13.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <circle cx="7.4" cy="8" r="1.5" fill="#fff" />
          <circle cx="12.6" cy="8" r="1.5" fill="#fff" />
          <circle cx="10" cy="13" r="1.5" fill="#fff" />
        </svg>
      </div>
    ),
    size,
  );
}
