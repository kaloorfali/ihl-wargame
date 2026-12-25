import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const milsymbolEntry = fileURLToPath(new URL('./node_modules/milsymbol/index.js', import.meta.url));
const milsymbolTurbopackEntry = './node_modules/milsymbol/index.js';
const isProd = process.env.NODE_ENV === 'production';
const isWindows = process.platform === 'win32';
const readOrigin = (value) => {
  try {
    return value?.trim() ? new URL(value.trim()).origin : undefined;
  } catch {
    return undefined;
  }
};
const siteOrigin = readOrigin(process.env.NEXT_PUBLIC_APP_URL);
const siteHost = siteOrigin ? new URL(siteOrigin).host : undefined;
const supabaseOrigin = readOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
const mcpOrigin = readOrigin(process.env.NEXT_PUBLIC_MCP_URL);
// Upgrading http to https would break a plain local install.
const servedOverHttps = siteOrigin?.startsWith('https://') ?? false;
const joinSources = (...sources) => sources.filter(Boolean).join(' ');
const mapTileOrigins = [
  'https://tile.openstreetmap.org',
  'https://*.tile.openstreetmap.org',
  'https://*.tile.opentopomap.org',
  'https://server.arcgisonline.com',
  'https://tiles.openfreemap.org',
  'https://tiles.mapterhorn.com',
  'https://elevation-tiles-prod.s3.amazonaws.com',
];
const mapTileOriginList = mapTileOrigins.join(' ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep "next dev" from writing its own text into AGENTS.md.
  agentRules: false,
  // Next/Turbopack currently emits traced chunk names like `node:inspector`,
  // which cannot be copied into standalone output on Windows filesystems.
  output: isWindows ? undefined : 'standalone',
  reactStrictMode: true,

  // Optimize browser-side package imports where Next can safely split them.
  experimental: {
    agentUpgrade: false,
    // Optimize package imports for better tree-shaking
    // This enables modular imports to reduce bundle size
    optimizePackageImports: [
      'lucide-react',        // Icon library - only import used icons
      '@supabase/supabase-js',
      'maplibre-gl',
      'react-markdown',
      'zod',                 // Validation library
      'date-fns',            // Date utilities (if used)
    ],
  },

  // Bundle analyzer (uncomment to analyze bundle)
  // To use: npm run build && open .next/analyze/*.html
  // bundleAnalyzer: {
  //   enabled: process.env.ANALYZE === 'true',
  // },

  // Turbopack configuration (default bundler in Next.js 16)
  turbopack: {
    // Set the root directory to silence the lockfile warning
    root: __dirname,
    resolveAlias: {
      // Prevent a local workspace folder named "milsymbol" from shadowing
      // the npm package under Turbopack's baseUrl-aware resolution.
      milsymbol: milsymbolTurbopackEntry,
    },
  },

  // Security headers
  async headers() {
    // Content Security Policy
    const scriptSrc = [
      "script-src 'self'",
      "https://www.googletagmanager.com",
    ];
    // TODO(post-launch): Replace 'unsafe-inline' with per-request nonces via middleware.
    // Next.js 16 propagates nonces from x-nonce header to its runtime <script> tags
    // (see https://nextjs.org/docs/app/building-your-application/configuring/content-security-policy).
    // Doing this requires creating middleware.ts that generates a fresh nonce per request and
    // sets the CSP header dynamically (overriding this static one). Deferred until we have
    // E2E coverage that asserts every inline script tag carries the nonce.
    scriptSrc.push("'unsafe-inline'");
    if (!isProd) {
      // Dev also needs 'unsafe-eval' for hot module replacement
      scriptSrc.push("'unsafe-eval'");
    }

    const cspDirectives = [
      "default-src 'self'",
      // Scripts: self + application domains
      joinSources(...scriptSrc),
      // Styles: self + inline (Tailwind/React) + Google Fonts
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      // Images: self + data URIs + blob + map tiles + Supabase storage
      joinSources("img-src 'self' data: blob:", mapTileOriginList, supabaseOrigin, 'https://*.supabase.co'),
      // Media: self only
      "media-src 'self'",
      // Connect: self + Supabase + MCP health check + map tiles + Google Analytics + Sentry
      joinSources(
        "connect-src 'self'",
        mcpOrigin,
        supabaseOrigin,
        supabaseOrigin?.replace(/^http/, 'ws'),
        'https://*.supabase.co wss://*.supabase.co',
        mapTileOriginList,
        'https://overpass-api.de https://nominatim.openstreetmap.org',
        'https://*.google-analytics.com https://analytics.google.com',
        'https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io',
      ),
      // Fonts: self + Google Fonts
      "font-src 'self' https://fonts.gstatic.com",
      // Frames: none (clickjacking protection)
      "frame-ancestors 'none'",
      // Forms: self only
      "form-action 'self'",
      // Base URI: self only
      "base-uri 'self'",
      // Object/embed: none
      "object-src 'none'",
      // Worker: self + blob (for service worker)
      "worker-src 'self' blob:",
      // Upgrade insecure requests in production
      ...(isProd && servedOverHttps ? ["upgrade-insecure-requests"] : []),
    ].join('; ');

    return [
      {
        source: '/:path*',
        headers: [
          // HSTS - Force HTTPS for 1 year, include subdomains
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
          // Content Security Policy
          {
            key: 'Content-Security-Policy',
            value: cspDirectives,
          },
          // Prevent clickjacking
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          // Prevent MIME type sniffing
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          // Control referrer information
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          // Legacy XSS protection (for older browsers)
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          // Restrict browser features
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(self), payment=(), usb=()',
          },
        ],
      },
    ];
  },

  // Webpack config for production build (Turbopack is dev-only)
  webpack: (config, { isServer }) => {
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      milsymbol: milsymbolEntry,
    };

    return config;
  },

  // Image optimization domains
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
    ],
  },

  // Canonical host: www serves identical content, which keeps Google from
  // indexing the site ("duplicate without user-selected canonical").
  async redirects() {
    if (!siteOrigin || siteHost.startsWith('www.') || siteHost.startsWith('localhost')) return [];
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: `www.${siteHost}` }],
        destination: `${siteOrigin}/:path*`,
        permanent: true,
      },
    ];
  },

  // Rewrites for backwards compatibility during migration
  async rewrites() {
    return [];
  },
};

export default nextConfig;
