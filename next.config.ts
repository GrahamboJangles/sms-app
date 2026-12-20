import type { NextConfig } from "next";

// NEXT_STATIC_EXPORT=1 produces the static `out/` bundle used by the Android
// wrapper (Capacitor). The regular build keeps the server API and PostgreSQL.
const nextConfig: NextConfig = {
  devIndicators: false,
  ...(process.env.NEXT_STATIC_EXPORT
    ? {
        output: "export" as const,
        images: { unoptimized: true },
      }
    : {}),
};

export default nextConfig;
