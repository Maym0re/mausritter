'use client';

/** Last-resort boundary for errors in the root layout itself; it must render its own html/body. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: 'system-ui, sans-serif',
          background: '#f6f0e1',
          color: '#2a2118',
          padding: '4rem 1rem',
          textAlign: 'center',
        }}
      >
        <h1>Something went wrong</h1>
        <p>The app could not load. Your saved data is safe.</p>
        <button type="button" onClick={reset} style={{ marginTop: '1rem', padding: '0.5rem 1rem' }}>
          Try again
        </button>
      </body>
    </html>
  );
}
