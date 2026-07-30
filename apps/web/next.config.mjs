/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    "@ai-translation/shared-types",
    "@ai-translation/compare-view",
    "@ai-translation/ui",
  ],
  experimental: {
    // Optimize workspace package imports
    optimizePackageImports: ["@ai-translation/ui"],
  },
  async rewrites() {
    const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
    return [
      {
        source: "/api/backend/:path*",
        destination: `${apiBase}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
