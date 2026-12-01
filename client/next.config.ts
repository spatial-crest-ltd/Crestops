import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev server blocks non-localhost origins by default; allow LAN access (phones/tablets on the same Wi-Fi).
  allowedDevOrigins: ["10.78.136.189", "192.168.*.*", "10.*.*.*"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
