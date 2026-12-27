import type { MetadataRoute } from 'next';
import { APP_NAME } from '@/lib/brand';

export const dynamic = 'force-static';

/** What a phone needs to install the app. Only the mail and sign-in pages link to it (see `installable`). */
export function GET() {
  const manifest: MetadataRoute.Manifest = {
    id: '/mail',
    name: APP_NAME,
    short_name: APP_NAME,
    description: 'Email for your own domain',
    start_url: '/mail/inbox',
    scope: '/',
    display: 'standalone',
    background_color: '#fffefb',
    theme_color: '#f1f0ea',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { 'Content-Type': 'application/manifest+json' } });
}
