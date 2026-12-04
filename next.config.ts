import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets the e2e suite build a second copy (without Supabase keys) next to the normal one.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Pin the project root so stray lockfiles in parent folders are ignored.
  turbopack: { root: __dirname },
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
