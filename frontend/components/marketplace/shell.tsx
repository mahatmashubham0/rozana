'use client';
import { track } from '@/lib/marketing/events';
import { useEffect, useState, useRef, type ReactNode } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  Heart,
  MapPin,
  Search,
  ChevronDown,
  X,
  Compass,
  House,
  UserRound,
  CalendarDays,
  Menu,
  ArrowRight,
} from 'lucide-react';
import { ChoicesProvider } from './choices';
import { SignOut } from '@/components/workspace-actions';
import { MarketContext, readArea, storageKey } from './state';
import {
  describe,
  matches,
  type Area,
  type Viewer,
  type Category,
} from './types';
import { LocationPicker } from './location';

type Panel = 'Location' | 'Search services' | 'Menu' | 'My account';
const links = [
  ['/', 'Home', House],
  ['/explore', 'Explore', Compass],
  ['/favourites', 'Favourites', Heart],
  ['/my-plans', 'My plans', CalendarDays],
  ['/account', 'Account', UserRound],
] as const;

function ServiceSearch({
  categories,
  close,
}: {
  categories: Category[];
  close: () => void;
}) {
  const [query, search] = useState('');
  const items = categories.filter((c) => matches(c, query));
  return (
    <div className="m-service-search">
      <label className="m-field">
        <Search />
        <input
          autoFocus
          type="search"
          placeholder="Try lunch, tiffin or milk"
          aria-label="Search by service"
          value={query}
          onChange={(e) => search(e.target.value)}
          maxLength={100}
        />
      </label>
      {query.trim() &&
        categories.some((c) => c.enabled && c.slug === 'tiffin') && (
          <Link
            onClick={close}
            href={'/tiffin?q=' + encodeURIComponent(query.trim().slice(0, 80))}
          >
            Search kitchens for “{query.trim()}” <ArrowRight size={18} />
          </Link>
        )}
      {items.map((c) => (
        <Link href={'/' + c.slug} onClick={close} key={c.slug}>
          {c.title} {!c.enabled && <small>Coming soon</small>}{' '}
          <ArrowRight size={18} />
        </Link>
      ))}
      {!items.length && (
        <p role="status">
          {categories.length
            ? 'No matching services. Try a different search.'
            : 'Services are unavailable right now.'}
        </p>
      )}
      <Link prefetch={false} href="/explore" onClick={close}>
        Explore all services <Compass size={18} />
      </Link>
    </div>
  );
}

