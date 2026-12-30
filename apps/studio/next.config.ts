import path from 'node:path';
import type { NextConfig } from 'next';

const scriptSrc = process.env.NODE_ENV === 'production'
  ? "script-src 'self' 'unsafe-inline'"
  : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";

const csp = [
  "default-src 'self'",
  scriptSrc,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://github.com",
  "object-src 'none'",
].join('; ');

/*
 * Every response of an API route gets a sandboxing policy of its own. The Studio's API routes answer JSON and files; the few that serve a
 * page (a demo server's view opened directly, a promotion's movie and "What Cowork did" page) serve HTML that a model or the library
 * wrote, so it must never run as the Studio. This header rule comes after the site-wide one, and the later rule replaces the earlier
 * and any policy a route sets itself: such a page always runs in an opaque origin of its own, with its own inline scripts and styles,
 * nothing fetched, and no access to the person's session. Pages the Studio shows in a frame by srcdoc (the film's player) keep the
 * policy of the page that frames them.
 */
const apiCsp = [
  'sandbox allow-scripts allow-forms allow-popups',
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'media-src data: blob:',
  'font-src data:',
  'frame-src data: blob: about:',
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const nextConfig: NextConfig = {
  output: 'standalone',
  // Uploads pass through middleware, which buffers a request's body up to this size and cuts off the rest: keep it above the largest
  // request (a 25 MB evidence file; recordings and workshop packs come in parts of 16 MB).
  experimental: { middlewareClientMaxBodySize: '64mb' },
  serverExternalPackages: ['@azure/identity', '@azure/storage-blob', '@github/copilot-sdk', 'unpdf', 'playwright-core'],
  outputFileTracingRoot: path.join(import.meta.dirname, '..', '..'),
  outputFileTracingIncludes: {
    '/*': ['../../config/**/*', '../../fixtures/adventure-works/**/*'],
  },
  // Pictures are served as they are: Next's image endpoint, which answers without sign-in, stays off.
  images: { unoptimized: true },
  eslint: { ignoreDuringBuilds: true },
  // pptxgenjs references node: built-ins for its Node build; the browser never uses them.
  webpack(config, { isServer, webpack }) {
    if (!isServer) {
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^node:/, (resource: { request: string }) => {
        resource.request = resource.request.replace(/^node:/, '');
      }));
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, https: false, http: false, path: false, os: false, stream: false, zlib: false, url: false };
    }
    return config;
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }, {
      source: '/api/:path*',
      headers: [{ key: 'Content-Security-Policy', value: apiCsp }],
    }];
  },
};

export default nextConfig;
