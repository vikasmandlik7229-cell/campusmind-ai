/** @type {import('next').NextConfig} */
const nextConfig = {
  // In production the frontend and backend are separate domains (Vercel/Railway). Rewriting
  // /api/* through the Next.js server makes every request same-origin from the browser's
  // perspective, so the httpOnly auth cookie gets scoped to this domain and is visible to the
  // server-side proxy middleware (src/proxy.ts) — a cross-domain cookie never reaches it.
  async rewrites() {
    if (!process.env.BACKEND_URL) return [];
    return [{ source: "/api/:path*", destination: `${process.env.BACKEND_URL}/:path*` }];
  },
};

module.exports = nextConfig;
