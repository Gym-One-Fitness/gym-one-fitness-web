import type { NextConfig } from "next";

import { parseServerEnv } from "./src/config/env";

parseServerEnv();

const noStoreHeaders = [
  { key: "Cache-Control", value: "no-store" },
  { key: "Referrer-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  agentRules: false,
  output: "standalone",
  experimental: {
    agentUpgrade: false,
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(account|admin|staff|trainer|signed-out)",
        headers: noStoreHeaders,
      },
      {
        source: "/(account|admin|staff|trainer|signed-out)/:path*",
        headers: noStoreHeaders,
      },
      {
        source: "/auth/:path*",
        headers: noStoreHeaders,
      },
      {
        source: "/oidc/:path*",
        headers: noStoreHeaders,
      },
    ];
  },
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
