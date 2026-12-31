/** @type {import('next').NextConfig} */
/**
 * Response headers for every page.
 *
 * No script-src / style-src on purpose: Next's inline bootstrap scripts need
 * a per-request nonce to coexist with one, and a half-working policy that
 * breaks pages is worse than none. These directives need no nonce and close
 * the real holes: framing (clickjacking on a screen with delete and void
 * buttons), form posts to other sites, <base> hijacking and plugins.
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const nextConfig = {
  reactStrictMode: true,
  // A Vercel preview of a branch always runs on the built-in sample data: it
  // has no database, so nobody could sign in. The real server is not on
  // Vercel and never sets VERCEL_ENV. See DEMO.md.
  env: process.env.VERCEL_ENV === "preview" ? { NEXT_PUBLIC_DEMO: "1" } : {},
  poweredByHeader: false,
  // No picture goes through Next's resizing service, so its public address is off.
  images: { unoptimized: true },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // The import tool posts a file's rows (up to a few thousand) in one server action.
  experimental: {
    serverActions: { bodySizeLimit: "8mb" },
    // A screen already seen or preloaded opens at once instead of waiting for
    // the server. Any save clears this copy, so your own changes show straight
    // away; someone else's can take up to a minute to appear.
    staleTimes: { dynamic: 30, static: 60 },
  },
  // A production build can be pointed at its own folder so it never
  // overwrites the .next of a dev server running in the same checkout:
  //   NEXT_DIST_DIR=.next-build npm run build
  // The Docker image runs the self-contained server in .next/standalone.
  output: process.env.NEXT_STANDALONE ? "standalone" : undefined,
  distDir: process.env.NEXT_DIST_DIR || ".next",
};
export default nextConfig;
