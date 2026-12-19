'use client';
import { track } from '@/lib/marketing/events';
import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { Favorite, CompareButton } from './choices';
import dynamic from 'next/dynamic';
const Checkout = dynamic(() => import('./checkout').then((m) => m.Checkout), {
  loading: () => <p role="status">Loading request…</p>,
});
import Image from 'next/image';

import { Share2, Star, MapPin, Store, ArrowDown } from 'lucide-react';
import { useMarket } from './state';
import {
  describe,
  diet,
  displayPrice,
  distance,
  media,
  period,
  timeLabel,
  urlOf,
  type Detail,
} from './types';

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export function StorePage({
  store: s,
  breadcrumb,
}: {
  store: Detail;
  breadcrumb: ReactNode;
}) {
  const params = useSearchParams();
  const choice = params.get('plan') || params.get('action');
  function open(choice?: string) {
    if (choice === 'join') track('join_vendor_clicked');
    const path = urlOf(s);
    if (choice)
      history.pushState(
        null,
        '',
        path + (choice === 'join' ? '?action=join' : '?plan=' + choice),
      );
    else history.replaceState(null, '', path);
  }
  const { area, changeLocation } = useMarket();
  const [shared, notice] = useState(''),
    [photo, show] = useState(s.cover);
  const zone = s.coverage.find(
    (c) => c.city === area?.city.slug && c.area === area?.slug,
  );
  const images = [
    ...new Set([s.cover, ...s.gallery].filter((v) => !!media(v))),
  ];
  useEffect(() => {
    try {
      const list = (localStorage.getItem('market.recent') || '')
        .split(',')
        .filter((k) => k && k !== s.slug);
      localStorage.setItem(
        'market.recent',
        [s.slug, ...list].slice(0, 6).join(','),
      );
    } catch {}
  }, [s.slug]);
  async function share() {
    const url = location.origin + urlOf(s);
    try {
      if (navigator.share) {
        await navigator.share({ title: s.name, url });
      } else {
        await navigator.clipboard.writeText(url);
        notice('Link copied');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') notice(url);
    }
  }
  return (
    <main className="m-width d-store">
      <div className="d-line">
        {breadcrumb}
        <div className="d-line">
          <Favorite store={s} />
          <button className="d-out" onClick={share}>
            <Share2 size={16} />
            Share
          </button>
        </div>
      </div>
      {shared && <p role="status">{shared}</p>}
      <section className="d-show">
        <div className="d-gallery">
          {media(photo) ? (
            <Image
              width={756}
              height={500}
              sizes="(max-width:760px) 92vw,600px"
              src={media(photo)!}
              unoptimized={media(photo)!.startsWith('/api/')}
              alt={s.name + ' meals'}
              preload
            />
          ) : (
            <Store size={56} />
          )}
          {images.length > 1 && (
            <div>
              {images.map((img, i) => (
                <button
                  key={img}
                  aria-label={'Photo ' + (i + 1)}
                  aria-pressed={img === photo}
                  onClick={() => show(img)}
                >
                  <Image
                    width={72}
                    height={50}
                    src={media(img)!}
                    unoptimized
                    alt=""
                  />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="d-about">
          <div className="d-line">
            {media(s.logo) ? (
              <Image
                src={media(s.logo)!}
                alt=""
                unoptimized
                width={52}
                height={52}
                className="rounded-xl"
              />
            ) : (
              <span className="d-initials">{s.name.slice(0, 1)}</span>
            )}
            {s.isDemo && <b>Demo kitchen</b>}
            {s.rating !== null && (
              <span className="d-rating">
                <Star size={15} />
                {s.rating} ({s.reviewCount})
              </span>
            )}
          </div>
          <h1>{s.name}</h1>
          <p>
            <MapPin size={16} />
            {s.areaName}, {s.cityName}
          </p>
          <p>{s.description}</p>
          {s.hours && <p>Hours · {s.hours}</p>}
          <div className="d-tags">
            {s.cuisines.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          <button onClick={changeLocation} className="m-textlink">
            {!area
              ? 'Choose an area to check delivery'
              : (zone ? 'Delivers to ' : 'Outside delivery area · ') +
                describe(area) +
                (zone ? ' · ~' + distance(zone.meters) : '')}{' '}
          </button>
          <div className="d-actions">
            <a href="#plans" className="m-primary">
              View plans <ArrowDown size={17} />
            </a>
            {s.accepting && (
              <button className="d-out" onClick={() => open('join')}>
                Join vendor
              </button>
            )}
          </div>
        </div>
      </section>
      <section id="plans" className="d-section">
        <h2>Subscription plans</h2>
        {!s.accepting && <p>New requests are paused.</p>}
        <div className="d-grid">
          {s.offers.map((p) => (
            <article className="d-plan" key={p.offerKey}>
              <div className="d-tags">
                <span>{diet(p.preference)}</span>
                <span>{p.cadence.toLowerCase()}</span>
              </div>
              <h3>{p.name}</h3>
              <p>{p.product}</p>
              <p>
                <strong>{displayPrice(p.price, s.currency)}</strong> /{' '}
                {period(p)}
              </p>
              <p>{p.deliveryDays.map((i) => days[i - 1]).join(' · ')}</p>
              <p>
                {p.includedUnits ? Number(p.includedUnits) + ' credits ' : ''}
                {p.validityDays ? ' · ' + p.validityDays + ' days' : ''}
              </p>
              {p.items.map((it, i) => (
                <div key={i} className="d-line capitalize">
                  <span>
                    {it.slot} × {it.quantity}
                  </span>
                  <span>
                    {timeLabel(it.minute)}
                    {it.credits ? ' · ' + it.credits + ' cr' : ''}
                  </span>
                </div>
              ))}
              <CompareButton store={s} offer={p} />
              {s.accepting && (
                <button
                  className="m-primary w-full"
                  onClick={() => open(p.offerKey)}
                >
                  Subscribe now
                </button>
              )}
            </article>
          ))}
        </div>
      </section>
      {!!s.menu.length && (
        <section className="d-section">
          <h2>Weekly menu</h2>
          <div className="d-grid">
            {s.menu.map((m, i) => (
              <div key={i} className="d-menu">
                <strong>
                  {m.day} · {m.slot}
                </strong>
                <p>{m.items.join(' · ')}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="d-section d-info">
        <div>
          <h2>Delivery areas</h2>
          <p>
            {s.coverage.map((a) => a.areaName + ', ' + a.cityName).join(' · ')}
          </p>
          {!!s.paymentOptions.length && (
            <>
              <h3>Payment options</h3>
              <p>{s.paymentOptions.join(' · ')}</p>
            </>
          )}
        </div>
        <div>
          <h2>Meal policies</h2>
          {Object.entries(s.policies).map(([k, v]) => (
            <p key={k}>
              <b className="capitalize">{k}</b> · {v}
            </p>
          ))}
        </div>
      </section>
      {!!s.reviews.length && (
        <section className="d-section">
          <h2>Verified delivery reviews</h2>
          {s.reviews.map((r, i) => (
            <p key={i}>
              {r.rating} / 5 · {r.body}
            </p>
          ))}
        </section>
      )}
      {!!s.faqs.length && (
        <section className="d-section">
          <h2>Frequently asked questions</h2>
          {s.faqs.map((f) => (
            <details key={f.question}>
              <summary>{f.question}</summary>
              <p>{f.answer}</p>
            </details>
          ))}
        </section>
      )}
      {choice && (
        <Checkout key={choice} s={s} choice={choice} close={() => open()} />
      )}
      {s.accepting && (
        <a className="d-sticky" href="#plans">
          Choose a plan · From {displayPrice(s.offers[0].price, s.currency)}
        </a>
      )}
    </main>
  );
}
