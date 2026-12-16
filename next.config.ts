import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";

function buildCommit() {
  const provided = process.env.MOVIDEKHO_BUILD_COMMIT;
  if (provided && /^[a-f0-9]{40}$/.test(provided)) return provided;
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "unknown";
  }
}

function sitemapModified() {
  try {
    // One timestamp for the sitemap generation. The bulk catalogue has no per-title timestamps.
    return execFileSync('git', ['log', '-1', '--format=%cI', '--', 'src/app', 'src/data', 'src/lib/catalogueSitemap.server.ts'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

const isDev = process.env.NODE_ENV === "development";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://accounts.google.com/gsi/client`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob: https://image.tmdb.org https://images.metahub.space https://static.tvmaze.com https://upload.wikimedia.org https://accounts.google.com",
  "font-src 'self'",
  `connect-src 'self' https://accounts.google.com${isDev ? " ws: wss:" : ""}`,
  "frame-src https://nxsha.space https://nhdapi.com https://vidsrc.sh https://www.youtube-nocookie.com https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const privateBuildFiles = [
  './.account-data/**/*', './temp/**/*', './reports/**/*', './.env*', './.git/**/*',
  './docs/**', './scripts/**',
];

const nextConfig: NextConfig = {
  env: { MOVIDEKHO_BUILD_COMMIT: buildCommit(), MOVIDEKHO_SITEMAP_MODIFIED: sitemapModified() },
  poweredByHeader: false,
  output: "standalone",
  /**
   * Retired sections. Anime titles now live in Movies/Shows and the Kids
   * section is gone, so both paths permanently redirect instead of 404ing on
   * old links, search results and bookmarks.
   */
  async redirects() {
    return [
      // 301 (not Next's default 308) so every retired URL reports a permanent
      // move to crawlers and to the SEO smoke test.
      { source: "/anime", destination: "/shows", statusCode: 301 },
      { source: "/anime/:path*", destination: "/shows", statusCode: 301 },
      { source: "/kids", destination: "/", statusCode: 301 },
      { source: "/kids/:path*", destination: "/", statusCode: 301 },
    ];
  },
  async rewrites() {
    return [{ source: '/sitemap-:shard.xml', destination: '/sitemaps/:shard.xml' }];
  },
  outputFileTracingExcludes: {
    '/*': privateBuildFiles,
    'next-server': privateBuildFiles,
    '/middleware': privateBuildFiles,
  },
  outputFileTracingIncludes: {
    '/*': ['./src/data/library-*.json.gz', './src/data/ranked/*.json'],
    '/movies': ['./src/data/provider-index/movie.txt'],
    '/shows': ['./src/data/provider-index/tv.txt'],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: SECURITY_HEADERS,
      },
      {
        source: "/api/avatar",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          },
        ],
      },
    ];
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
