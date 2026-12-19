'use client';
import { useEffect, useState, type FormEvent } from 'react';
import {
  BadgeIndianRupee,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  History,
  RefreshCw,
  Utensils,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { feedback, send } from '@/lib/request';
import { rupees, toPaise, type Account } from './types';

const input =
  'min-h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary';
const line =
  'flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-3 last:border-0';
const submit = 'min-h-10 px-3 text-xs';
const grid = 'grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2';
const key = () => crypto.randomUUID();
function value(e: FormEvent<HTMLFormElement>, name: string) {
  return String(new FormData(e.currentTarget).get(name) ?? '').trim();
}
function readable(date: string) {
  return new Date(date.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
export function AccountPanel({
  prefix,
  id,
  customer = false,
  refresh,
  customerName,
}: {
  customerName?: string;
  prefix: string;
  id: string;
  customer?: boolean;
  refresh: () => void;
}) {
  const [state, setState] = useState<Account>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [version, setVersion] = useState(0);
  const [tab, setTab] = useState<'Delivery' | 'Payments' | 'Ledger' | 'Adjust'>(
    'Delivery',
  );
  const path = prefix + 'accounts/' + id;
  useEffect(() => {
    let live = true;
    send(path, {}, 'GET')
      .then((a) => {
        if (live) {
          setState(a);
          setError('');
        }
      })
      .catch((err) => {
        if (live) setError(feedback(err));
      });
    return () => {
      live = false;
    };
  }, [path, version]);
  async function act(route: string, body: object = {}, reload = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await send(route, body);
      if (reload) refresh();
      else setState(await send(path, {}, 'GET'));
    } catch (err) {
      setError(feedback(err));
    } finally {
      setBusy(false);
    }
  }
  function form(callback: (e: FormEvent<HTMLFormElement>) => void) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      try {
        callback(e);
      } catch (err) {
        setError(feedback(err));
      }
    };
  }
  if (!state || state.id !== id)
    return (
      <div className="p-3 text-sm" role="status">
        {error || 'Loading account…'}{' '}
        {error && (
          <button onClick={() => setVersion(version + 1)}>Retry</button>
        )}
      </div>
    );
  const { units: u, money: m, terms: p, renewal: r } = state;
  const open = !['CANCELLED', 'EXPIRED'].includes(state.status);
  const due = BigInt(m.outstandingPaise);
  const deliveries = state.upcoming.filter((o) => o.date === state.today);
  return (
    <section
      className="min-w-0 space-y-4 rounded-2xl border border-[#dae8e5] bg-white p-4 text-sm text-slate-800 shadow-sm sm:p-5"
      aria-label="Subscription account"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">
            {customer
              ? 'Subscription account'
              : customerName + ' · ' + p.name + ' account'}
          </h3>
          <p className="text-xs text-slate-500">
            {p.product} · {state.purchased} {p.unit} units ·{' '}
            {rupees(state.pricePaise)}
          </p>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary"
          onClick={() => setVersion(version + 1)}
        >
          <RefreshCw size={14} />
          Refresh account
        </button>
      </div>
      <div
        className={'grid min-w-0 gap-3 ' + (customer ? '' : 'md:grid-cols-2')}
      >
        <div className="rounded-xl bg-[#00695c] p-4 text-white">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Utensils size={16} />{' '}
            <span className="capitalize">{p.unit} balance</span>
          </div>
          <div className="my-2 text-3xl font-semibold tabular-nums">
            {u.remaining}
            <span className="ml-2 text-sm font-normal">remaining</span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-teal-50">
            <span>{u.granted} granted</span>
            <span>{u.consumed} used</span>
            <span>{u.reserved} reserved</span>
            <span>{u.available} free</span>
          </div>
        </div>
        <div className="rounded-xl bg-[#f2f7f6] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <BadgeIndianRupee size={16} />
            Payment account
          </div>
          <div className="my-2 text-3xl font-semibold tabular-nums">
            {rupees(String(due < 0n ? -due : due))}
            <span className="ml-2 text-sm font-normal">
              {due < 0n ? 'in credit' : 'outstanding'}
            </span>
          </div>
          <div className="text-xs text-slate-600">
            {rupees(m.paidPaise)} received after refunds ·{' '}
            {rupees(m.deferredPaise)} deferred
          </div>
        </div>
      </div>
      <div className="space-y-1 text-xs leading-relaxed text-slate-600">
        <div className="flex flex-wrap items-center gap-1">
          <CalendarDays size={14} /> Ends {readable(state.expires)} ·{' '}
          {p.graceDays} grace days · Use by {readable(state.consumeThrough)}
        </div>
        <p>
          {p.allowPause
            ? p.extendPause
              ? 'Paused days extend the term within the vendor limit.'
              : 'Pausing keeps the expiry date.'
            : 'Contact your vendor to pause.'}{' '}
          Extra allowance {p.extraLimit}.
        </p>
        {r.nextId ? (
          <p>Renewal created</p>
        ) : (
          state.status !== 'CANCELLED' && (
            <p>
              <b>Renewal at current usage {rupees(r.payablePaise)}</b> ·{' '}
              {rupees(r.discountPaise)} unused credit · {r.carry} to carry ·
              Renew by {readable(r.validUntil)}
            </p>
          )
        )}
        <p>
          {u.expired} expired · {u.adjusted} adjusted · {u.carried} brought
          forward
        </p>
      </div>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        {!state.approved && open && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-xs">
            Awaiting approval · Minimum advance {rupees(p.minimumPaise)}
            {!customer && (
              <Button
                className={submit}
                onClick={() => act(path + '/approve', {}, true)}
              >
                Approve subscription
              </Button>
            )}
          </div>
        )}
        {customer &&
          state.approved &&
          p.allowPause &&
          ['ACTIVE', 'PAUSED'].includes(state.status) && (
            <Button
              variant="outline"
              className={submit}
              onClick={() =>
                act(
                  path + (state.status === 'PAUSED' ? '/resume' : '/pause'),
                  { operationKey: key() },
                  true,
                )
              }
            >
              {state.status === 'PAUSED'
                ? 'Resume subscription'
                : 'Pause subscription'}
            </Button>
          )}
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {(['Delivery', 'Payments', 'Ledger', 'Adjust'] as const)
            .filter((x) => !customer || x !== 'Adjust')
            .map((x) => (
              <button
                key={x}
                type="button"
                aria-pressed={x === tab}
                className={
                  'grow rounded-lg px-2 py-2 text-xs font-semibold ' +
                  (x === tab
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-slate-600')
                }
                onClick={() => {
                  setError('');
                  setTab(x);
                }}
              >
                {x}
              </button>
            ))}
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        {busy && <p role="status">Saving…</p>}
        {tab === 'Delivery' && (
          <>
            {deliveries.length === 0 && (
              <p className="text-sm text-slate-500">
                No deliveries awaiting confirmation today.
              </p>
            )}
            {deliveries.map((o) => (
              <div key={o.id} className="space-y-2">
                <div className="flex flex-wrap justify-between gap-1">
                  <b>Today · {o.slot}</b>
                  <span>
                    {o.quantity} planned · {o.reserved} reserved
                  </span>
                </div>
                {customer ? (
                  o.otp && (
                    <div className="rounded-lg bg-teal-50 p-3">
                      At handover share{' '}
                      <b className="tracking-widest">{o.otp}</b> with the
                      vendor. Refresh for a new code.
                    </div>
                  )
                ) : (
                  <form
                    className={grid}
                    onSubmit={form((e) => {
                      const failed =
                        (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                          'value',
                        ) === 'fail';
                      void act(
                        prefix + 'occurrences/' + o.id + '/confirm',
                        {
                          operationKey: key(),
                          status: failed ? 'FAILED' : 'DELIVERED',
                          quantity: Number(value(e, 'quantity')),
                          approveExtra: !!value(e, 'extra'),
                          overrideLimit: !!value(e, 'override'),
                          otp: value(e, 'otp') || undefined,
                          reason: value(e, 'reason') || undefined,
                        },
                        true,
                      );
                    })}
                  >
                    <label>
                      Delivered quantity
                      <input
                        className={input}
                        type="number"
                        name="quantity"
                        required
                        min={1}
                        max={1000}
                        defaultValue={o.quantity}
                      />
                    </label>
                    {p.requireOtp && (
                      <label>
                        Customer code
                        <input
                          name="otp"
                          inputMode="numeric"
                          className={input}
                          maxLength={6}
                        />
                      </label>
                    )}
                    <label>
                      Reason or exception
                      <input
                        name="reason"
                        minLength={3}
                        className={input}
                        placeholder="Optional"
                      />
                    </label>
                    {p.extraLimit > 0 && (
                      <label className="self-center">
                        <input
                          className="accent-teal-700"
                          type="checkbox"
                          name="extra"
                        />{' '}
                        Approve extra units
                      </label>
                    )}
                    {p.extraLimit > 0 && (
                      <label className="self-center">
                        <input
                          className="accent-teal-700"
                          type="checkbox"
                          name="override"
                        />{' '}
                        Owner exception to limit · reason required
                      </label>
                    )}
                    <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                      <Button
                        className={submit}
                        type="submit"
                        value="delivered"
                      >
                        <CheckCircle2 size={16} />
                        Confirm delivery
                      </Button>
                      <Button
                        type="submit"
                        value="fail"
                        variant="outline"
                        className={submit}
                      >
                        Mark failed
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            ))}
            <details>
              <summary className="flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary">
                <ChevronDown size={16} />
                Upcoming reservations ({state.upcoming.length})
              </summary>
              <div className="max-h-64 overflow-auto">
                {state.upcoming.map((o) => (
                  <div className={line} key={o.id}>
                    {readable(o.date)} · {o.slot}
                    <b>{o.reserved} reserved</b>
                  </div>
                ))}
              </div>
            </details>
          </>
        )}
        {tab === 'Payments' && (
          <>
            <form
              className={grid}
              onSubmit={form((e) => {
                void act(path + '/payments', {
                  operationKey: key(),
                  amountPaise: toPaise(value(e, 'amount')),
                  reference: value(e, 'reference'),
                  method: value(e, 'method'),
                });
                e.currentTarget.reset();
              })}
            >
              <label>
                Amount (₹)
                <input
                  className={input}
                  name="amount"
                  type="number"
                  required
                  min=".01"
                  step=".01"
                />
              </label>
              <label>
                Payment method
                <select className={input} name="method">
                  <option>UPI</option>
                  <option>CASH</option>
                  <option value="BANK_TRANSFER">Bank transfer</option>
                  <option>CHEQUE</option>
                  <option>OTHER</option>
                </select>
              </label>
              <label>
                Receipt or transaction ID
                <input
                  className={input}
                  name="reference"
                  required
                  minLength={3}
                  maxLength={100}
                />
              </label>
              <Button className={submit + ' self-end'}>Report payment</Button>
              <p className="text-xs text-slate-500 sm:col-span-2">
                Report an existing payment. The balance changes after
                verification.
              </p>
            </form>
            {!state.payments.length && <p>No payments reported yet.</p>}
            {state.payments.map((row) => (
              <div
                key={row.id}
                className="space-y-1 border-b border-slate-100 py-2"
              >
                <div className="flex flex-wrap justify-between gap-2 text-xs">
                  <b>
                    {rupees(row.amountPaise)} · {row.method}
                  </b>
                  <span>{row.status.replaceAll('_', ' ')}</span>
                </div>
                <p className="break-all text-xs text-slate-500">
                  {readable(row.createdAt)} · {row.reference}
                </p>
                {!customer && row.status === 'PENDING' && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      className={submit}
                      onClick={() =>
                        act(prefix + 'installments/' + row.id + '/verify', {
                          successful: true,
                        })
                      }
                    >
                      Verify receipt
                    </Button>
                    <Button
                      className={submit}
                      variant="outline"
                      onClick={() =>
                        act(prefix + 'installments/' + row.id + '/verify', {
                          successful: false,
                        })
                      }
                    >
                      Reject
                    </Button>
                  </div>
                )}
                {row.refunds.map((r) => (
                  <p className="text-xs" key={r.id}>
                    {readable(r.createdAt)} · Refunded {rupees(r.amountPaise)} ·{' '}
                    {r.reason}
                  </p>
                ))}
                {!customer && BigInt(row.refundablePaise) > 0n && (
                  <details>
                    <summary className="cursor-pointer text-xs text-primary">
                      Record refund
                    </summary>
                    <form
                      className={grid}
                      onSubmit={form((e) => {
                        void act(
                          prefix + 'payments/' + row.paymentId + '/refunds',
                          {
                            operationKey: key(),
                            amountPaise: toPaise(value(e, 'amount')),
                            reason: value(e, 'reason'),
                          },
                        );
                        e.currentTarget.reset();
                      })}
                    >
                      <label>
                        Refund (₹)
                        <input
                          className={input}
                          name="amount"
                          type="number"
                          required
                          min=".01"
                          step=".01"
                        />
                      </label>
                      <label>
                        Reason
                        <input
                          name="reason"
                          className={input}
                          required
                          minLength={3}
                        />
                      </label>
                      <Button className={submit}>Confirm posted refund</Button>
                    </form>
                  </details>
                )}
              </div>
            ))}
          </>
        )}
        {tab === 'Ledger' && (
          <div className="space-y-4">
            <h4 className="font-semibold">Charges & adjustments</h4>
            {state.charges.map((x) => (
              <div className={line + ' text-xs'} key={x.id}>
                <span className="break-all">
                  {readable(x.createdAt)} · {x.description}
                </span>
                <b>{rupees(x.amountPaise)}</b>
              </div>
            ))}
            <h4 className="flex items-center gap-2 font-semibold">
              <History size={16} />
              Consumption history
            </h4>
            <div className="max-h-80 overflow-y-auto">
              {state.ledger.map((x) => (
                <div key={x.id} className={line + ' text-xs'}>
                  <div>
                    {readable(x.serviceDate)} · {x.kind}
                    <p className="text-slate-500">{x.reason}</p>
                  </div>
                  <b>
                    {x.units} {p.unit}{' '}
                    {x.extraPaise !== '0' && '· ' + rupees(x.extraPaise)}
                  </b>
                </div>
              ))}
            </div>
          </div>
        )}
        {tab === 'Adjust' && !customer && (
          <form
            className={grid}
            onSubmit={form((e) => {
              const kind = value(e, 'kind');
              void act(path + '/adjust', {
                operationKey: key(),
                kind,
                amount:
                  kind === 'MONEY'
                    ? toPaise(value(e, 'amount'))
                    : Number(value(e, 'amount')),
                reason: value(e, 'reason'),
              });
              e.currentTarget.reset();
            })}
          >
            <label>
              Account
              <select name="kind" className={input}>
                <option value="UNITS">Consumption units</option>
                <option value="MONEY">Outstanding (₹)</option>
              </select>
            </label>
            <label>
              Signed amount
              <input
                type="number"
                name="amount"
                step=".01"
                className={input}
                required
              />
            </label>
            <label>
              Reason
              <input name="reason" className={input} required minLength={3} />
            </label>
            <Button className={submit + ' self-end'}>Post adjustment</Button>
            <p className="text-xs text-slate-500 sm:col-span-2">
              Positive values add units or increase dues. Enter a negative value
              to reduce them.
            </p>
          </form>
        )}
      </fieldset>
    </section>
  );
}
