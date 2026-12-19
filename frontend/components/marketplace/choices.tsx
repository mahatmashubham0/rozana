'use client';
import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { Heart, Columns2 } from 'lucide-react';
import { send, feedback } from '@/lib/request';
import { useMarket } from './state';
import { urlOf, type Shop, type Offer } from './types';

export type Choice = { path: string; id: string };
export const returnKey = 'market.return';
const storePath = /^\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+$/;
function remember(next: string) {
  try {
    sessionStorage.setItem(
      returnKey,
      JSON.stringify({ next, expires: Date.now() + 1800000 }),
    );
  } catch {}
}
export function ResumeChoice() {
  useEffect(() => {
    try {
      const entry = JSON.parse(sessionStorage.getItem(returnKey) || 'null');
      if (!entry) return;
      sessionStorage.removeItem(returnKey);
      const url = new URL(entry.next, location.origin);
      if (
        url.origin === location.origin &&
        Date.now() < entry.expires &&
        (storePath.test(url.pathname) || url.pathname === '/favourites')
      )
        location.replace(url.pathname + url.search);
    } catch {}
  }, []);
  return null;
}
export function SignInChoices({ next }: { next: string }) {
  const { user } = useMarket();
  if (user) return <p>Use a customer account to manage subscriptions.</p>;
  return (
    <div className="d-signin">
      <Link href="/login" className="m-primary" onClick={() => remember(next)}>
        Log in to continue
      </Link>
      <Link
        className="m-textlink"
        href="/register?role=customer"
        onClick={() => remember(next)}
      >
        Create customer account
      </Link>
    </div>
  );
}

type Choices = {
  saved: string[];
  items: Choice[];
  favorite: (s: Shop) => Promise<void>;
  toggle: (c: Choice) => void;
  loading: boolean;
  error: string;
};
const Ctx = createContext<Choices | null>(null);
export const useChoices = () => useContext(Ctx)!;
const key = 'market.compare';
export function ChoicesProvider({ children }: { children: ReactNode }) {
  const { user } = useMarket();
  const [saved, set] = useState<string[]>([]),
    [items, choose] = useState<Choice[]>([]),
    [loading, busy] = useState(!!user?.customer),
    [error, fail] = useState('');
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) || '[]');
      choose(
        stored
          .filter(
            (v: Choice) =>
              storePath.test(v.path) && /^[a-f0-9-]{36}$/.test(v.id),
          )
          .slice(0, 3),
      );
    } catch {}
  }, []);
  useEffect(() => {
    if (!user?.customer) {
      set([]);
      busy(false);
      return;
    }
    let alive = true;
    send('marketplace/favorites', {}, 'GET')
      .then((v) => {
        if (alive) set(v);
      })
      .catch((e) => {
        if (alive) fail(feedback(e));
      })
      .finally(() => {
        if (alive) busy(false);
      });
    return () => {
      alive = false;
    };
  }, [user?.customer]);
  function toggle(c: Choice) {
    const next = items.some((x) => x.id === c.id)
      ? items.filter((x) => x.id !== c.id)
      : [...items, c];
    if (next.length > 3) return;
    choose(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }
  async function favorite(s: Shop) {
    if (!user?.customer) {
      remember(urlOf(s) + '?action=save');
      location.assign('/login');
      return;
    }
    busy(true);
    fail('');
    try {
      const remove = saved.includes(s.slug);
      await send(
        'marketplace/favorites/' + s.slug,
        {},
        remove ? 'DELETE' : 'PUT',
      );
      set(remove ? saved.filter((x) => x !== s.slug) : [s.slug, ...saved]);
    } catch (e) {
      fail(feedback(e));
    } finally {
      busy(false);
    }
  }
  return (
    <Ctx.Provider value={{ saved, items, toggle, favorite, loading, error }}>
      {children}
      {error && (
        <button className="d-toast" role="alert" onClick={() => fail('')}>
          {error} · Dismiss
        </button>
      )}
    </Ctx.Provider>
  );
}
export function Favorite({ store }: { store: Shop }) {
  const { saved, loading, favorite } = useChoices(),
    on = saved.includes(store.slug);
  const { user } = useMarket();
  if (user && !user.customer) return null;
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={loading}
      className="d-heart"
      aria-label={
        (on ? 'Remove from favourites · ' : 'Save to favourites · ') +
        store.name
      }
      onClick={() => favorite(store)}
    >
      <Heart size={20} fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}
export function CompareButton({ store, offer }: { store: Shop; offer: Offer }) {
  const { items, toggle } = useChoices(),
    active = items.some((v) => v.id === offer.offerKey);
  return (
    <div className="d-line d-choice">
      <button
        type="button"
        className="m-textlink"
        aria-pressed={active}
        disabled={!active && items.length >= 3}
        onClick={() => toggle({ path: urlOf(store), id: offer.offerKey })}
      >
        <Columns2 size={15} />
        {active ? 'Remove' : items.length >= 3 ? 'Limit reached' : 'Compare'}
      </button>
      {!!items.length && (
        <Link href="/compare" className="m-textlink">
          Compare ({items.length})
        </Link>
      )}
    </div>
  );
}
