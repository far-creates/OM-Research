import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["preview-check.vercel.run", "*.vercel.run", "*.p1.mlaiworld.com", "127.0.0.1", "localhost"],
  // Every page reads the local SQLite file on each request; nothing is cached.
  cacheComponents: false,
  serverExternalPackages: ["node:sqlite", "pdfjs-dist"],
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
