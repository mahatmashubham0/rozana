import Link from 'next/link';
import { metadataFor } from '@/lib/market-seo';
import { Editorial } from '@/components/marketplace/editorial';

export const metadata = metadataFor(
  '/blog',
  'Tiffin guides',
  'Practical guides for choosing a meal plan and understanding credits, delivery days and skip policies.',
  true,
);
export default function Page() {
  return (
    <Editorial path="/blog" label="Blog" title="Tiffin guides">
      <p>Make the most of your daily deliveries.</p>
      <h2>
        <Link href="/blog/choosing-a-tiffin-plan">
          How to compare weekly and monthly tiffin plans →
        </Link>
      </h2>
      <p>
        Check how many lunches you will actually receive, what a skipped day
        costs and how long your credits last.
      </p>
    </Editorial>
  );
}
