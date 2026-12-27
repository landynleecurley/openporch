import type { Metadata } from 'next';
import { APP_NAME } from './brand';

/** Sample mail, no sign-in, and nothing is really sent. */
export const DEMO = process.env.DEMO === '1';
/** Lets phones install the app. Not the demo, which is only for looking around. */
export const installable: Metadata = DEMO ? {} : { manifest: '/app.webmanifest', appleWebApp: { title: APP_NAME } };
