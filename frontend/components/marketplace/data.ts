import 'server-only';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { sessionResponse } from '@/lib/session';
import type { Category, Viewer } from './types';
const api = (process.env.API_ORIGIN || 'http://127.0.0.1:3301') + '/api/';
export const catalog = cache(async (): Promise<Category[] | null> => {
  try {
    const res = await fetch(api + 'public/categories', {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3500),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
});
export const viewer = cache(
  async (): Promise<{ user: Viewer; renew: boolean }> => {
    const jar = await cookies();
    const token = jar.get('access')?.value;
    const empty = { user: null, renew: jar.has('refresh') };
    if (!token) return empty;
    try {
      const { profile: p } = await sessionResponse(token);
      if (!p) return empty;
      return {
        user: {
          name: p.user.name,
          customer: !!p.user.customerReadyAt,
          vendor: p.workspaces.some((x) => x.kind === 'VENDOR'),
          redirect: p.redirect,
        },
        renew: false,
      };
    } catch {
      return { user: null, renew: false };
    }
  },
);
