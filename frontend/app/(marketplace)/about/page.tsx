import Link from 'next/link';
import { metadataFor } from '@/lib/market-seo';
import { Editorial } from '@/components/marketplace/editorial';
import { platformName } from '@/lib/platform';

export const metadata = metadataFor(
  '/about',
  'Find a kitchen for your daily routine',
  'Learn how local kitchens and customers use the marketplace to plan meals, deliveries and payments.',
  true,
);
export default function Page() {
  return (
    <Editorial
      path="/about"
      label="About"
      title="Find a kitchen for your daily routine"
    >
      <p>
        {platformName} brings local tiffin services and their customers
        together. You can compare plans before creating an account, then manage
        each kitchen’s deliveries and payments separately.
      </p>
      <h2>How a meal plan starts</h2>
      <p>
        Choose your area and open a kitchen to review its menu, prices and
        policies. The kitchen checks your request and confirms your schedule.
        Your other vendor connections stay in place.
      </p>
      <h2>For kitchen owners</h2>
      <p>
        Choose which menus, offers and photos appear in the directory. Keep
        customer records, balances and delivery routes in your private
        workspace.
      </p>
      <Link href="/become-a-vendor">List your kitchen →</Link>
    </Editorial>
  );
}
