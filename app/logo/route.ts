import { getLogo } from '@/lib/settings';

/** Your own logo. Anyone can load it, since the sign-in page shows it. */
export async function GET(request: Request) {
  const logo = await getLogo();
  if (!logo) return new Response('Not found', { status: 404 });
  const current = new URL(request.url).searchParams.get('v') === logo.version;
  return new Response(new Uint8Array(logo.data), {
    headers: {
      'Content-Type': logo.type,
      // An SVG opened on its own could otherwise run code here.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'Cache-Control': current ? 'public, max-age=31536000, immutable' : 'no-cache',
    },
  });
}
