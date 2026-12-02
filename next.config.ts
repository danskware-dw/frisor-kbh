import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : "*.supabase.co";

const nextConfig: NextConfig = {
  async redirects() {
    // The Vercel address serves the same site, but logins, cookies and email
    // links only work on the real domain. Send visitors there. API routes are
    // left alone so Vercel cron calls are never redirected.
    return [
      {
        source: "/:path((?!api/).*)",
        has: [{ type: "host", value: "frisor-kbh.vercel.app" }],
        destination: "https://www.frisorkbh.dk/:path",
        permanent: false,
      },
      {
        source: "/:path((?!api/).*)",
        has: [{ type: "host", value: "frisorkbh.dk" }],
        destination: "https://www.frisorkbh.dk/:path",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [{ source: "/kundeklub/:path*", headers: [
      { key: "Referrer-Policy", value: "strict-origin" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "X-Frame-Options", value: "DENY" },
    ] }];
  },
  images: {
    // Gallery and treatment images live in Supabase Storage. Serving them through
    // the Next.js optimizer resizes them and caches the result, so Supabase egress
    // is paid roughly once per image instead of once per visitor.
    remotePatterns: [
      {
        protocol: "https",
        hostname: supabaseHost,
        pathname: "/storage/v1/object/public/**",
      },
    ],
    // Uploaded files get a new random filename, so a long cache never serves stale images.
    minimumCacheTTL: 2678400, // 31 days
  },
};

export default nextConfig;
