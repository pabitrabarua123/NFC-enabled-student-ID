import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  distDir: process.env.CAMPUS_LOCAL_DEMO === "1" ? ".next-demo" : ".next",
  experimental: {
    serverActions: { bodySizeLimit: "7mb" },
  },
};

export default nextConfig;
