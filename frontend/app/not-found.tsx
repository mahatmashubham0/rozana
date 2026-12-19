import Link from 'next/link';
export default function Missing() {
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <p className="font-bold text-primary">404</p>
      <h1 className="my-4 text-3xl font-bold">This page is unavailable</h1>
      <p>
        The address may have changed or the kitchen may have paused its listing.
      </p>
      <Link
        className="mt-6 inline-block rounded-xl bg-primary px-5 py-3 text-white"
        href="/explore"
      >
        Explore services
      </Link>
    </main>
  );
}
