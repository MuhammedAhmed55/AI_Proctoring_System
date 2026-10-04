import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Evidence frames are served from Supabase Storage as short-lived signed
  // URLs and are rendered with a plain <img> rather than next/image, so no
  // remote image patterns are needed here. If that ever changes, the bucket
  // host goes in `images.remotePatterns` — not a wildcard.
  //
  // Nothing else is overridden. The defaults are the supported path, and a
  // config full of options nobody chose is harder to reason about than one
  // that is empty on purpose.
  poweredByHeader: false,
};

export default nextConfig;
