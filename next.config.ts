import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: {
    '/movies': ['./src/data/provider-index/movie.txt'],
    '/shows': ['./src/data/provider-index/tv.txt'],
  },
  async redirects() {
    return [{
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
