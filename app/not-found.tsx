import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="alone">
      <h1>That isn&apos;t here</h1>
      <p>The conversation may have been deleted.</p>
      <Link href="/inbox" className="btn">Go to the inbox</Link>
    </main>
  );
}
