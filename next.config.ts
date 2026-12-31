import type { NextConfig } from "next";
import { getAuthConfig, getLocalDevelopmentActionOrigins } from "./src/lib/auth/config";

const authConfig = getAuthConfig();

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      allowedOrigins: process.env.NODE_ENV === "development" && authConfig
        ? [new URL(authConfig.siteUrl).host, ...getLocalDevelopmentActionOrigins()]
        : [],
    },
  },
  async redirects() {
    return [
      { source: "/studios/:path*", destination: "/", permanent: false },
      { source: "/designs/:path*", destination: "/", permanent: false },
      { source: "/archive/:path*", destination: "/shop", permanent: false },
    ];
  },
};

export default nextConfig;
