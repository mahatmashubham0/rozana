import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { viewer } from '@/components/marketplace';
import { platformName } from '@/lib/platform';
import { metadataFor } from '@/lib/market-seo';
export const metadata = metadataFor(
  '/become-a-vendor',
  'Manage your tiffin business',
  'Organise customer requests, recurring meals, delivery schedules and payments in one place.',
);
export default async function Become() {
  const { user } = await viewer();
  return (
    <main className="m-width m-page">
      <section className="m-detail" data-theme="tiffin">
        <div>
          <h1>Run your kitchen with {platformName}</h1>
          <p>
            Manage daily tiffin orders, meal credits, delivery schedules and
            payments. Invite customers with your own vendor code.
          </p>
          {user?.customer && !user.vendor ? (
            <p>To register a business, sign out and create a vendor account.</p>
          ) : (
            <Link
              className="m-primary"
              href={user ? user.redirect : '/register?role=vendor'}
            >
              {user?.vendor
                ? 'Vendor dashboard'
                : user
                  ? 'Continue setup'
                  : 'Register your business'}{' '}
              <ArrowRight size={18} />
            </Link>
          )}
        </div>
        <Image
          src="/market/tiffin.webp"
          width={480}
          height={480}
          sizes="280px"
          alt="Stacked steel tiffin with rice, rotis and paneer"
        />
      </section>
    </main>
  );
}
