import Link from 'next/link';
import { metadataFor } from '@/lib/market-seo';
import { Editorial } from '@/components/marketplace/editorial';

export const metadata = metadataFor(
  '/blog/choosing-a-tiffin-plan',
  'How to compare weekly and monthly tiffin plans',
  'Compare effective meal costs, delivery weekdays and expiry rules before choosing a tiffin subscription.',
  true,
);
export default function Page() {
  return (
    <Editorial
      path="/blog/choosing-a-tiffin-plan"
      label="Choosing a plan"
      title="How to compare weekly and monthly tiffin plans"
    >
      <p>
        Start with your actual week. If you work from home on Fridays, a Monday
        to Thursday lunch plan may fit better than a lower-priced seven-day
        package.
      </p>
      <h2>Count meals, not calendar days</h2>
      <p>
        For example, a ₹700 package with seven lunches costs ₹100 per lunch. If
        two unused credits expire, the five lunches you eat cost ₹140 each.
        Compare the number of credits with the number of days you expect to
        order.
      </p>
      <h2>Check the delivery slot</h2>
      <p>
        Confirm your address is in the service area. Ask whether lunch and
        dinner each use a credit, and whether delivery charges are included.
      </p>
      <h2>Read the skip and renewal rules</h2>
      <p>
        Look for the skip cutoff, whether a pause extends the expiry date and
        what happens to unused credits on renewal. When you try a new kitchen, a
        weekly plan can give you time to check timing and portions.
      </p>
    </Editorial>
  );
}
