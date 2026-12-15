import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');
const isDev = process.env.NODE_ENV !== 'production';

/**
 * Production build checks. They stop a build that would publish placeholder URLs or demo sign-in.
 *  - NEXT_PUBLIC_SITE_URL must be the real https origin (sitemap, hreflang and canonical links use it).
 *  - NEXT_PUBLIC_DEMO_ACCOUNTS (mock accounts with a shared password) is only allowed for a localhost build, i.e. the
 *    e2e suite. A public site never gets demo sign-in.
 */
function checkProductionBuild() {
  const problems: string[] = [];
  const raw = process.env.NEXT_PUBLIC_SITE_URL ?? '';
  let site: URL | null = null;
  try {
    site = raw ? new URL(raw) : null;
  } catch {
    site = null;
  }
  const local = !!site && ['localhost', '127.0.0.1'].includes(site.hostname);
  if (!site)
    problems.push(
      'NEXT_PUBLIC_SITE_URL is not set (the live https origin, e.g. https://www.your-domain.com).',
    );
  else if (/\.(example|test|invalid|localhost)$/.test(site.hostname))
    problems.push(`NEXT_PUBLIC_SITE_URL is a placeholder domain: ${raw}`);
  else if (!local && site.protocol !== 'https:') problems.push(`NEXT_PUBLIC_SITE_URL must use https: ${raw}`);
  if (process.env.NEXT_PUBLIC_DEMO_ACCOUNTS === 'true' && !local)
    problems.push('NEXT_PUBLIC_DEMO_ACCOUNTS=true is only allowed for a localhost build (e2e tests).');
  if (process.env.NEXT_PUBLIC_SHOW_DEV_PANEL === 'true' && !local)
    problems.push('NEXT_PUBLIC_SHOW_DEV_PANEL=true is only allowed for a localhost build.');
  if (problems.length) {
    throw new Error(`Production build stopped:\n  - ${problems.join('\n  - ')}`);
  }
}

// Origins the browser may call: the configured API base URL and the live backend (if any).
const originsOf = (...urls: (string | undefined)[]) =>
  urls.filter((u): u is string => !!u && u.startsWith('http')).map((u) => new URL(u).origin);
const connectOrigins = originsOf(process.env.NEXT_PUBLIC_API_BASE_URL, process.env.NEXT_PUBLIC_REAL_API_URL);
// Visualizer: textures are shown from the public R2 URL; uploads go straight to R2 with presigned URLs.
const textureOrigins = originsOf(process.env.NEXT_PUBLIC_TEXTURE_BASE_URL);
const uploadOrigins = originsOf(process.env.NEXT_PUBLIC_R2_UPLOAD_ORIGIN);

// Surface detection downloads its model and runtime (Hugging Face and jsDelivr by default; both can be moved to
// our own storage with the NEXT_PUBLIC_SEG_* variables).
const segOrigins = [
  'https://huggingface.co',
  'https://*.huggingface.co',
  'https://*.hf.co',
  'https://cdn.jsdelivr.net',
  ...originsOf(process.env.NEXT_PUBLIC_SEG_MODEL_HOST, process.env.NEXT_PUBLIC_SEG_WASM_BASE),
];

// Content Security Policy. 'unsafe-eval' only in dev (React refresh).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  // Saved designs' pictures are short-lived signed links on the R2 API origin (the private bucket).
  `img-src 'self' data: blob: ${[...new Set([...textureOrigins, ...uploadOrigins])].join(' ')}`.trim(),
  "font-src 'self' data:",
  // The detection hosts are here too: in mock mode the mock service worker re-fetches the worker's downloads under
  // this policy.
  `connect-src 'self' ${[...new Set([...connectOrigins, ...textureOrigins, ...uploadOrigins, ...segOrigins])].join(' ')}`,
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

// The detection worker runs under its own script's CSP: WebAssembly compile and the runtime loaded from a blob: URL.
const workerCsp = [
  "default-src 'self'",
  `script-src 'self' blob: 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ''}`,
  `connect-src 'self' blob: ${[...new Set([...connectOrigins, ...segOrigins])].join(' ')}`,
  "img-src 'self' data: blob:",
  "base-uri 'self'",
].join('; ');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  compress: true,
  images: { formats: ['image/avif','image/webp'], minimumCacheTTL: 86400 },
  experimental: { optimizePackageImports: ['lucide-react'] },
  poweredByHeader: false,
  // Always defined, so the build inlines it: lib/demo.ts then folds to a constant and a build without demo accounts
  // contains no demo password, code or hint at all (an undefined variable would stay a runtime lookup).
  env: {
    NEXT_PUBLIC_DEMO_ACCOUNTS: process.env.NEXT_PUBLIC_DEMO_ACCOUNTS === 'true' ? 'true' : 'false',
    // Judge Demo (five mock judge accounts) is on unless explicitly disabled; see lib/demo.ts.
    NEXT_PUBLIC_JUDGE_DEMO: process.env.NEXT_PUBLIC_JUDGE_DEMO === 'false' ? 'false' : 'true',
  },
  webpack(config: { module: { rules: unknown[] } }) {
    // The detection worker loads the ONNX runtime from NEXT_PUBLIC_SEG_WASM_BASE (jsDelivr by default). Without
    // this, webpack would also copy the runtime's 27 MB default build into the site, over Cloudflare's 25 MiB
    // limit for one static file.
    config.module.rules.push({ test: /[\\/]node_modules[\\/]onnxruntime-web[\\/]/, parser: { url: false } });
    return config;
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Live AR: WebXR needs xr-spatial-tracking; the snapshot (raw camera access) also needs camera.
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), xr-spatial-tracking=(self), microphone=(), geolocation=()',
          },
        ],
      },
      // Never indexed, and not named in robots.txt (that file is public).
      ...['/:locale/admin', '/:locale/admin/:path*', '/:locale/design-preview', '/mock-api/:path*'].map(
        (source) => ({
          source,
          headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }],
        }),
      ),
      { source: '/brand/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
      // Static scripts (including the detection worker); later rules override the header above.
      {
        source: '/_next/static/:path*',
        headers: [{ key: 'Content-Security-Policy', value: workerCsp }],
      },
    ];
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) checkProductionBuild();
  return withNextIntl(nextConfig);
}
