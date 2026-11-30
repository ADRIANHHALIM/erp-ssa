import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  async rewrites() {
    const attendanceUrl = process.env.ATTENDANCE_APP_URL || "http://127.0.0.1:3001";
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
