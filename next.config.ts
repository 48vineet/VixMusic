import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev badge would cover the sidebar's last row. Errors still show without it
  devIndicators: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
    ],
  },
};

export default nextConfig;
