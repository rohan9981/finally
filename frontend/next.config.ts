import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const shared: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    // Static export doesn't support rewrites, so the API proxy is for development only.
    return {
      ...shared,
      compress: false, // Compression would hold back the price stream
      rewrites: async () => [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }],
    };
  }
  return { ...shared, output: "export" };
}
