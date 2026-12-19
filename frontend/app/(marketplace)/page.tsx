import { MarketHome } from '@/components/marketplace';
import { metadataFor, Schema } from '@/lib/market-seo';
import { publicOrigin } from '@/lib/public-origin';
import { platformName } from '@/lib/platform';
const description =
  'Explore local tiffin services, connect with your kitchen and manage meal plans, deliveries and payments from one account.';
export const metadata = metadataFor(
  '/',
  'Local tiffin services & daily meal plans',
  description,
);
export default function Home() {
  return (
    <>
      <Schema
        data={{
          '@type': 'WebSite',
          name: platformName,
          url: publicOrigin + '/',
        }}
      />
      <MarketHome />
    </>
  );
}
