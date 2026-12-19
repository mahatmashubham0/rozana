'use client';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  LocateFixed,
  MapPin,
  Navigation2,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { describe, type Area } from './types';
import { useMarket } from './state';

type Lookup =
  | { kind: 'text'; text: string }
  | { kind: 'gps'; latitude: number; longitude: number };
export function LocationPicker({
  hero = false,
  close,
}: {
  hero?: boolean;
  close?: () => void;
}) {
  const { area, select, explore } = useMarket();
  const [term, set] = useState(''),
    [active, show] = useState(!hero),
    [loading, busy] = useState(false),
    [finding, locating] = useState(false),
    [places, results] = useState<Area[]>([]),
    [cursor, focus] = useState(-1),
    [error, fail] = useState(''),
    [gpsError, denied] = useState('');
  const [lookup, search] = useState<Lookup>({ kind: 'text', text: '' });
  const ref = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    attempt = useRef(0);
  useEffect(() => {
    if (!hero) input.current?.focus();
    function outside(e: PointerEvent) {
      if (hero && !ref.current?.contains(e.target as Node)) {
        show(false);
        attempt.current++;
        locating(false);
      }
    }
    document.addEventListener('pointerdown', outside);
    return () => {
      attempt.current++;
      document.removeEventListener('pointerdown', outside);
    };
  }, [hero]);
  useEffect(() => {
    if (!active || finding) return;
    const controller = new AbortController();
    const signal = controller.signal;
    busy(true);
    focus(-1);
    fail('');
    results([]);
    const timer = setTimeout(
      async () => {
        try {
          const r =
            lookup.kind === 'gps'
              ? await fetch('/api/public/locations/nearby', {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({
                    latitude: lookup.latitude,
                    longitude: lookup.longitude,
                  }),
                  signal,
                  cache: 'no-store',
                })
              : await fetch(
                  '/api/public/locations/search?q=' +
                    encodeURIComponent(lookup.text.trim()),
                  { signal, cache: 'no-store' },
                );
          if (!r.ok) throw Error();
          const data = await r.json();
          if (!signal.aborted) results(data);
        } catch {
          if (!signal.aborted)
            fail('Location search is unavailable. Try again shortly.');
        } finally {
          if (!signal.aborted) busy(false);
        }
      },
      lookup.kind === 'text' && lookup.text ? 220 : 0,
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [active, lookup, finding]);
  function type(text: string) {
    attempt.current++;
    denied('');
    locating(false);
    set(text);
    show(true);
    search({ kind: 'text', text });
  }
  function locate() {
    const id = ++attempt.current;
    denied('');
    fail('');
    show(true);
    locating(true);
    results([]);
    const manual = () => {
      if (id !== attempt.current) return;
      denied('Location unavailable. Enter your area or PIN code instead.');
      locating(false);
      search({ kind: 'text', text: term });
      input.current?.focus();
    };
    if (!navigator.geolocation) return manual();
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== attempt.current) return;
        if (coords.accuracy > 5000) return manual();
        set('');
        locating(false);
        search({
          kind: 'gps',
          latitude: +coords.latitude.toFixed(3),
          longitude: +coords.longitude.toFixed(3),
        });
      },
      manual,
      { timeout: 9000, maximumAge: 60000 },
    );
  }
  function apply(p: Area) {
    select(p);
    show(false);
    set('');
    denied('');
    search({ kind: 'text', text: '' });
    close?.();
    input.current?.blur();
    if (hero) explore();
  }
  function go() {
    if (
      !loading &&
      !finding &&
      active &&
      (cursor !== -1 || term) &&
      places[cursor < 0 ? 0 : cursor]
    )
      apply(places[cursor < 0 ? 0 : cursor]);
    else if (!term && area && hero) {
      show(false);
      explore();
    } else {
      show(true);
      input.current?.focus();
    }
  }
  const listId = hero ? 'home-areas' : 'select-areas';
  return (
    <div
      className={'m-picker ' + (hero ? 'm-hero-picker' : '')}
      ref={ref}
      onBlur={(e) => {
        if (
          hero &&
          e.relatedTarget &&
          !e.currentTarget.contains(e.relatedTarget)
        )
          show(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && hero) {
          show(false);
          input.current?.blur();
        }
      }}
    >
      <div className="m-field">
        <label>
          {hero ? <MapPin /> : <Search />}
          <input
            ref={input}
            aria-label={hero ? 'Delivery location' : 'Search locations'}
            placeholder={area ? describe(area) : 'City, area or PIN code'}
            value={term}
            onChange={(e) => type(e.target.value)}
            onFocus={() => show(true)}
            onClick={() => show(true)}
            maxLength={80}
            autoComplete="off"
            role="combobox"
            aria-expanded={active}
            aria-controls={active ? listId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={
              active && cursor >= 0 ? listId + cursor : undefined
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                go();
              }
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                show(true);
                if (places.length) {
                  const idx =
                    e.key === 'ArrowDown'
                      ? (cursor + 1) % places.length
                      : cursor <= 0
                        ? places.length - 1
                        : cursor - 1;
                  focus(idx);
                  document
                    .getElementById(listId + idx)
                    ?.scrollIntoView({ block: 'nearest' });
                }
              }
            }}
          />
        </label>
        {term && (
          <button
            onClick={() => {
              type('');
              input.current?.focus();
            }}
            aria-label="Clear search"
          >
            <X size={18} />
          </button>
        )}
        {hero && (
          <Button className="m-primary" onClick={go}>
            Explore nearby <ArrowRight size={18} />
          </Button>
        )}
      </div>
      <button
        type="button"
        className="m-locate"
        onClick={locate}
        disabled={finding}
      >
        <LocateFixed size={17} />
        {finding ? 'Finding your area…' : 'Use my current location'}
      </button>
      {active && (
        <div className="m-suggestions">
          {gpsError && <p role="status">{gpsError}</p>}
          <p aria-live="polite">
            {loading || finding
              ? 'Looking for locations…'
              : error ||
                (!places.length
                  ? 'We couldn’t find that area. Try another city or PIN code.'
                  : lookup.kind === 'gps'
                    ? 'Confirm a nearby area'
                    : term
                      ? 'Matching locations'
                      : 'Choose an area')}
          </p>
          <div role="listbox" id={listId} aria-label="Location suggestions">
            {places.map((p, i) => (
              <button
                type="button"
                role="option"
                key={p.city.slug + '/' + p.slug}
                id={listId + i}
                aria-selected={cursor === i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => apply(p)}
              >
                <MapPin size={18} />
                <span>
                  {describe(p)}
                  <small>
                    {p.city.state} · {p.pincode}
                  </small>
                </span>
                <ArrowRight size={16} />
              </button>
            ))}
          </div>
          {!loading && !finding && !places.length && (
            <a href="/explore">
              <Navigation2 size={16} /> Browse all services
            </a>
          )}
          {!hero && area && (
            <button
              className="m-clear"
              onClick={() => {
                select(null);
                close?.();
              }}
            >
              Clear saved location
            </button>
          )}
        </div>
      )}
    </div>
  );
}
