import { permission, track } from './events';
type Row = { id: string; createdAt: string };
type Outcomes = { subscriptions: Row[]; payments: Row[] };
// Called only on a signed-in customer's active workspace, never on a vendor's behalf.
export async function reconcile(tenantId: string, signal: AbortSignal) {
  const since = permission();
  if (!since || !document.querySelector('[data-measurement]')) return;
  try {
    const result = await fetch('/api/marketplace/outcomes/' + tenantId, {
      signal,
      cache: 'no-store',
    });
    if (!result.ok) return;
    const data: Outcomes = await result.json();
    for (const type of ['subscriptions', 'payments'] as const) {
      for (const row of data[type]) {
        if (Date.parse(row.createdAt) < since) continue;
        // Local deduplication only. Neither the digest nor any CRM data is exported.
        const bytes = await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(type + row.id),
        );
        const key =
          'campaign.seen.' +
          Array.from(new Uint8Array(bytes).slice(0, 16)).join('-');
        if (signal.aborted || since !== permission()) return;
        if (localStorage.getItem(key)) continue;
        localStorage.setItem(key, '1');
        track(
          type === 'subscriptions'
            ? 'subscription_activated'
            : 'payment_completed',
        );
      }
    }
  } catch {
    /* Measurement must not interrupt account access. */
  }
}
