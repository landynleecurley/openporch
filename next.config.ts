import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@electric-sql/pglite'],
  // Vercel refuses request bodies over 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: '4mb' }, agentUpgrade: false },
  // The setup guide offers the Worker's code to copy.
  outputFileTracingIncludes: { '/setup/[[...step]]': ['./workers/inbound.js'] },
  poweredByHeader: false,
  // Its badge covers the bottom of the sidebar.
  devIndicators: false,
  // Don't write an AGENTS.md into the project.
  agentRules: false,
  // Nothing here uses the image optimizer, so don't offer it to strangers.
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
        ],
      },
      // Everything but the front page is private.
      { source: '/(.+)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
};

export default nextConfig;
