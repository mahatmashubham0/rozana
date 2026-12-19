'use client';
import { useEffect, useRef } from 'react';
import { send } from '@/lib/request';
export default function Renew() {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const next = new URL(location.href).searchParams.get('next') || '/continue';
    const target =
      /^\/(continue|sessions|customer|account|my-plans|vendor\?tenant=[a-f0-9-]{36}(?:&view=(?:settings|invite|notices|profile|customers|requests|plans|subscriptions|menus|deliveries|billing|support|marketplace|meal-requests))?(?:&customer=[a-f0-9-]{36})?(?:&subscription=[a-f0-9-]{36})?(?:&plan=[a-f0-9-]{36})?(?:&mode=(?:new|edit))?)$/.test(
        next,
      )
        ? next
        : '/continue';
    send('auth/refresh')
      .then(() => location.replace(target))
      .catch(async () => {
        // Another tab may already have rotated this browser's cookies.
        const live = await fetch('/api/auth/me', { cache: 'no-store' }).catch(
          () => null,
        );
        location.replace(live?.ok ? target : '/login');
      });
  }, []);
  return (
    <p className="p-10 text-center" role="status">
      Restoring your session…
    </p>
  );
}
