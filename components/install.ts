'use client';

/** Android's own install question, which the browser hands over when it's ready. */
type Offer = Event & { prompt(): Promise<unknown> };

let offer: Offer | null = null;
let open = false;

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
export const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const isShown = () => open;
export function show(on: boolean) {
  open = on;
  changed();
}

// Listening from the start: the browser makes its offer only once, maybe while you're still signing in.
if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    offer = e as Offer;
    changed();
  });
  addEventListener('appinstalled', () => {
    offer = null;
    show(false);
  });
}

const isIphone = () => /iPhone|iPod/.test(navigator.userAgent);
export const isPhone = () => isIphone() || /Android.*Mobile/.test(navigator.userAgent);
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true);

export type Way = 'offer' | 'iphone' | 'menu';
export const way = (): Way => (offer ? 'offer' : isIphone() ? 'iphone' : 'menu');
export const canInstall = () => !isInstalled() && (isPhone() || offer !== null);

/** Asks Android's question. It can be asked once per offer. */
export async function install() {
  await offer?.prompt().catch(() => {});
  offer = null;
  show(false);
}
