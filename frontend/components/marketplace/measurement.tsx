'use client';
import { useEffect, useState, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  preference,
  permission,
  privacySignal,
  consentChange,
  events,
  track,
  dispatch,
  registration,
  attribution,
  type MarketingEvent,
} from '@/lib/marketing/events';

function source(codes: string[]) {
  const link = new URL(location.href);
  let referrer = 'direct';
  if (document.referrer) {
    const ref = new URL(document.referrer);
    referrer =
      ref.origin === location.origin
        ? 'internal'
        : /(^|\.)(google\.com|google\.co\.in|bing\.com)$/.test(ref.hostname)
          ? 'search'
          : /(^|\.)(facebook\.com|instagram\.com|linkedin\.com)$/.test(
                ref.hostname,
              )
            ? 'social'
            : 'referral';
  }
  const data: Record<string, string> = { referral_source: referrer };
  for (const k of [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_term',
    'utm_content',
  ]) {
    const v = link.searchParams.get(k);
    if (v && codes.includes(v)) data[k] = v;
  }
  if (link.pathname === '/campaign/weekly-lunch') data.landing = 'weekly-lunch';
  if (link.pathname === '/campaign/kitchen-partners')
    data.landing = 'kitchen-partners';
  try {
    const previous = sessionStorage.getItem(attribution);
    if (previous && Object.keys(data).length === 1) return JSON.parse(previous);
    sessionStorage.setItem(attribution, JSON.stringify(data));
  } catch {}
  return data;
}

export function Measurement({
  codes,
  privateSignup = false,
}: {
  codes: string[];
  privateSignup?: boolean;
}) {
  const path = usePathname();
  const [allowed, set] = useState(false),
    [prompt, show] = useState(false),
    [locked, lock] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const pending = useRef<MarketingEvent[]>([]);
  const ready = useRef(false);
  const campaign = useRef<Record<string, string>>({});
  const privatePath =
    privateSignup ||
    ['/account', '/customer', '/my-plans', '/favourites'].includes(path);
  useEffect(() => {
    function sync() {
      let ok = !!permission();
      if (privateSignup)
        try {
          ok = ok && !!sessionStorage.getItem(registration);
        } catch {
          ok = false;
        }
      lock(privacySignal());
      set(ok);
      try {
        show(
          !ok &&
            !privacySignal() &&
            localStorage.getItem(preference) !== 'declined',
        );
      } catch {
        show(false);
      }
      if (!ok) {
        ready.current = false;
        pending.current = [];
      }
    }
    sync();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [privateSignup]);
  function decide(accept: boolean) {
    const yes = accept && !privacySignal();
    try {
      localStorage.setItem(preference, yes ? String(Date.now()) : 'declined');
      if (!yes) {
        sessionStorage.removeItem(attribution);
        sessionStorage.removeItem(registration);
        for (const key of Object.keys(localStorage))
          if (key.startsWith('campaign.seen.')) localStorage.removeItem(key);
      }
    } catch {
      show(false);
      return;
    }
    set(yes);
    show(false);
    if (!yes) {
      pending.current = [];
      ready.current = false;
    }
    window.dispatchEvent(new Event(consentChange));
  }
  useEffect(() => {
    if (!allowed || !permission()) return;
    campaign.current = source(codes);
    window.dispatchEvent(new Event(consentChange));
    function flush() {
      if (!ready.current || !permission() || !frame.current?.contentWindow)
        return;
      for (const name of pending.current.splice(0)) {
        frame.current.contentWindow.postMessage(
          { type: 'metric', name, source: campaign.current },
          '*',
        );
      }
    }
    function loaded(e: MessageEvent) {
      if (
        e.source !== frame.current?.contentWindow ||
        e.data !== 'measurement-ready'
      )
        return;
      ready.current = true;
      flush();
    }
    function receive(e: Event) {
      const name = (e as CustomEvent).detail;
      if (!events.includes(name) || !permission()) return;
      if (pending.current.length < 50) pending.current.push(name);
      flush();
    }
    function click(e: MouseEvent) {
      if ((e.target as Element)?.closest('a[href="/become-a-vendor"]'))
        track('become_a_vendor_clicked');
    }
    window.addEventListener('message', loaded);
    window.addEventListener(dispatch, receive);
    document.addEventListener('click', click);
    frame.current?.contentWindow?.postMessage('measurement-ping', '*');
    try {
      const at = Number(sessionStorage.getItem(registration));
      if (at) {
        sessionStorage.removeItem(registration);
        if (at >= permission() && Date.now() - at < 300000)
          track('registration_completed');
      }
    } catch {}
    return () => {
      window.removeEventListener('message', loaded);
      window.removeEventListener(dispatch, receive);
      document.removeEventListener('click', click);
    };
  }, [allowed, codes]);
  useEffect(() => {
    if (!allowed || privatePath) return;
    campaign.current = source(codes);
    track('page_view');
    if (/^\/(tiffin|water-can|milk)(\/[^/]+){0,2}$/.test(path))
      track('category_viewed');
    if (/^\/(tiffin|water-can|milk)\/[^/]+\/[^/]+\/[^/]+$/.test(path))
      track('vendor_viewed');
  }, [allowed, path, privatePath, codes]);
  return (
    <>
      {allowed && (
        <iframe
          ref={frame}
          hidden
          title="Campaign measurement"
          data-measurement=""
          referrerPolicy="no-referrer"
          sandbox="allow-scripts"
          src="/tracking/bridge"
        />
      )}
      {!privateSignup && (
        <button
          type="button"
          className="m-privacy-link"
          onClick={() => show(true)}
        >
          Cookie preferences
        </button>
      )}
      {prompt && !privateSignup && (
        <aside className="m-consent" aria-label="Cookie preferences">
          <strong>Cookie preferences</strong>
          <p>
            {locked
              ? 'Your browser privacy signal turns off optional tracking.'
              : 'Allow optional analytics and advertising tags to measure visits, sign-ups and completed orders? You can change this choice at any time.'}
          </p>
          <div>
            <button onClick={() => decide(false)}>
              {locked ? 'Close' : 'Decline'}
            </button>
            {!locked && (
              <button onClick={() => decide(true)}>Allow tracking</button>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
