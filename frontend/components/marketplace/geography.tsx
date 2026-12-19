import { cache } from 'react';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import {
  places,
  publicRead,
  Trail,
  Schema,
  metadataFor,
  hasFilters,
  validSlug,
  type Crumb,
  type Place,
} from '@/lib/market-seo';
import { publicOrigin } from '@/lib/public-origin';
import { StoreCards } from './directory';
import { urlOf, type Results } from './types';
type Region = { category: string; city: string; area?: string };
type Props = {
  params: Promise<Region>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export function AreaLinks({
  zones,
  category,
  city,
}: {
  zones: Place[];
  category: string;
  city?: string;
}) {
  const links = new Map<string, string>();
  for (const z of zones) {
    if (city && city !== z.city) continue;
    const path = '/' + category + '/' + z.city;
    links.set(
      city ? path + '/' + z.area : path,
      city ? z.areaName : z.cityName,
    );
  }
  if (!links.size) return null;
  return (
    <section id="delivery-areas" className="m-zones">
      <h2>{city ? 'Delivery areas' : 'Explore by city'}</h2>
      <div>
        {[...links].map(([href, name]) => (
          <Link key={href} prefetch={false} href={href}>
            {name} <span aria-hidden>→</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
const load = cache(async (category: string, city: string, area?: string) => {
  if (!validSlug(category) || !validSlug(city) || (area && !validSlug(area)))
    notFound();
  const zones = await places(category);
  const here = zones.find((z) => z.city === city && (!area || z.area === area));
  if (!here) notFound();
  const scope = area ? 'city=' + city + '&area=' + area : 'serviceCity=' + city;
  const result: Results = await publicRead(
    'vendors?category=' + category + '&organic=1&limit=12&' + scope,
  );
  if (!result.total) notFound();
  const place = area ? here.areaName + ', ' + here.cityName : here.cityName;
  const path = '/' + category + '/' + city + (area ? '/' + area : '');
  const title = 'Tiffin services in ' + place;
  const count = zones.filter((z) => z.city === city).length;
  const kitchens =
    result.total === 1
      ? 'One kitchen delivers'
      : result.total + ' kitchens deliver';
  const description = area
    ? kitchens +
      ' to ' +
      place +
      '. Check lunch and dinner times, meal credits and prices before choosing a plan.'
    : kitchens +
      ' across ' +
      count +
      (count === 1 ? ' neighbourhood' : ' neighbourhoods') +
      ' in ' +
      place +
      '. Select your area to see nearby options and estimated distances.';
  const crumbs: Crumb[] = [
    ['Tiffin services', '/' + category],
    [here.cityName, '/' + category + '/' + city],
  ];
  if (area) crumbs.push([here.areaName, path]);
  return { path, title, description, crumbs, zones, result };
});
export async function regionMetadata({ params, searchParams }: Props) {
  const { category, city, area } = await params;
  const r = await load(category, city, area);
  return metadataFor(
    r.path,
    r.title,
    r.description,
    !hasFilters(await searchParams),
  );
}
export async function RegionPage({ params }: Props) {
  const { category, city, area } = await params;
  const { result, title, description, crumbs, zones } = await load(
    category,
    city,
    area,
  );
  return (
    <main className="m-width m-page">
      <Trail links={crumbs} />
      <header className="m-region m-region-illustrated">
        <div>
          <span>LOCAL MEAL PLANS</span>
          <h1>{title}</h1>
          <p>{description}</p>
          <Link
            className="m-primary"
            href={
              area
                ? '/' + category + '?city=' + city + '&area=' + area
                : '#delivery-areas'
            }
          >
            {area ? 'Filter plans in this area' : 'Choose your area'}
          </Link>
        </div>
        <Image
          width={260}
          height={260}
          src="/market/thali-384.avif"
          alt="A thali with roti, rice and seasonal vegetables"
          unoptimized
        />
      </header>
      {!area && <AreaLinks zones={zones} category={category} city={city} />}
      <section aria-labelledby="available">
        <h2 id="available" className="mb-5 text-2xl font-extrabold">
          Kitchens serving this {area ? 'area' : 'city'}
        </h2>
        <StoreCards items={result.items} />
      </section>
      <Schema
        data={{
          '@type': 'ItemList',
          itemListElement: result.items.map((v, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: v.name,
            url: publicOrigin + urlOf(v),
          })),
        }}
      />
    </main>
  );
}
