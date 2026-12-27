import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next 16.5 по умолчанию создаёт AGENTS.md при `next dev` — в проекте он не нужен.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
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
