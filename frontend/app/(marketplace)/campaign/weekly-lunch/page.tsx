import Link from 'next/link';
import { metadataFor } from '@/lib/market-seo';
import { Editorial } from '@/components/marketplace/editorial';

export const metadata = metadataFor(
  '/campaign/weekly-lunch',
  'A week of lunches, planned',
  'Compare weekly lunch options from kitchens delivering to your area.',
  false,
);
export default function Page() {
  return (
    <Editorial
      path="/campaign/weekly-lunch"
      label="Weekly lunch"
      title="A week of lunches, planned"
    >
      <p>
        Choose your delivery area and compare weekly menus, lunch slots,
        included meals and prices. Confirm your schedule with the kitchen before
        starting.
      </p>
      <Link className="m-primary" href="/tiffin?cadence=WEEKLY&slot=lunch">
        Find weekly lunch plans
      </Link>
    </Editorial>
  );
}
