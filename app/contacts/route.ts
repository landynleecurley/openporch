import { isSignedIn } from '@/lib/auth';
import { findContacts } from '@/lib/rules';
import { clean, oneLine } from '@/lib/text';

/** Suggestions while typing who an email is to. */
export async function GET(request: Request) {
  if (!(await isSignedIn())) return Response.json([], { status: 401 });
  const typed = oneLine(clean(new URL(request.url).searchParams.get('q'))).slice(0, 100);
  return Response.json(typed ? await findContacts(typed) : []);
}
