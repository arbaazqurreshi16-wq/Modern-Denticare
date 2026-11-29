import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the project root so stray lockfiles in parent folders are ignored.
  turbopack: { root: __dirname },
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
