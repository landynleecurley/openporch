import type { Metadata, Viewport } from 'next';
import { Schibsted_Grotesk } from 'next/font/google';
import { APP_NAME } from '@/lib/brand';
import './globals.css';

const font = Schibsted_Grotesk({ subsets: ['latin'], variable: '--font' });

export const metadata: Metadata = { title: { default: APP_NAME, template: `%s · ${APP_NAME}` }, robots: { index: false } };
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f1f0ea' },
    { media: '(prefers-color-scheme: dark)', color: '#151714' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={font.variable}>
      <body>{children}</body>
    </html>
  );
}
