import { cache } from 'react';
import { notFound } from 'next/navigation';
import { StorePage } from '@/components/marketplace/store';
import { media, urlOf, type Detail } from '@/components/marketplace/types';
import {
  metadataFor,
  hasFilters,
  Schema,
  Trail,
  type Crumb,
} from '@/lib/market-seo';
import { publicOrigin } from '@/lib/public-origin';
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  params: Promise<{
    category: string;
    city: string;
    area: string;
    slug: string;
  }>;
};
const store = cache(async (path: string): Promise<Detail> => {
  const res = await fetch(
    (process.env.API_ORIGIN || 'http://127.0.0.1:3301') +
      '/api/public/vendors/' +
      path,
    { cache: 'no-store', signal: AbortSignal.timeout(5500) },
  );
  if (res.status === 404 || res.status === 400) notFound();
  if (!res.ok) throw Error('Unable to load the storefront.');
  return res.json();
});
async function get(params: Props['params']) {
  const { category, city, area, slug } = await params;
  const parts = [category, city, area, slug];
  if (
    !parts.every((s) => s.length <= 100 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s))
  )
    notFound();
  return store(parts.join('/'));
}
export async function generateMetadata({ params, searchParams }: Props) {
  const s = await get(params);
  return metadataFor(
    urlOf(s),
    s.name + ' · ' + s.areaName + ', ' + s.cityName,
    s.description,
    !s.isDemo && !hasFilters(await searchParams),
    media(s.cover) || undefined,
  );
}
export default async function Page({ params }: Props) {
  const s = await get(params);
  const path = urlOf(s);
  const category = '/' + s.category;
  const trail: Crumb[] = [['Tiffin services', category]];
  if (
    !s.isDemo &&
    s.coverage.some((c) => c.city === s.city && c.area === s.area)
  ) {
    trail.push(
      [s.cityName, category + '/' + s.city],
      [s.areaName, category + '/' + s.city + '/' + s.area],
    );
  }
  trail.push([s.name, path]);
  return (
    <>
      <StorePage store={s} breadcrumb={<Trail links={trail} />} />
      {!s.isDemo && (
        <Schema
          data={{
            '@type': 'Service',
            name: s.name,
            url: publicOrigin + path,
            description: s.description,
            serviceType: 'Tiffin delivery',
            provider: { '@type': 'Organization', name: s.name },
            ...(media(s.cover) ? { image: publicOrigin + media(s.cover) } : {}),
            areaServed: s.coverage.map((c) => c.areaName + ', ' + c.cityName),
            offers: s.offers.map((o) => ({
              '@type': 'Offer',
              name: o.name,
              price: o.price,
              priceCurrency: s.currency,
              url: publicOrigin + path + '#plans',
            })),
            ...(s.reviewCount && s.rating
              ? {
                  aggregateRating: {
                    '@type': 'AggregateRating',
                    ratingValue: s.rating,
                    reviewCount: s.reviewCount,
                  },
                }
              : {}),
          }}
        />
      )}
    </>
  );
}
