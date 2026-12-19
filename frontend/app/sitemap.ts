import type { MetadataRoute } from 'next';
import { publicOrigin } from '@/lib/public-origin';
import { places, publicRead, validSlug } from '@/lib/market-seo';
import { contactEmail } from '@/lib/marketing/config';

export const dynamic = 'force-dynamic';
type Entry = { category: string; city: string; area: string; slug: string };
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const paths = new Set([
    '/',
    '/explore',
    '/become-a-vendor',
    '/about',
    '/blog',
    '/blog/choosing-a-tiffin-plan',
  ]);
  if (contactEmail) paths.add('/contact');
  let cursor: string | null = null;
  const categories = new Set<string>();
  do {
    const page: { items: Entry[]; next: string | null } = await publicRead(
      'pages' + (cursor ? '?after=' + cursor : ''),
    );
    for (const entry of page.items) {
      const { category, city, area, slug } = entry;
      if (![category, city, area, slug].every(validSlug)) continue;
      categories.add(category);
      paths.add('/' + [category, city, area, slug].join('/'));
    }
    if (page.next && page.next === cursor)
      throw Error('Directory cursor did not advance.');
    cursor = page.next;
  } while (cursor);
  for (const category of categories) {
    paths.add('/' + category);
    for (const place of await places(category)) {
      const city = '/' + category + '/' + place.city;
      paths.add(city);
      paths.add(city + '/' + place.area);
    }
  }
  return Array.from(paths, (path) => ({ url: publicOrigin + path }));
}
