import Link from 'next/link';

/** Requests outside any locale (rare: middleware redirects to /bn) get a minimal bilingual page. */
export default function GlobalNotFound() {
  return (
    <html lang="bn-BD">
      <body style={{ fontFamily: 'system-ui, sans-serif', padding: 40 }}>
        <h1>পাতাটি পাওয়া যায়নি · Page not found</h1>
        <p>
          <Link href="/bn">হোম</Link> · <Link href="/en">Home</Link>
        </p>
      </body>
    </html>
  );
}
