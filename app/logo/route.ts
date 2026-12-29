import { showPicture } from '@/lib/settings';

/** Your own logo. Anyone can load it, since the sign-in page shows it. */
export const GET = (request: Request) => showPicture('logo', request);
