import { cache } from 'react';
import {
  catalog,
  ServiceDetails,
  CategoryList,
} from '@/components/marketplace';
import { Directory } from '@/components/marketplace/directory';
import { AreaLinks } from '@/components/marketplace/geography';
import type { Results } from '@/components/marketplace/types';
import {
  Trail,
  places,
  metadataFor,
  hasFilters,
  publicRead,
} from '@/lib/market-seo';
import { notFound } from 'next/navigation';
type Props = {
  params: Promise<{ category: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const load = cache(async (category: string) => {
  const services = await catalog();
  if (!services) return null;
  const item = services.find((s) => s.slug === category);
  if (!item) notFound();
  const locations = item.enabled ? await places(item.slug) : [];
  return { item, locations };
});
export async function generateMetadata({ params, searchParams }: Props) {
  const category = await load((await params).category);
  if (!category) return { robots: { index: false } };
  const { item, locations } = category;
  return metadataFor(
    '/' + item.slug,
    item.title,
    item.summary || 'Find ' + item.title + ' in your area.',
    !!locations.length && !hasFilters(await searchParams),
    item.image ? '/market/' + item.image + '.webp' : undefined,
  );
}
export default async function Category({ params, searchParams }: Props) {
  const category = await load((await params).category);
  if (!category)
    return (
      <main className="m-width m-page">
        <CategoryList items={null} />
      </main>
    );
  const { item, locations } = category;
  if (!item.enabled) return <ServiceDetails item={item} />;
  const initial: Results | undefined = hasFilters(await searchParams)
    ? undefined
    : await publicRead('vendors?category=' + item.slug);
  return (
    <Directory
      item={item}
      initial={initial}
      breadcrumb={
        <Trail
          links={[
            ['Explore', '/explore'],
            [item.title, '/' + item.slug],
          ]}
        />
      }
    >
      <AreaLinks zones={locations} category={item.slug} />
    </Directory>
  );
}
