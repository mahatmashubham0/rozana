'use client';
import { Button } from '@/components/ui/button';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl p-12">
      <h1 className="mb-4 text-2xl font-semibold">
        We couldn’t load this page
      </h1>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
