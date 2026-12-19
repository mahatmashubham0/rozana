'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMarket } from './state';
import { StoreCards } from './directory';
import { useChoices, SignInChoices } from './choices';
import { type Card, type Detail, displayPrice, period, diet } from './types';

export function FavoritesPage() {
  const { user } = useMarket(),
    { saved, loading, error } = useChoices();
  const [items, set] = useState<Card[]>(),
    [failed, fail] = useState(false);
  const key = saved.join(',');
  useEffect(() => {
    const ctrl = new AbortController();
    if (!key) {
      set([]);
      return;
    }
    set(undefined);
    const ids = key.split(',');
    const batches = [];
    for (let i = 0; i < ids.length; i += 6)
      batches.push(ids.slice(i, i + 6).join(','));
    Promise.all(
      batches.map(async (group) => {
        const r = await fetch('/api/public/vendors?slugs=' + group, {
          signal: ctrl.signal,
          cache: 'no-store',
        });
        if (!r.ok) throw Error();
        return (await r.json()).items as Card[];
      }),
    )
      .then((list) => {
        if (!ctrl.signal.aborted) set(list.flat());
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [key]);
  return (
    <main className="m-width m-page">
      <div className="m-title mb-7">
        <h1>Favourites</h1>
        <Link className="m-textlink" href="/compare">
          Compare plans
        </Link>
      </div>
      {!user?.customer ? (
        <SignInChoices next="/favourites" />
      ) : failed || error ? (
        <p role="alert">
          Couldn’t load favourites.{' '}
          <button onClick={() => location.reload()}>Try again</button>
        </p>
      ) : loading || !items ? (
        <p role="status">Loading favourites…</p>
      ) : items.length ? (
        <StoreCards items={items} />
      ) : (
        <p>
          Save a kitchen with the heart icon to find it here.{' '}
          <Link className="m-textlink mt-4" href="/tiffin">
            Explore kitchens
          </Link>
        </p>
      )}
    </main>
  );
}
export function Comparison() {
  const { items, toggle } = useChoices(),
    [shops, set] = useState<Record<string, Detail | null>>({});
  useEffect(() => {
    const c = new AbortController();
    for (const path of new Set(items.map((i) => i.path)))
      fetch('/api/public/vendors' + path, {
        signal: c.signal,
        cache: 'no-store',
      })
        .then(async (r) => (r.ok ? await r.json() : null))
        .catch(() => null)
        .then((shop) => {
          if (!c.signal.aborted) set((list) => ({ ...list, [path]: shop }));
        });
    return () => c.abort();
  }, [items]);
  return (
    <main className="m-width m-page">
      <div className="m-title">
        <h1>Compare plans</h1>
        <Link className="m-textlink" href="/tiffin">
          Explore kitchens
        </Link>
      </div>
      <p className="my-5">
        Choose up to three plans from any kitchen on this device.
      </p>
      <div className="d-grid">
        {items.map((i) => {
          const s = shops[i.path],
            p = s?.offers.find((v) => v.offerKey === i.id);
          return (
            <article key={i.id} className="d-plan">
              {s && p ? (
                <>
                  <b className="text-primary">{s.name}</b>
                  <h3>{p.name}</h3>
                  <p>
                    <strong>{displayPrice(p.price, s.currency)}</strong> /{' '}
                    {period(p)}
                  </p>
                  <p>
                    {diet(p.preference)} · {p.slots.join(' + ')}
                  </p>
                  <p>
                    {p.includedUnits
                      ? Number(p.includedUnits) + ' credits'
                      : 'Usage based'}{' '}
                    · {p.validityDays ? p.validityDays + ' days' : 'Ongoing'}
                  </p>
                  <p>{s.paymentOptions.join(' · ')}</p>
                  <p>Skip · {s.policies.skip}</p>
                  <p>Pause · {s.policies.pause}</p>
                  <p>Renewal · {s.policies.renewal}</p>
                  <Link className="m-primary" href={i.path + '?plan=' + i.id}>
                    Review plan
                  </Link>
                </>
              ) : (
                <p>{s === undefined ? 'Loading…' : 'Plan unavailable'}</p>
              )}
              <button className="m-textlink mt-4" onClick={() => toggle(i)}>
                Remove
              </button>
            </article>
          );
        })}
      </div>
    </main>
  );
}
