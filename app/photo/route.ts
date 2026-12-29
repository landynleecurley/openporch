import { isSignedIn } from '@/lib/auth';
import { showPicture } from '@/lib/settings';

/** Your photo, which only you see. */
export async function GET(request: Request) {
  return (await isSignedIn()) ? showPicture('photo', request) : new Response('Not signed in', { status: 401 });
}
