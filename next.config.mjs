import { createMDX } from "fumadocs-mdx/next";

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ["@hugeicons/react", "@hugeicons/core-free-icons"],
  },
  turbopack: {
    root: process.cwd(),
  },
  allowedDevOrigins: ['192.168.1.128'],
  async headers() {
    return [
      {
        source: "/r/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        // Our own analytics. Its messages go to app/hi_/e/route.ts.
        source: "/hi_/a.js",
        destination: "https://stats.joncoronel.com/s.js",
      },
    ];
  },
};

export default withMDX(config);
