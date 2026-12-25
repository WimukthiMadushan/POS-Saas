import type { NextConfig } from "next";

/**
 * Static export: `npm run build` writes a plain website to ./out that runs
 * entirely in the browser. No server, no database: all data lives in the
 * device's IndexedDB.
 */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
};

export default nextConfig;
