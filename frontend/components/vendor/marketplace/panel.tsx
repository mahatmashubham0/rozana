'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ImagePlus, Store, Eye, ExternalLink, LocateFixed } from 'lucide-react';
import { send, feedback } from '@/lib/request';
import { Button } from '@/components/ui/button';
import type { Dashboard } from '../types';
import type { Draft, Editor, Request } from './types';

const idOf = (key?: string) =>
  key?.startsWith('asset-') ? key.slice(6) : undefined;
const toggle = (a: string[], v: string) =>
  a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
function initial(data: Dashboard, editor: Editor): Draft {
  const s = editor.store,
    name = s?.name || data.tenant.businessName;
  const home =
    editor.areas.find((a) => a.id === s?.localityId) ||
    editor.areas.find(
      (a) =>
        a.name.toLowerCase() === data.tenant.area?.toLowerCase() &&
        a.city.name.toLowerCase() === data.tenant.city?.toLowerCase(),
    );
  const p = data.policy;
  return {
    name,
    slug:
      s?.slug ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
    description: s?.description || '',
    hours: s?.hours || '',
    cuisines: s?.cuisines.join(', ') || '',
    cover: idOf(s?.cover),
    logo: idOf(s?.logo),
    gallery: s?.gallery.map((k) => idOf(k)!).filter(Boolean) || [],
    menuIds:
      s?.menuIds.filter((id) => editor.menus.some((menu) => menu.id === id)) ||
      [],
    localityId: home?.id || '',
    areas: s?.coverage.map((c) => c.localityId) || (home ? [home.id] : []),
    accepting: s?.accepting ?? true,
    latitude: s?.latitude ?? home?.latitude ?? 0,
    longitude: s?.longitude ?? home?.longitude ?? 0,
    radiusMeters: s?.radiusMeters ?? 5000,
    paymentOptions: s?.paymentOptions || ['Cash'],
    plans:
      s?.listings
        .filter((item) => editor.plans.some((plan) => plan.id === item.planId))
        .map((p) => ({ id: p.planId, product: p.product })) || [],
    faqs: s?.faqs || [],
    skip:
      s?.policies.skip ||
      (p.skipMode === 'DISABLED'
        ? 'Meal skipping is disabled.'
        : 'Meal skips are subject to the cutoff shown for each delivery.'),
    pause:
      s?.policies.pause ||
      'Leave policy · ' + p.leavePolicy.replaceAll('_', ' ').toLowerCase(),
    renewal: s?.policies.renewal || 'Contact the kitchen to renew.',
  };
}

