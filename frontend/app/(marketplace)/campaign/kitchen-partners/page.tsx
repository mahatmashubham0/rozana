import Link from 'next/link';
import { metadataFor } from '@/lib/market-seo';
import { Editorial } from '@/components/marketplace/editorial';

export const metadata = metadataFor(
  '/campaign/kitchen-partners',
  'Bring your kitchen online',
  'Publish your menu and manage recurring meal requests from one vendor account.',
  false,
);
export default function Page() {
  return (
    <Editorial
      path="/campaign/kitchen-partners"
      label="Kitchen partners"
      title="Bring your kitchen online"
    >
      <p>
        Show the meals and delivery areas you choose. Review customer requests,
        schedule deliveries and manage collections from the vendor dashboard.
      </p>
      <Link className="m-primary" href="/become-a-vendor">
        Become a vendor
      </Link>
    </Editorial>
  );
}