export function MarketShell({
  children,
  categories,
  account,
  brand,
}: {
  children: ReactNode;
  categories: Category[];
  account: { user: Viewer; renew: boolean };
  brand: ReactNode;
}) {
  const router = useRouter(),
    path = usePathname(),
    user = account.user;
  const [area, remember] = useState<Area | null>(null),
    [panel, open] = useState<Panel | null>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    attempt = useRef(false);
  const close = () => open(null);
  useEffect(() => {
    const sync = () => remember(readArea());
    sync();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  useEffect(() => {
    if (account.renew && !attempt.current) {
      attempt.current = true;
      fetch('/api/auth/refresh', { method: 'POST' })
        .then((r) => {
          if (r.ok) router.refresh();
        })
        .catch(() => {});
    }
  }, [account.renew, router]);
  useEffect(() => {
    open(null);
  }, [path]);
  useEffect(() => {
    if (!panel) return;
    const el = dialog.current!;
    el.showModal();
    el.querySelector('input')?.focus();
    return () => el.close();
  }, [panel]);
  function select(place: Area | null) {
    if (categories.some((c) => path === '/' + c.slug)) {
      const next = new URL(location.href);
      if (place) {
        next.searchParams.set('city', place.city.slug);
        next.searchParams.set('area', place.slug);
      } else {
        for (const key of ['area', 'city', 'km', 'sort'])
          next.searchParams.delete(key);
      }
      if (next.href !== location.href) {
        next.searchParams.delete('page');
        history.replaceState(null, '', next);
      }
    }
    if (
      place &&
      (place.slug !== area?.slug || place.city.slug !== area?.city.slug)
    )
      track('location_selected');
    remember(place);
    try {
      if (place) localStorage.setItem(storageKey, JSON.stringify(place));
      else localStorage.removeItem(storageKey);
    } catch {
      /* use in-memory selection */
    }
  }
  const explore = () =>
    router.push(
      categories.some((c) => c.slug === 'tiffin' && c.enabled)
        ? '/tiffin'
        : '/explore',
    );
  const changeLocation = () => open('Location');
  const portal = user && !user.customer ? user.redirect : null;
  const signup = (
    <>
      <Link prefetch={false} href="/login">
        Log in
      </Link>
      <Link
        prefetch={false}
        href="/register?role=customer"
        className="m-primary"
      >
        Sign up
      </Link>
    </>
  );
  const actions = (
    <>
      <Link prefetch={false} href="/favourites">
        Favourites
      </Link>
      <Link prefetch={false} href="/compare">
        Compare plans
      </Link>
      {user?.customer && (
        <Link prefetch={false} href="/my-plans">
          My plans
        </Link>
      )}
      {user?.customer && (
        <Link prefetch={false} href="/account">
          Profile &amp; preferences
        </Link>
      )}
      {user?.vendor && (
        <Link prefetch={false} href="/vendor">
          Vendor dashboard
        </Link>
      )}
      {user && !user.vendor && !user.customer && (
        <Link href={user.redirect}>Finish setup</Link>
      )}
      {user && (
        <Link prefetch={false} href="/sessions">
          Sessions
        </Link>
      )}
      {user ? <SignOut /> : signup}
    </>
  );
  const isCategory = categories.some((c) => path === '/' + c.slug);
  return (
    <MarketContext.Provider
      value={{ area, select, user, changeLocation, explore }}
    >
      <ChoicesProvider>
        <div className="market">
          <header className="m-header">
            <nav aria-label="Main" className="m-width">
              {brand}
              <button
                className="m-place"
                onClick={changeLocation}
                aria-label={
                  area
                    ? 'Change location, ' + describe(area)
                    : 'Select location'
                }
              >
                <MapPin size={20} />
                <span>
                  {area ? (
                    describe(area)
                  ) : (
                    <>
                      <span className="m-wide">Select location</span>
                      <span className="m-tiny">Location</span>
                    </>
                  )}
                </span>
                <ChevronDown size={16} />
              </button>
              <button
                className="m-search"
                onClick={() => open('Search services')}
                aria-label="Search services"
              >
                <Search size={19} />
                <span>Search services</span>
              </button>
              <div className="m-desktop">
                <Link
                  className={
                    path === '/explore' || isCategory ? 'm-current' : ''
                  }
                  prefetch={false}
                  href="/explore"
                >
                  Explore
                </Link>
                {user?.customer ? (
                  <>
                    <Link prefetch={false} href="/favourites">
                      <Heart size={19} aria-label="Favourites" />
                    </Link>
                    <Link prefetch={false} href="/my-plans">
                      My plans
                    </Link>
                  </>
                ) : (
                  <Link href={user?.vendor ? '/vendor' : '/become-a-vendor'}>
                    {user?.vendor ? 'Vendor dashboard' : 'Become a vendor'}
                  </Link>
                )}
                {user ? (
                  <button
                    className="m-profile"
                    aria-label="Profile menu"
                    onClick={() => open('My account')}
                  >
                    <UserRound size={18} />
                    <span>{user.name}</span>
                    <ChevronDown size={16} />
                  </button>
                ) : (
                  signup
                )}
              </div>
              <button
                className="m-menu"
                onClick={() => open('Menu')}
                aria-label="Open menu"
              >
                <Menu />
              </button>
            </nav>
          </header>
          {children}
          <nav className="m-bottom" aria-label="Mobile navigation">
            {links.map(([href, title, Icon]) => (
              <Link
                prefetch={false}
                href={href === '/account' && portal ? portal : href}
                key={href}
                aria-current={
                  path === href ||
                  (href === '/my-plans' && path === '/customer') ||
                  (href === '/explore' && isCategory)
                    ? 'page'
                    : undefined
                }
              >
                <Icon size={21} />
                {title}
              </Link>
            ))}
          </nav>
          {panel && (
            <dialog
              className="m-modal"
              ref={dialog}
              aria-labelledby="m-modal-title"
              onCancel={close}
              onClick={(e) => {
                if (e.target === e.currentTarget) close();
              }}
            >
              <div className="m-dialog-body">
                <div className="m-dialog-head">
                  <h2 id="m-modal-title">
                    {panel === 'Location' ? 'Where are you looking?' : panel}
                  </h2>
                  <button aria-label="Close" onClick={close}>
                    <X size={21} />
                  </button>
                </div>
                {panel === 'Location' ? (
                  <LocationPicker close={close} />
                ) : panel === 'Search services' ? (
                  <ServiceSearch categories={categories} close={close} />
                ) : (
                  <div
                    className="m-options"
                    onClick={(e) => {
                      if ((e.target as Element).closest('a')) close();
                    }}
                  >
                    {user && <strong>{user.name}</strong>}
                    {panel === 'Menu' && (
                      <>
                        <Link prefetch={false} href="/explore">
                          Explore services
                        </Link>
                        <Link prefetch={false} href="/become-a-vendor">
                          Become a vendor
                        </Link>
                      </>
                    )}
                    {actions}
                  </div>
                )}
              </div>
            </dialog>
          )}
        </div>
      </ChoicesProvider>
    </MarketContext.Provider>
  );
}
