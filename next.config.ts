import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://accounts.google.com/gsi/client`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob: https://image.tmdb.org https://images.metahub.space https://static.tvmaze.com https://upload.wikimedia.org https://accounts.google.com",
  "font-src 'self'",
  `connect-src 'self' https://accounts.google.com${isDev ? " ws: wss:" : ""}`,
  "frame-src https://nxsha.space https://nhdapi.com https://vidsrc.sh https://videasy.xyz https://accounts.google.com",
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

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "standalone",
  outputFileTracingIncludes: {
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
  async redirects() {
    const correctedMovies = [
      ['1152412', '1078446', 'violent-night-2'],
      ['1412001', '1765072', 'you-can-see-everything'],
    ];
    return [...correctedMovies.flatMap(([oldId, id, slug]) => [
      { source: `/watch/movie/${oldId}`, destination: `/watch/movie/${id}`, permanent: true },
      { source: `/title/movie/${oldId}`, destination: `/movie/${id}-${slug}`, permanent: true },
      { source: `/movie/${oldId}`, destination: `/movie/${id}-${slug}`, permanent: true },
      { source: `/movie/${oldId}-${slug}`, destination: `/movie/${id}-${slug}`, permanent: true },
    ]), {
      source: '/movie/1317288-godzilla-minus-zero',
      destination: '/movie/1381071-godzilla-minus-zero',
      permanent: true,
    }];
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
