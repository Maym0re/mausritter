import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="text-center">
      <h1 className="font-display text-3xl">Lost in the tall grass</h1>
      <p className="mt-2 text-ink-muted">This page does not exist.</p>
      <Link className="mt-4 inline-block text-accent underline" href="/">
        Back home
      </Link>
    </div>
  );
}
