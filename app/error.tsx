'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="alone">
      <h1>Your mail didn&apos;t load</h1>
      <p>Nothing is lost. Try again in a moment.</p>
      <button type="button" className="btn" onClick={reset}>Try again</button>
    </main>
  );
}
