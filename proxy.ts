import { type NextRequest, NextResponse } from 'next/server';

/**
 * Opening a mail page without being signed in leads to the sign-in page, which
 * leads back afterwards, like for a link someone saved. A redirect in
 * next.config.ts can't do this: hosts don't agree on how to write the address.
 */
export function proxy(request: NextRequest) {
  if (process.env.DEMO === '1') return;
  const { pathname, search } = new URL(request.url);
  return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(pathname + search)}`, request.url));
}

export const config = {
  matcher: [{
    source: '/mail/:path+',
    // The cookie in lib/brand.ts. This only accepts plain values.
    missing: [{ type: 'cookie', key: '__Host-session' }, { type: 'cookie', key: 'inbox_session' }],
    // Only when a page is opened, not for what the app asks for in the background.
    has: [{ type: 'header', key: 'accept', value: '.*text/html.*' }],
  }],
};
