'use client';
import { track } from '@/lib/marketing/events';
import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Search,
  SlidersHorizontal,
  Star,
  Store,
  X,
} from 'lucide-react';
import { Favorite } from './choices';
import { AreaButton } from './catalog';
import { useMarket } from './state';
import {
  describe,
  diet,
  displayPrice,
  distance,
  media,
  period,
  urlOf,
  type Results,
  type Card,
  type Category,
} from './types';

export function StoreCards({ items }: { items: Card[] }) {
  const { area } = useMarket();
  return (
    <div className="d-grid">
      {items.map((s) => {
        const src = media(s.cover);
        const meters =
          s.meters ??
          s.coverage?.find(
            (z) => z.city === area?.city.slug && z.area === area?.slug,
          )?.meters;
        return (
          <article key={s.slug} className="d-card">
            <Link href={urlOf(s)} prefetch={false} className="d-photo">
              {src ? (
                <Image
                  src={src}
                  alt={s.name + ' food'}
                  width={756}
                  height={500}
                  unoptimized={src.startsWith('/api/')}
                  sizes="(max-width:700px) 90vw, 390px"
                />
              ) : (
                <Store size={52} />
              )}
              {s.isDemo && <span>Demo kitchen</span>}
            </Link>
            <Favorite store={s} />
            <div className="d-copy">
              <div className="d-line">
                {media(s.logo) && (
                  <Image
                    className="rounded-xl"
                    unoptimized
                    src={media(s.logo)!}
                    width={36}
                    height={36}
                    alt=""
                  />
                )}
                <h3>
                  <Link href={urlOf(s)} prefetch={false}>
                    {s.name}
                  </Link>
                </h3>
                {s.rating != null && (
                  <span className="d-rating">
                    <Star size={13} fill="currentColor" />
                    {s.rating} ({s.reviewCount})
                  </span>
                )}
              </div>
              <p>
                <MapPin size={15} />
                {s.areaName}, {s.cityName}
                {meters != null ? ' · ~' + distance(meters) : ''}
              </p>
              <div className="d-tags">
                {s.preferences.map((v) => (
                  <span key={v}>{diet(v)}</span>
                ))}
                {s.slots.map((slot) => (
                  <span key={slot}>{slot}</span>
                ))}
              </div>
              <p>
                {!s.accepting
                  ? 'New requests paused'
                  : meters == null
                    ? area && s.coverage
                      ? 'Outside your delivery area'
                      : 'Select an area to check delivery'
                    : 'Delivers to this area'}
              </p>
              <div className="d-line d-price">
                <div>
                  From <b>{displayPrice(s.starting.price, s.currency)}</b> /{' '}
                  {period(s.starting)}
                </div>
                <Link href={urlOf(s) + '#plans'} prefetch={false}>
                  View plans <ArrowRight size={15} />
                </Link>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function useDirectory(
  query: string,
  initial?: Results,
): { data?: Results; error?: string; reload: () => void } {
  const [state, set] = useState<{
    query: string;
    data?: Results;
    error?: string;
  }>();
  const [retry, bump] = useState(0);
  useEffect(() => {
    if (!query || initial) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/public/vendors?' + query, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!res.ok)
          throw new Error(
            res.status === 400
              ? 'Check the filters or choose another location.'
              : 'Couldn’t load vendors. Please try again.',
          );
        const data = await res.json();
        if (
          !controller.signal.aborted &&
          new URLSearchParams(query).get('q')?.trim()
        )
          track('search_performed');
        if (!controller.signal.aborted) set({ query, data });
      } catch (e) {
        if (!controller.signal.aborted)
          set({
            query,
            error:
              e instanceof TypeError
                ? 'Check your connection and try again.'
                : (e as Error).message,
          });
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, retry, initial]);
  return {
    ...(initial
      ? { data: initial, error: undefined }
      : state?.query === query
        ? state
        : {}),
    reload: () => {
      set(undefined);
      bump((x) => x + 1);
    },
  };
}

export function HomeStores() {
  const { area } = useMarket();
  const [seen, set] = useState('');
  useEffect(() => {
    try {
      set(
        (localStorage.getItem('market.recent') || '')
          .split(',')
          .filter((s) => /^[a-z0-9-]+$/.test(s))
          .slice(0, 3)
          .join(','),
      );
    } catch {}
  }, []);
  const scope = area ? 'city=' + area.city.slug + '&area=' + area.slug : '';
  const nearby = useDirectory(scope ? scope + '&limit=3' : '');
  const featured = useDirectory(scope ? '' : 'featured=1&limit=3');
  const recent = useDirectory(seen ? 'slugs=' + seen + '&limit=3' : '');
  const show = nearby.data?.items.length ? nearby.data : featured.data;
  return (
    <>
      {!!show?.items.length && (
        <section className="m-width d-home">
          <div className="m-title">
            <h2>{area ? 'Near ' + describe(area) : 'Featured kitchens'}</h2>
            <Link href="/tiffin" className="m-textlink">
              View all <ArrowRight size={16} />
            </Link>
          </div>
          <StoreCards items={show.items} />
        </section>
      )}
      {!!recent.data?.items.length && (
        <section className="m-width d-home">
          <div className="m-title">
            <h2>Recently viewed</h2>
            <button
              className="m-textlink"
              onClick={() => {
                set('');
                try {
                  localStorage.removeItem('market.recent');
                } catch {}
              }}
            >
              Clear history
            </button>
          </div>
          <StoreCards items={recent.data.items} />
        </section>
      )}
    </>
  );
}

const options = {
  diet: [
    ['VEG', 'Vegetarian'],
    ['NON_VEG', 'Non-veg'],
    ['CUSTOM', 'Custom'],
  ],
  slot: [
    ['breakfast', 'Breakfast'],
    ['lunch', 'Lunch'],
    ['dinner', 'Dinner'],
  ],
  cadence: [
    ['WEEKLY', 'Weekly'],
    ['MONTHLY', 'Monthly'],
    ['DAILY', 'Daily'],
  ],
};
const fields = ['diet', 'slot', 'cadence', 'min', 'max', 'km', 'rating'];
export function Directory({
  item,
  initial,
  breadcrumb,
  children,
}: {
  item: Category;
  initial?: Results;
  breadcrumb: ReactNode;
  children: ReactNode;
}) {
  const { area, select, changeLocation, user } = useMarket();
  const params = useSearchParams();
  const filters = useRef<HTMLDialogElement>(null);
  const p = new URLSearchParams();
  for (const k of [...fields, 'q', 'page', 'sort', 'city', 'area'])
    if (params.get(k)) p.set(k, params.get(k)!);
  if (area && !p.has('city')) {
    p.set('city', area.city.slug);
    p.set('area', area.slug);
  }
  const query = p.toString();
  const { data, error, reload } = useDirectory(
    'category=' + item.slug + '&' + query,
    query ? undefined : initial,
  );
  useEffect(() => {
    if (
      data?.area &&
      (data.area.slug !== area?.slug || data.area.city.slug !== area?.city.slug)
    )
      select(data.area);
  }, [data?.area, area, select]);
  function update(patch: Record<string, string>, replace = false) {
    const next = new URLSearchParams(query);
    next.delete('page');
    Object.entries(patch).forEach(([k, v]) =>
      v ? next.set(k, v) : next.delete(k),
    );
    const path = '/' + item.slug + (next.size ? '?' + next : '');
    if (replace) history.replaceState(null, '', path);
    else history.pushState(null, '', path);
  }
  const active = fields.filter((f) => p.has(f)).length;
  const clear = () =>
    update(Object.fromEntries([...fields, 'q', 'sort'].map((k) => [k, ''])));
  const scoped = p.has('area');
  return (
    <main className="m-width m-page d-root">
      {breadcrumb}
      <div className="m-title">
        <h1>{item.title}</h1>
        <AreaButton />
      </div>
      <div className="d-bar">
        <label className="m-field">
          <Search size={19} />
          <input
            type="search"
            value={p.get('q') || ''}
            maxLength={80}
            placeholder="Search kitchens, dishes or locality"
            aria-label="Search vendors"
            onChange={(e) => update({ q: e.target.value }, true)}
          />
        </label>
        <button className="d-out" onClick={() => filters.current?.showModal()}>
          <SlidersHorizontal size={18} />
          Filters{active ? ' (' + active + ')' : ''}
        </button>
        <select
          aria-label="Sort vendors"
          value={p.get('sort') || (scoped ? 'nearest' : 'name')}
          onChange={(e) => update({ sort: e.target.value })}
        >
          {scoped && <option value="nearest">Nearest first</option>}
          <option value="name">Name A–Z</option>
          <option value="price">Lowest price</option>
          {(data?.hasRatings ||
            p.has('rating') ||
            ['popular', 'rating'].includes(p.get('sort') || '')) && (
            <>
              <option value="rating">Top rated</option>
              <option value="popular">Most reviewed</option>
            </>
          )}
        </select>
      </div>
      <div className="d-tags">
        {fields.map(
          (k) =>
            p.get(k) && (
              <button key={k} onClick={() => update({ [k]: '' })}>
                {k === 'diet' ? diet(p.get(k)!) : k + ' ' + p.get(k)}
                <X size={14} />
              </button>
            ),
        )}
        {active > 0 && <button onClick={clear}>Clear all</button>}
      </div>
      <dialog
        className="m-modal"
        ref={filters}
        aria-label="Filter kitchens"
        onClick={(e) => {
          if (e.target === filters.current) filters.current?.close();
        }}
      >
        <form
          key={query}
          className="m-dialog-body d-filter"
          onSubmit={(e) => {
            e.preventDefault();
            const vals = new FormData(e.currentTarget);
            update(
              Object.fromEntries(
                fields.map((k) => [k, String(vals.get(k) || '')]),
              ),
            );
            filters.current?.close();
          }}
        >
          <div className="m-dialog-head">
            <h2>Filter kitchens</h2>
            <button
              type="button"
              aria-label="Close filters"
              onClick={() => filters.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          {Object.entries(options).map(([key, list]) => (
            <fieldset key={key}>
              <legend>
                {
                  {
                    diet: 'Food preference',
                    slot: 'Meal slot',
                    cadence: 'Plan duration',
                  }[key]
                }
              </legend>
              <div>
                {[['', 'Any'], ...list].map(([v, label]) => (
                  <label key={v}>
                    <input
                      className="sr-only"
                      type="radio"
                      name={key}
                      defaultChecked={v === (p.get(key) || '')}
                      value={v}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="d-pair">
            <label>
              Min price (₹)
              <input
                type="number"
                name="min"
                min={0}
                max={9999999}
                step=".01"
                defaultValue={p.get('min') || ''}
              />
            </label>
            <label>
              Max price (₹)
              <input
                type="number"
                name="max"
                min={0}
                max={9999999}
                step=".01"
                defaultValue={p.get('max') || ''}
              />
            </label>
          </div>
          {scoped && (
            <label>
              Within distance (km)
              <input
                name="km"
                type="number"
                min={1}
                max={200}
                defaultValue={p.get('km') || ''}
              />
            </label>
          )}
          {(data?.hasRatings || p.has('rating')) && (
            <label>
              Minimum rating
              <select name="rating" defaultValue={p.get('rating') || ''}>
                <option value="">Any</option>
                <option>3</option>
                <option>4</option>
                <option>4.5</option>
              </select>
            </label>
          )}
          <div className="d-line">
            <button
              type="button"
              className="m-textlink"
              onClick={() => {
                clear();
                filters.current?.close();
              }}
            >
              Reset filters
            </button>
            <button className="m-primary">Apply filters</button>
          </div>
        </form>
      </dialog>
      {error ? (
        <div className="m-message" role="alert">
          {error}
          <button className="m-textlink" onClick={reload}>
            Try again
          </button>
          <button
            className="m-textlink"
            onClick={() => location.assign('/' + item.slug)}
          >
            Reset search
          </button>
        </div>
      ) : !data ? (
        <div role="status" className="m-skeleton">
          <span className="sr-only">Finding kitchens…</span>
          <div />
        </div>
      ) : data.items.length ? (
        <>
          <p className="d-count" aria-live="polite">
            {data.total} {data.total === 1 ? 'kitchen' : 'kitchens'}
            {data.area
              ? ' · Distances from ' + data.area.name + ' centre'
              : ' · Choose an area to check delivery'}
          </p>
          <StoreCards items={data.items} />
          {data.total > data.limit && (
            <div className="d-pages">
              <button
                disabled={data.page <= 1}
                aria-label="Previous page"
                onClick={() => update({ page: String(data.page - 1) })}
              >
                <ChevronLeft />
              </button>
              {data.page} / {Math.ceil(data.total / data.limit)}
              <button
                disabled={data.page * data.limit >= data.total}
                aria-label="Next page"
                onClick={() => update({ page: String(data.page + 1) })}
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="m-message">
          <Store size={32} />
          <h2>
            {active || p.has('q') || p.has('page')
              ? 'No matching kitchens'
              : data.area
                ? 'No listings in ' + describe(data.area) + ' yet'
                : 'Where do you need delivery?'}
          </h2>
          <p>
            Try another area or connect directly using a code from your
            provider.
          </p>
          <button
            className="m-primary"
            onClick={
              active || p.has('q') || p.has('page') ? clear : changeLocation
            }
          >
            {active || p.has('q') || p.has('page')
              ? 'Reset search'
              : area
                ? 'Change area'
                : 'Select location'}
          </button>
          <Link
            className="m-textlink"
            href={
              user?.customer ? '/my-plans' : user ? user.redirect : '/login'
            }
          >
            {user?.customer
              ? 'Connect with a vendor code'
              : user
                ? 'My workspace'
                : 'Log in to connect'}{' '}
            <ArrowRight size={16} />
          </Link>
        </div>
      )}
      {children}
    </main>
  );
}
