import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/studios/:path*", destination: "/", permanent: false },
      { source: "/designs/:path*", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
