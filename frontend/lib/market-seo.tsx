import 'server-only';
import { cache } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { publicOrigin } from './public-origin';
import { platformName } from './platform';

export const validSlug = (v: string) =>
  v.length <= 100 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v);
export const publicRead = cache(async (path: string) => {
  const api = process.env.API_ORIGIN || 'http://127.0.0.1:3301';
  const response = await fetch(api + '/api/public/' + path, {
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw Error('The public directory could not be loaded.');
  return response.json();
});
export type Place = {
  city: string;
  cityName: string;
  area: string;
  areaName: string;
  count: number;
};
export const places = (category: string): Promise<Place[]> =>
  publicRead('places?category=' + encodeURIComponent(category));
export const hasFilters = (
  params: Record<string, string | string[] | undefined>,
) =>
  Object.keys(params).some(
    (key) => !/^utm_(source|medium|campaign|content|term)$/.test(key),
  );
export function metadataFor(
  path: string,
  title: string,
  description: string,
  index = true,
  image = '/market/thali.webp',
): Metadata {
  const url = new URL(path, publicOrigin).href;
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index, follow: true },
    openGraph: {
      type: 'website',
      siteName: platformName,
      title,
      description,
      url,
      images: [{ url: image, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  };
}
export function Schema({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          '@context': 'https://schema.org',
          ...data,
        }).replace(/</g, '\\u003c'),
      }}
    />
  );
}
export type Crumb = [string, string];
export function Trail({ links }: { links: Crumb[] }) {
  const trail: Crumb[] = [['Home', '/'], ...links];
  return (
    <nav className="m-trail" aria-label="Breadcrumb">
      <ol>
        {trail.map(([name, path], i) => (
          <li key={path}>
            {i === trail.length - 1 ? (
              <span aria-current="page">{name}</span>
            ) : (
              <Link prefetch={false} href={path}>
                {name}
              </Link>
            )}
          </li>
        ))}
      </ol>
      <Schema
        data={{
          '@type': 'BreadcrumbList',
          itemListElement: trail.map(([name, path], i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name,
            item: publicOrigin + path,
          })),
        }}
      />
    </nav>
  );
}
