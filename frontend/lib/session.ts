import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export type Workspace = {
  id: string;
  name: string;
  kind: 'VENDOR' | 'CUSTOMER';
  status: string;
};
export type Profile = {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    signupIntent: 'VENDOR' | 'CUSTOMER';
    customerReadyAt: string | null;
  };
  workspaces: Workspace[];
  inactiveConnections?: Workspace[];
  redirect: string;
};
export type Vendor = {
  businessName: string;
  ownerName: string;
  joinCode: string;
  city: string;
  role: string;
  primaryType: { name: string };
};
export type Customer = {
  customerPreferences?: {
    addresses: string[];
    mealPreference: string;
    customPreference: string | null;
    billing: boolean;
    service: boolean;
  } | null;
  name: string;
  customerCity: string;
  customerAddress: string;
  phone: string;
};
export type Session = {
  id: string;
  userAgent: string;
  lastUsedAt: string;
  current: boolean;
};
const origin = process.env.API_ORIGIN || 'http://127.0.0.1:3301';

// The marketplace header and a protected page render together. Share only
// this render's identity lookup, never a cached session across requests.
export const sessionResponse = cache(async (token: string) => {
  const response = await fetch(origin + '/api/auth/me', {
    cache: 'no-store',
    headers: { Cookie: 'access=' + encodeURIComponent(token) },
    signal: AbortSignal.timeout(5000),
  });
  return {
    status: response.status,
    profile: response.ok ? ((await response.json()) as Profile) : null,
  };
});

export async function readApi<T>(path: string, back = '/continue'): Promise<T> {
  const store = await cookies();
  const token = store.get('access')?.value;
  const unauthorized = (): never =>
    redirect(
      store.has('refresh')
        ? '/renew?next=' + encodeURIComponent(back)
        : '/login',
    );
  if (!token) return unauthorized();
  if (path === 'auth/me') {
    const { status, profile } = await sessionResponse(token);
    if (status === 401) return unauthorized();
    if (status === 403) redirect('/continue');
    if (!profile) throw Error('Unable to reach your workspace.');
    return profile as T;
  }
  const res = await fetch(origin + '/api/' + path, {
    cache: 'no-store',
    headers: { Cookie: 'access=' + encodeURIComponent(token) },
  });
  if (res.status === 401) return unauthorized();
  if (res.status === 403) redirect('/continue');
  if (!res.ok) throw Error('Unable to reach your workspace.');
  return res.json();
}
export function identity(back?: string) {
  return readApi<Profile>('auth/me', back);
}
export async function authOptions() {
  try {
    const res = await fetch(origin + '/api/auth/options', {
      cache: 'no-store',
    });
    if (res.ok) {
      const options = await res.json();
      return { google: options.google === true, recovery: options.passwordRecovery !== false };
    }
  } catch {
    // Preserve password sign-in even while a sleeping API starts.
  }
  return { google: false, recovery: true };
}
export async function googleAvailable() {
  return (await authOptions()).google;
}
