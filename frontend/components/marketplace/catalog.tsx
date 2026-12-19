'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  MapPin,
  Search,
  Store,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMarket } from './state';
import { matches, describe, photo, type Category } from './types';

export function CategoryList({
  items,
  searchable = false,
}: {
  items: Category[] | null;
  searchable?: boolean;
}) {
  const [query, search] = useState('');
  if (!items)
    return (
      <div role="alert" className="m-empty">
        We couldn’t load the services.{' '}
        <button onClick={() => location.reload()}>Try again</button>
      </div>
    );
  if (!items.length)
    return <p className="m-empty">There are no services to explore yet.</p>;
  const filtered = items.filter((c) => matches(c, query));
  return (
    <>
      {searchable && (
        <label className="m-field m-filter">
          <Search />
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Search for a service or meal"
            aria-label="Filter services"
          />
        </label>
      )}
      {!filtered.length && (
        <p className="m-empty" role="status">
          No services match your search.{' '}
          <button onClick={() => search('')}>Clear search</button>
        </p>
      )}
      <div className="m-grid">
        {filtered.map((c) => {
          const src = photo(c);
          return (
            <Link
              key={c.slug}
              className="m-card"
              prefetch={false}
              data-theme={c.slug}
              href={'/' + c.slug}
            >
              <h3>{c.title}</h3>
              {c.summary && <p>{c.summary}</p>}
              {c.enabled ? (
                <span>
                  <ArrowRight size={19} />
                </span>
              ) : (
                <small>Coming soon</small>
              )}
              {src ? (
                <Image
                  src={src}
                  loading="lazy"
                  fetchPriority="low"
                  width={480}
                  height={480}
                  sizes="(max-width: 470px) 40vw, (max-width:760px) 240px, (max-width: 980px) 115px, 192px"
                  alt=""
                />
              ) : (
                <Store className="m-placeholder" aria-hidden />
              )}
            </Link>
          );
        })}
      </div>
    </>
  );
}
export function AreaButton() {
  const { area, changeLocation } = useMarket();
  return (
    <button className="m-area" onClick={changeLocation}>
      <MapPin size={19} />
      {area ? describe(area) : 'Choose an area'}
      <ChevronDown size={17} />
    </button>
  );
}

export function ServiceDetails({ item }: { item: Category }) {
  const src = photo(item);
  return (
    <main className="m-width m-page">
      <Link href="/explore" className="m-textlink">
        ← All services
      </Link>
      <section className="m-detail" data-theme={item.slug}>
        <div>
          <h1>{item.title}</h1>
          <p>{item.summary}</p>
          <b>Coming soon</b>
        </div>
        {src && (
          <Image src={src} width={480} height={480} sizes="280px" alt="" />
        )}
      </section>
      <div className="m-message">
        <h2>This service hasn’t launched yet</h2>
        <p>
          New subscriptions are closed. You can explore our other daily services
          in the meantime.
        </p>
        <Link className="m-primary" href="/explore">
          Explore services <ArrowRight size={17} />
        </Link>
      </div>
    </main>
  );
}
