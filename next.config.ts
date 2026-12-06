import os from "node:os";
import type { NextConfig } from "next";

function getLocalDevOrigins(): string[] {
  const origins = new Set<string>(["localhost", "127.0.0.1"]);

  for (const netList of Object.values(os.networkInterfaces())) {
    for (const net of netList ?? []) {
      if (net.family === "IPv4" && !net.internal) {
        origins.add(net.address);
      }
    }
  }

  if (process.env.ALLOWED_DEV_ORIGINS) {
    for (const host of process.env.ALLOWED_DEV_ORIGINS.split(",")) {
      const trimmed = host.trim();
      if (trimmed) origins.add(trimmed);
    }
  }

  return Array.from(origins);
}

const nextConfig: NextConfig = {
  output: "standalone",
  // User uploads are runtime data persisted outside the standalone bundle.
  outputFileTracingExcludes: {
    "/*": ["./storage/uploads/**"],
  },
  skipTrailingSlashRedirect: true,
  allowedDevOrigins: getLocalDevOrigins(),
  async rewrites() {
    const attendanceUrl =
      process.env.ATTENDANCE_APP_INTERNAL_URL ||
      process.env.ATTENDANCE_APP_URL ||
      "http://localhost:3001";
    return [
      {
        source: "/attendance",
        destination: `${attendanceUrl}/attendance/`,
      },
      {
        source: "/attendance/",
        destination: `${attendanceUrl}/attendance/`,
      },
      {
        source: "/attendance/:path*",
        destination: `${attendanceUrl}/attendance/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
