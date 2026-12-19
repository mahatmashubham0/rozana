import Link from 'next/link';
import { metadataFor } from '@/lib/market-seo';
import { Editorial } from '@/components/marketplace/editorial';
import { platformName } from '@/lib/platform';
import { contactEmail } from '@/lib/marketing';
export const metadata = metadataFor(
  '/contact',
  'Get help with a meal plan',
  'Find the right place to ask about a delivery, report a problem or contact the platform.',
  !!contactEmail,
);
export default function Page() {
  return (
    <Editorial
      path="/contact"
      label="Contact"
      title="Get help with a meal plan"
    >
      <h2>Meal or payment question</h2>
      <p>
        Open <Link href="/my-plans">My plans</Link>, choose the kitchen and
        select Support. For a missed delivery, use Report issue on the meal so
        the kitchen can see the date and slot.
      </p>
      <h2>Account help</h2>
      <p>
        Use <Link href="/forgot-password">password recovery</Link> if you cannot
        log in.
      </p>
      {contactEmail && (
        <p>
          For help with {platformName}, email{' '}
          <a href={'mailto:' + contactEmail}>{contactEmail}</a>. Please leave
          passwords, OTPs and payment details out of your message.
        </p>
      )}
    </Editorial>
  );
}
