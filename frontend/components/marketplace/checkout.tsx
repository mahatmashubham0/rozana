'use client';
import { track } from '@/lib/marketing/events';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { send, feedback } from '@/lib/request';
import { displayPrice, period, urlOf, describe, type Detail } from './types';
import { useMarket } from './state';
import { SignInChoices, Favorite } from './choices';
import { LocationPicker } from './location';

const days = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
type Context = { status: string | null; addresses: string[] };
type Request = {
  id: string;
  planName: string;
  vendorName: string;
  startDate: string;
  status: string;
  price: string;
  currency: string;
  payment: string;
  address: string;
};
export function RequestHistory() {
  const [rows, set] = useState<Request[]>(),
    [error, fail] = useState('');
  useEffect(() => {
    send('marketplace/requests', {}, 'GET')
      .then(set)
      .catch((e) => fail(feedback(e)));
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!rows?.length) return null;
  return (
    <details
      className="d-history"
      open={rows.some((r) => r.status === 'PENDING')}
    >
      <summary>Subscription requests ({rows.length})</summary>
      {rows.map((r) => (
        <article key={r.id}>
          <div>
            <b>
              {r.vendorName} · {r.planName}
            </b>
            <p>
              {displayPrice(r.price, r.currency)} · {r.payment} · Starts{' '}
              {r.startDate.slice(0, 10)}
            </p>
            <p>{r.address}</p>
          </div>
          <b>{r.status}</b>
        </article>
      ))}
    </details>
  );
}

export function Checkout({
  s,
  choice,
  close,
}: {
  s: Detail;
  choice: string;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { user, area } = useMarket();
  const [state, set] = useState<Context>(),
    [address, write] = useState(''),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [done, success] = useState(false);
  const p = s.offers.find((x) => x.offerKey === choice);
  const zone = s.coverage.find(
    (c) => c.area === area?.slug && c.city === area.city.slug,
  );
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Kolkata',
  }).format(new Date());
  const next = urlOf(s) + (p ? '?plan=' + p.offerKey : '?action=' + choice);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    if (p) track('plan_viewed');
    if (user?.customer && choice !== 'save')
      send('marketplace/' + s.slug + '/context', {}, 'GET')
        .then((v: Context) => {
          set(v);
          write(v.addresses[0] || '');
        })
        .catch((e) => fail(feedback(e)));
    return () => el.close();
  }, [s.slug, user?.customer, choice]);
  async function submit(form: HTMLFormElement) {
    const d = new FormData(form);
    wait(true);
    fail('');
    try {
      const body = p
        ? {
            planId: p.offerKey,
            area: area?.slug,
            city: area?.city.slug,
            address: address.trim(),
            startDate: d.get('start'),
            payment: d.get('payment'),
            revision: s.revision,
            price: p.price,
            confirmed: d.has('confirm'),
            weekdays: d.getAll('day').map(Number),
          }
        : {};
      if (p && !d.getAll('day').length) {
        fail('Choose at least one delivery day.');
        return;
      }
      await send('marketplace/' + s.slug + (p ? '/requests' : '/join'), body);
      if (p) track('subscription_request_submitted');
      success(true);
    } catch (e) {
      fail(feedback(e));
    } finally {
      wait(false);
    }
  }
  return (
    <dialog
      className="m-modal"
      aria-label="Request details"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close();
      }}
    >
      <div className="m-dialog-body d-order">
        <div className="m-dialog-head">
          <h2>{done ? 'Request submitted' : p?.name || s.name}</h2>
          <button disabled={busy} aria-label="Close request" onClick={close}>
            <X />
          </button>
        </div>
        {done ? (
          <>
            <p>
              {s.name} will review your {p ? 'subscription' : 'connection'}{' '}
              request. No payment has been taken.
            </p>
            <Link className="m-primary" href="/my-plans">
              Go to My plans
            </Link>
          </>
        ) : choice === 'save' ? (
          <>
            <p>Save {s.name} to your favourites.</p>
            <Favorite store={s} />
          </>
        ) : !p && choice !== 'join' ? (
          <p>This plan is no longer listed.</p>
        ) : !s.accepting ? (
          <p>This business has paused new requests.</p>
        ) : !user?.customer ? (
          <>
            <p>
              {p
                ? s.name +
                  ' · ' +
                  displayPrice(p.price, s.currency) +
                  ' / ' +
                  period(p)
                : 'Connect to this vendor.'}
            </p>
            <SignInChoices next={next} />
          </>
        ) : !state ? (
          !error && <p role="status">Checking your account…</p>
        ) : !p && ['ACTIVE', 'PENDING'].includes(state.status || '') ? (
          <p>
            {state.status === 'ACTIVE'
              ? 'You are already connected.'
              : 'Your connection request is pending.'}
          </p>
        ) : p && !zone ? (
          <>
            <p>
              Choose a delivery area served by {s.name}.{' '}
              {s.coverage
                .map((c) => c.areaName + ', ' + c.cityName)
                .join(' · ')}
            </p>
            <LocationPicker />
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit(e.currentTarget);
            }}
          >
            {p ? (
              <>
                <div className="d-summary">
                  <b>
                    {s.name} · {displayPrice(p.price, s.currency)} / {period(p)}
                  </b>
                  <p>
                    {p.product} · {p.slots.join(' + ')}
                    {p.validityDays ? ' · ' + p.validityDays + ' days' : ''}
                    {p.includedUnits
                      ? ' · ' + Number(p.includedUnits) + ' credits'
                      : ''}
                  </p>
                </div>
                <b>Delivery in {area && describe(area)}</b>
                {!!state.addresses.length && (
                  <label>
                    Saved address
                    <select
                      value={state.addresses.includes(address) ? address : ''}
                      onChange={(e) => write(e.target.value)}
                    >
                      <option value="">Enter another address</option>
                      {state.addresses.map((a) => (
                        <option key={a}>{a}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Delivery address
                  <textarea
                    required
                    minLength={5}
                    maxLength={350}
                    value={address}
                    onChange={(e) => write(e.target.value)}
                  />
                </label>
                <div className="d-pair">
                  <label>
                    Start date
                    <input
                      required
                      type="date"
                      name="start"
                      min={today}
                      defaultValue={today}
                    />
                  </label>
                  <label>
                    Payment method
                    <select name="payment" required>
                      {s.paymentOptions.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <fieldset>
                  <legend>Delivery days</legend>
                  <div className="d-tags">
                    {p.deliveryDays.map((i) => (
                      <label key={i}>
                        <input
                          type="checkbox"
                          name="day"
                          value={i}
                          defaultChecked
                        />{' '}
                        {days[i - 1].slice(0, 3)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div>
                  {Object.entries(s.policies).map(([k, v]) => (
                    <p key={k}>
                      <b className="capitalize">{k}</b> · {v}
                    </p>
                  ))}
                </div>
                <p>
                  The quoted plan price applies to the selected days. The vendor
                  verifies any advance payment before activation.
                </p>
                <label>
                  <input name="confirm" required type="checkbox" /> I confirm
                  this address is in the selected area and accept the plan price
                  and policies.
                </label>
              </>
            ) : (
              <p>
                Share your customer profile with {s.name} for approval. This
                will keep your other connections.
              </p>
            )}
            {p && state.status !== 'ACTIVE' && (
              <small>
                The vendor will need to approve your connection first.
              </small>
            )}
            <button className="m-primary" disabled={busy}>
              {busy
                ? 'Sending…'
                : p
                  ? 'Submit subscription request'
                  : 'Request connection'}
            </button>
          </form>
        )}
        {error && (
          <p className="text-red-700" role="alert">
            {error}
          </p>
        )}
      </div>
    </dialog>
  );
}