export function MarketplacePanel({ data }: { data: Dashboard }) {
  const tenant = data.tenant.id,
    api = 'vendors/' + tenant + '/marketplace';
  const [editor, set] = useState<Editor>(),
    [draft, write] = useState<Draft>(),
    [rows, requests] = useState<Request[]>(),
    [error, fail] = useState(''),
    [notice, done] = useState(''),
    [busy, wait] = useState(false),
    [refresh, reload] = useState(0);
  const preview = useRef<HTMLDialogElement>(null);
  const owner = data.role === 'OWNER';
  useEffect(() => {
    let alive = true;
    send(api + '/requests', {}, 'GET')
      .then((v) => {
        if (alive) requests(v);
      })
      .catch((e) => {
        if (alive) fail(feedback(e));
      });
    if (owner)
      send(api, {}, 'GET')
        .then((v: Editor) => {
          if (alive) {
            set(v);
            write(initial(data, v));
          }
        })
        .catch((e) => {
          if (alive) fail(feedback(e));
        });
    return () => {
      alive = false;
    };
  }, [api, owner, refresh]);
  const change = (patch: Partial<Draft>) =>
    write((v) => v && { ...v, ...patch });
  const asset = (id: string) => '/api/' + api + '/images/' + id;
  async function perform(task: () => Promise<string>, refreshAfter = true) {
    fail('');
    done('');
    wait(true);
    try {
      done(await task());
      if (refreshAfter) reload((x) => x + 1);
    } catch (e) {
      fail(feedback(e));
    } finally {
      wait(false);
    }
  }
  function upload(file: File, kind: 'gallery' | 'logo' | 'cover') {
    void perform(async () => {
      if (file.size > 3 * 1024 * 1024)
        throw Error('Choose an image under 3 MiB.');
      const form = new FormData();
      form.append('photo', file);
      const r = await fetch('/api/' + api + '/images', {
        method: 'POST',
        body: form,
      });
      if (!r.ok)
        throw Error(
          'Could not upload this photo. Check the format and your session.',
        );
      const { id } = await r.json();
      change(
        kind === 'gallery'
          ? { gallery: [...(draft?.gallery || []), id] }
          : { [kind]: id },
      );
      return 'Photo uploaded. Publish to make it visible.';
    }, false);
  }
  const s = editor?.store;
  const area = editor?.areas.find((a) => a.id === s?.localityId);
  const url =
    s && area
      ? '/' + [editor?.category, area.city.slug, area.slug, s.slug].join('/')
      : '';
  const message = error ? (
    <p role="alert">{error}</p>
  ) : notice ? (
    <p role="status">{notice}</p>
  ) : null;
  return (
    <div className="v-market">
      <section className="vm-block">
        <h2>Subscription requests</h2>
        {!rows ? (
          <p>Loading requests…</p>
        ) : !rows.length ? (
          <p>Requests from your public plans will appear here.</p>
        ) : (
          rows.map((r) => (
            <article key={r.id}>
              <div>
                <b>
                  {r.link.user.name} · {r.planName}
                </b>
                <p>
                  {r.currency} {r.price} · {r.payment} · Starts{' '}
                  {r.startDate.slice(0, 10)} ·{' '}
                  {r.weekdays.map((v) => days[v - 1]).join(', ')}
                </p>
                <p>
                  {r.address} · {r.locality.name}, {r.locality.city.name}
                </p>
              </div>
              <div className="vm-row">
                {r.link.status !== 'ACTIVE' ? (
                  <Link prefetch={false}
                    className="text-primary font-bold"
                    href={'/vendor?tenant=' + tenant + '&view=requests'}
                  >
                    Review join request first
                  </Link>
                ) : (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      perform(async () => {
                        const result = await send(api + '/requests/' + r.id, {
                          decision: 'APPROVE',
                        });
                        return (
                          'Subscription created · ' + result.subscriptionStatus
                        );
                      })
                    }
                  >
                    Approve subscription
                  </Button>
                )}
                <Button
                  disabled={busy}
                  variant="outline"
                  onClick={() =>
                    perform(async () => {
                      await send(api + '/requests/' + r.id, {
                        decision: 'REJECT',
                      });
                      return 'Request declined.';
                    })
                  }
                >
                  Decline
                </Button>
              </div>
            </article>
          ))
        )}
      </section>
      {message}
      {owner &&
        (!draft || !editor ? (
          <p>Loading marketplace settings…</p>
        ) : s?.status === 'SUSPENDED' ? (
          <p>Storefront suspended. Publishing is locked.</p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void perform(async () => {
                await send(api, { ...draft, approved: true }, 'PUT');
                return 'Storefront published.';
              });
            }}
          >
            <section className="vm-block">
              <div className="vm-row">
                <Store size={22} />
                <h2>Public storefront</h2>
                <b>{s?.status || 'Not published'}</b>
                {s?.status === 'PUBLISHED' && (
                  <>
                    <Link prefetch={false}
                      href={url}
                      className="text-primary font-bold"
                      target="_blank"
                    >
                      View store <ExternalLink className="inline" size={15} />
                    </Link>
                    <Button
                      type="button"
                      disabled={busy}
                      variant="outline"
                      onClick={() =>
                        perform(async () => {
                          await send(api, {}, 'DELETE');
                          return 'Storefront unpublished.';
                        })
                      }
                    >
                      Unpublish
                    </Button>
                  </>
                )}
              </div>
              <p>
                Only approved content is visible to visitors. Private contact
                details and your vendor code stay in the CRM.
              </p>
              <div className="vm-pair">
                <label>
                  Store name
                  <input
                    required
                    value={draft.name}
                    onChange={(e) => change({ name: e.target.value })}
                    minLength={2}
                    maxLength={90}
                  />
                </label>
                <label>
                  Public URL slug
                  <input
                    required
                    disabled={!!s}
                    value={draft.slug}
                    onChange={(e) => change({ slug: e.target.value })}
                    maxLength={100}
                    pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  />
                </label>
                <label>
                  Cuisines
                  <input
                    required
                    value={draft.cuisines}
                    onChange={(e) => change({ cuisines: e.target.value })}
                    maxLength={160}
                    placeholder="Gujarati, North Indian"
                  />
                </label>
                <label>
                  Operating hours
                  <input
                    required
                    value={draft.hours}
                    onChange={(e) => change({ hours: e.target.value })}
                    maxLength={140}
                    placeholder="Mon–Sat, 8 am to 8 pm"
                  />
                </label>
              </div>
              <label>
                Description
                <textarea
                  required
                  minLength={12}
                  maxLength={900}
                  value={draft.description}
                  onChange={(e) => change({ description: e.target.value })}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={draft.accepting}
                  onChange={() => change({ accepting: !draft.accepting })}
                />{' '}
                Accept new connections and subscription requests
              </label>
              <div className="vm-uploads">
                {(['logo', 'cover', 'gallery'] as const).map((k) => (
                  <div key={k}>
                    <label>
                      <ImagePlus size={19} />
                      {k === 'cover'
                        ? 'Cover banner'
                        : k === 'logo'
                          ? 'Store logo'
                          : 'Photo gallery'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={
                          busy || (k === 'gallery' && draft.gallery.length >= 6)
                        }
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) upload(f, k);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <div className="vm-row">
                      {(k === 'gallery'
                        ? draft.gallery
                        : draft[k]
                          ? [draft[k]!]
                          : []
                      ).map((id) => (
                        <button
                          key={id}
                          type="button"
                          aria-label={'Remove ' + k}
                          onClick={() =>
                            change(
                              k === 'gallery'
                                ? { gallery: toggle(draft.gallery, id) }
                                : { [k]: undefined },
                            )
                          }
                        >
                          <Image
                            width={68}
                            height={48}
                            unoptimized
                            src={asset(id)}
                            alt=""
                          />
                          Remove
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="vm-block">
              <h2>Delivery coverage</h2>
              <p>
                Choose your kitchen locality and check its coordinates. Delivery
                areas must be within the radius from your kitchen.
              </p>
              <div className="vm-pair">
                <label>
                  Kitchen locality
                  <select
                    required
                    value={draft.localityId}
                    onChange={(e) => {
                      const a = editor.areas.find(
                        (a) => a.id === e.target.value,
                      );
                      if (a)
                        change({
                          localityId: a.id,
                          areas: [a.id],
                          latitude: a.latitude,
                          longitude: a.longitude,
                        });
                    }}
                  >
                    <option value="">Choose a locality</option>
                    {editor.areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}, {a.city.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Delivery radius (km)
                  <input
                    required
                    type="number"
                    min=".1"
                    max="200"
                    step=".001"
                    value={draft.radiusMeters / 1000}
                    onChange={(e) =>
                      change({
                        radiusMeters: Math.round(+e.target.value * 1000),
                      })
                    }
                  />
                </label>
                <label>
                  Latitude
                  <input
                    required
                    type="number"
                    min="-90"
                    max="90"
                    step="any"
                    value={draft.latitude}
                    onChange={(e) => change({ latitude: +e.target.value })}
                  />
                </label>
                <label>
                  Longitude
                  <input
                    required
                    type="number"
                    min="-180"
                    max="180"
                    step="any"
                    value={draft.longitude}
                    onChange={(e) => change({ longitude: +e.target.value })}
                  />
                </label>
              </div>
              <button
                type="button"
                className="text-primary font-bold"
                onClick={() =>
                  navigator.geolocation
                    ? navigator.geolocation.getCurrentPosition(
                        (p) =>
                          change({
                            latitude: p.coords.latitude,
                            longitude: p.coords.longitude,
                          }),
                        () =>
                          fail(
                            'Unable to locate the kitchen. Enter the coordinates manually.',
                          ),
                        { timeout: 9000 },
                      )
                    : fail('Enter the coordinates manually.')
                }
              >
                <LocateFixed className="inline" size={17} /> Use kitchen
                location
              </button>
              <div className="vm-row">
                {editor.areas.map((a) => (
                  <label key={a.id}>
                    <input
                      type="checkbox"
                      checked={draft.areas.includes(a.id)}
                      onChange={() =>
                        change({ areas: toggle(draft.areas, a.id) })
                      }
                    />{' '}
                    {a.name}, {a.city.name}
                  </label>
                ))}
              </div>
            </section>
            <section className="vm-block">
              <h2>Public plans & weekly menu</h2>
              <p>
                Reapprove a plan after editing it. Disabled plans are
                automatically hidden.
              </p>
              {!editor.plans.length && (
                <Link prefetch={false}
                  href={'/vendor?tenant=' + tenant + '&view=plans'}
                  className="text-primary font-semibold"
                >
                  Create a meal plan
                </Link>
              )}
              {editor.plans.map((p) => {
                const chosen = draft.plans.find((item) => item.id === p.id);
                return (
                  <div key={p.id} className="vm-row">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!chosen}
                        onChange={() =>
                          change({
                            plans: chosen
                              ? draft.plans.filter((v) => v.id !== p.id)
                              : [...draft.plans, { id: p.id, product: p.name }],
                          })
                        }
                      />{' '}
                      {p.name} · ₹{p.price} · {p.cadence}
                    </label>
                    {chosen && (
                      <label>
                        Public product name
                        <input
                          value={chosen.product}
                          maxLength={120}
                          required
                          onChange={(e) =>
                            change({
                              plans: draft.plans.map((v) =>
                                v.id === p.id
                                  ? { ...v, product: e.target.value }
                                  : v,
                              ),
                            })
                          }
                        />
                      </label>
                    )}
                  </div>
                );
              })}
              <h3>Show menu entries</h3>
              {!editor.menus.length && (
                <Link prefetch={false}
                  href={'/vendor?tenant=' + tenant + '&view=menus'}
                  className="text-primary font-semibold"
                >
                  Set up a weekly menu
                </Link>
              )}
              {editor.menus.map((m) => (
                <label key={m.id}>
                  <input
                    type="checkbox"
                    checked={draft.menuIds.includes(m.id)}
                    onChange={() =>
                      change({ menuIds: toggle(draft.menuIds, m.id) })
                    }
                  />{' '}
                  {m.day} · {m.slot} · {m.items.join(', ')}
                </label>
              ))}
            </section>
            <section className="vm-block">
              <h2>Payment & policies</h2>
              <div className="vm-row">
                {['Cash', 'UPI', 'Bank transfer', 'Card'].map((v) => (
                  <label key={v}>
                    <input
                      type="checkbox"
                      checked={draft.paymentOptions.includes(v)}
                      onChange={() =>
                        change({
                          paymentOptions: toggle(draft.paymentOptions, v),
                        })
                      }
                    />{' '}
                    {v}
                  </label>
                ))}
              </div>
              <p>
                Explain your existing meal rules here. Operational cutoffs
                remain in Meal policies.
              </p>
              {(['skip', 'pause', 'renewal'] as const).map((k) => (
                <label key={k} className="capitalize">
                  {k} policy
                  <input
                    required
                    maxLength={240}
                    value={draft[k]}
                    onChange={(e) => change({ [k]: e.target.value })}
                  />
                </label>
              ))}
              {draft.faqs.map((faq, i) => (
                <div className="vm-row" key={i}>
                  <label>
                    Question
                    <input
                      required
                      value={faq.question}
                      maxLength={150}
                      onChange={(e) =>
                        change({
                          faqs: draft.faqs.map((f, n) =>
                            n === i ? { ...f, question: e.target.value } : f,
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    Answer
                    <input
                      required
                      value={faq.answer}
                      maxLength={500}
                      onChange={(e) =>
                        change({
                          faqs: draft.faqs.map((f, n) =>
                            n === i ? { ...f, answer: e.target.value } : f,
                          ),
                        })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      change({ faqs: draft.faqs.filter((_, n) => n !== i) })
                    }
                  >
                    Remove FAQ
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={draft.faqs.length >= 8}
                className="text-primary font-bold"
                onClick={() =>
                  change({
                    faqs: [...draft.faqs, { question: '', answer: '' }],
                  })
                }
              >
                + Add FAQ
              </button>
            </section>
            <section className="vm-block">
              <label>
                <input
                  type="checkbox"
                  required
                  key={s?.status + String(refresh)}
                />{' '}
                I approve the displayed profile, menu, prices and policies for
                public listing.
              </label>
              <div className="vm-row">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => preview.current?.showModal()}
                >
                  <Eye size={17} />
                  Preview
                </Button>
                <Button
                  disabled={
                    busy ||
                    !draft.plans.length ||
                    !draft.areas.length ||
                    !draft.paymentOptions.length
                  }
                >
                  {busy ? 'Saving…' : 'Publish storefront'}
                </Button>
              </div>
              {(!draft.plans.length ||
                !draft.areas.length ||
                !draft.paymentOptions.length) && (
                <p>
                  Choose a plan, service area and payment method before
                  publishing.
                </p>
              )}
              {error && <p className="text-red-700">{error}</p>}
              {notice && <p>{notice}</p>}
            </section>
            <dialog ref={preview} className="vm-preview">
              <div className="vm-block">
                <div className="vm-row">
                  <b>Customer preview</b>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => preview.current?.close()}
                  >
                    Close preview
                  </Button>
                </div>
                {draft.cover && (
                  <Image
                    src={asset(draft.cover)}
                    width={600}
                    height={290}
                    alt=""
                    unoptimized
                    className="rounded-xl max-h-64 object-cover"
                  />
                )}
                {draft.logo && (
                  <Image
                    src={asset(draft.logo)}
                    width={54}
                    height={54}
                    alt=""
                    unoptimized
                  />
                )}
                {!!draft.gallery.length && (
                  <div className="flex flex-wrap gap-2">
                    {draft.gallery.map((id) => (
                      <Image
                        key={id}
                        src={asset(id)}
                        alt=""
                        width={95}
                        height={68}
                        unoptimized
                        className="rounded-lg object-cover"
                      />
                    ))}
                  </div>
                )}
                <h2>{draft.name}</h2>
                <p>
                  {draft.cuisines} · {draft.hours}
                </p>
                <p>{draft.description}</p>
                <p>
                  Delivery ·{' '}
                  {editor.areas
                    .filter((a) => draft.areas.includes(a.id))
                    .map((a) => a.name)
                    .join(', ')}
                </p>
                {draft.plans.map((v) => (
                  <b key={v.id}>
                    {v.product} · ₹
                    {editor.plans.find((p) => p.id === v.id)?.price}
                  </b>
                ))}
                {editor.menus
                  .filter((m) => draft.menuIds.includes(m.id))
                  .map((m) => (
                    <p key={m.id}>
                      {m.day} · {m.slot} · {m.items.join(', ')}
                    </p>
                  ))}
                <p>{draft.paymentOptions.join(' · ')}</p>
                <p>
                  {draft.skip} {draft.pause} {draft.renewal}
                </p>
                {draft.faqs.map((f) => (
                  <p key={f.question}>
                    {f.question} · {f.answer}
                  </p>
                ))}
              </div>
            </dialog>
          </form>
        ))}
    </div>
  );
}
