import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * @vladmandic/human's exports map keys are not "./"-prefixed, so bundlers
 * refuse every subpath, and its root `node` condition drags @tensorflow/
 * tfjs-node into the SSR compile. Alias the bare specifier straight to the
 * browser ESM bundle (the face pipeline is client-only anyway).
 */
const HUMAN_ESM = path.resolve(
  __dirname,
  'node_modules/@vladmandic/human/dist/human.esm.js'
);

/** Monorepo root - stops Turbopack inferring ~/package-lock.json as root. */
const TURBOPACK_ROOT = path.resolve(__dirname, '../..');

/**
 * Turbopack resolves alias targets against the project (this app) and
 * refuses an absolute one ("server relative imports are not implemented
 * yet"), which put a build error over every page in dev and turned unknown
 * routes into 500s. Webpack takes the absolute path; Turbopack gets the same
 * file relative to the project.
 */
const HUMAN_ESM_FROM_ROOT = `./${path.relative(__dirname, HUMAN_ESM)}`;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Keep the locally previewed interface visually identical to production.
  devIndicators: false,

  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      '@vladmandic/human$': HUMAN_ESM,
    };
    return config;
  },

  turbopack: {
    root: TURBOPACK_ROOT,
    resolveAlias: {
      '@vladmandic/human': HUMAN_ESM_FROM_ROOT,
    },
  },

  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com', // Google profile images
      },
      {
        protocol: 'https',
        hostname: 'platform-lookaside.fbsbx.com', // Facebook profile images
      },
      {
        protocol: 'https',
        hostname: 'instagram.com',
      },
    ],
  },

  experimental: {
    // Barrel-heavy packages: without this a single named import pulls the
    // whole entry module into the route's chunk. Purely a bundling change -
    // same modules, same behaviour, less shipped.
    // `@sync/shared` is deliberately absent: it declares no `sideEffects:
    // false`, so the transform cannot safely fire there yet.
    optimizePackageImports: [
      'framer-motion',
      'animejs',
      'embla-carousel-react',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-tabs',
      '@radix-ui/react-alert-dialog',
      '@radix-ui/react-progress',
      '@radix-ui/react-separator',
      '@mui/material',
    ],
  },

  async rewrites() {
    return [
      // Conventional JWKS path. Supabase is registered against this URL as a
      // third-party auth issuer (RLS-01); the handler lives at /api/jwks
      // because Next's router does not serve dot-prefixed app directories.
      {
        source: '/.well-known/jwks.json',
        destination: '/api/jwks',
      },
    ];
  },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin',
          },
          {
            // The site is HTTPS-only on Cloudflare; a year of HSTS with
            // subdomains keeps the first request from ever downgrading.
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
          {
            // Geolocation stays: the locality gate offers GPS. The rest of
            // the powerful surfaces are not used anywhere in the app.
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=(self), payment=()',
          },
        ],
      },
    ];
  },
};

export default nextConfig;

// Initialise the OpenNext Cloudflare dev shim so `next dev` can access Workers
// bindings (env / secrets) locally via getCloudflareContext(). No-op at build.
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';
// CI/sandbox previews do not expose a writable Wrangler registry. Keep the
// production-equivalent shim by default, with an explicit local escape hatch
// for rendering the Next UI without Workers bindings.
if (process.env.SKIP_CLOUDFLARE_DEV_SHIM !== '1') {
  initOpenNextCloudflareForDev();
}
