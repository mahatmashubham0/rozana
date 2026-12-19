import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { feedback, send } from '@/lib/request';
import { Resource } from '../vendor/customers/shared';
import type { Summary } from './types';

export function CreditSummary({ prefix }: { prefix: string }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [version, setVersion] = useState(0);
  const router = useRouter();
  async function sync() {
    setBusy(true);
    setError('');
    try {
      await send(prefix + 'subscriptions/sync-expired');
      setVersion((v) => v + 1);
      router.refresh();
    } catch (e) {
      setError(feedback(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="v-card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Subscription credits</h2>
        <button className="v-link" disabled={busy} onClick={sync}>
          <RefreshCw size={14} className={busy ? 'animate-spin' : ''} />
          Sync schedules & expiry
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <Resource<Summary[]> key={version} path={prefix + 'accounts'}>
        {(data) =>
          data.length ? (
            data.map((row) => (
              <div key={row.serviceId} className="space-y-3">
                <div className="flex flex-wrap justify-between gap-1 text-xs font-semibold">
                  <span>
                    {row.product} · {row.unit}
                  </span>
                  <span>
                    {row.active} active · {row.renewals} renewed
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
                  {Object.entries({
                    Sold: row.sold,
                    Consumed: row.consumed,
                    Remaining: row.remaining,
                    Reserved: row.reserved,
                    Overdraft: row.negative,
                    Expired: row.expired,
                    Carried: row.carried,
                  }).map(([name, n]) => (
                    <div key={name} className="rounded-xl bg-[#f1f7f6] p-3">
                      <dt className="text-xs text-slate-600">{name}</dt>
                      <dd className="mt-1 text-xl font-semibold text-[#00695c]">
                        {n}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))
          ) : (
            <p className="text-sm text-slate-500">
              Approved prepaid subscriptions will appear here, grouped by
              product.
            </p>
          )
        }
      </Resource>
    </section>
  );
}
