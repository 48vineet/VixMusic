import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // These packages contain ESM-only transitive dependencies (e.g. @exodus/bytes)
  // that break when webpack/turbopack tries to bundle them with require().
  // Marking them external tells Next.js to leave them as native Node imports
  // so they are loaded at runtime via the Node ESM loader instead.
  serverExternalPackages: [
    "jsdom",
    "canvas",
    "bgutils-js",
    "youtubei.js",
    "html-encoding-sniffer",
    "whatwg-encoding",
    "@exodus/bytes",
  ],

  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
    ],
  },
  // Keep native/Node-heavy packages external for Vercel serverless bundles.
  serverExternalPackages: ["jsdom", "canvas", "bgutils-js", "youtubei.js"],
};

export default nextConfig;
