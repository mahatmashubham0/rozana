'use client';
import { useState, useEffect, useRef } from 'react';
import { ReceiptText, Wallet, FilePlus2, BellRing } from 'lucide-react';
import { send, feedback } from '@/lib/request';
import { vendorApi, type Dashboard } from '../vendor/types';
import { Actions } from './forms';
import { Documents } from './documents';
type Totals = {
  billed: string;
  outstanding: string;
  advance: string;
  refunded: string;
};
type Summary = Totals & {
  collected: string;
  overdue: number;
  frequency: string;
  customers: { id: string; name: string; phone: string }[];
};
export type Statement = Totals & {
  today: string;
  carry: string;
  opening: string;
  balance: string;
  received: string;
  terms?: { id: string; label: string }[];
  historical: { date?: string; amount: string; reference?: string }[];
  entries: {
    date: string;
    id: string;
    label: string;
    kind: string;
    amount: string;
    balance: string;
  }[];
  payments: {
    date: string;
    amount: string;
    method: string;
    reference?: string;
    notes?: string;
    id: string;
    refundable: string;
    allocations: { invoice: string; amount: string }[];
  }[];
  invoices: {
    id: string;
    number: string;
    start: string;
    end: string;
    dueDate: string;
    overdue: boolean;
    status: string;
    amount: string;
    due: string;
    applied: string;
    lines: {
      date: string;
      description: string;
      quantity: string;
      rate: string;
      amount: string;
    }[];
  }[];
};
export function BillingPanel({ data }: { data: Dashboard }) {
  return (
    <Finance
      api={vendorApi(data) + 'billing'}
      currency={data.tenant.currency}
      vendor={data}
    />
  );
}
export function Finance({
  api,
  currency,
  vendor,
}: {
  api: string;
  currency: string;
  vendor?: Dashboard;
}) {
  const [overview, totals] = useState<Summary>(),
    [s, statement] = useState<Statement>(),
    [id, select] = useState(''),
    [from, start] = useState(''),
    [to, end] = useState(''),
    [version, reload] = useState(0),
    [busy, saving] = useState(false),
    [loading, load] = useState(true),
    [error, fail] = useState(''),
    [success, notice] = useState(''),
    [mode, action] = useState(''),
    [tab, view] = useState('Invoices');
  const last = useRef({ payload: '', key: '' });
  const path = api + (id ? '/' + id : ''),
    params = (from ? '&from=' + from : '') + (to ? '&to=' + to : '');
  const price = (v: string) => (currency === 'INR' ? '₹' : currency + ' ') + v;
  useEffect(() => {
    let live = true;
    load(true);
    fail('');
    statement(undefined);
    async function read() {
      const [summary, ledger] = await Promise.all([
        vendor
          ? send(
              api + '?' + params.slice(1) + (id ? '&customerId=' + id : ''),
              {},
              'GET',
            )
          : null,
        id || !vendor
          ? send(
              path + (vendor ? '/ledger' : '') + '?' + params.slice(1),
              {},
              'GET',
            )
          : null,
      ]);
      if (live) {
        totals(summary);
        statement(ledger);
      }
    }
    read()
      .catch((e) => live && fail(feedback(e)))
      .finally(() => live && load(false));
    return () => {
      live = false;
    };
  }, [api, path, params, id, vendor, version]);
  async function save(route: string, d: Record<string, string>) {
    if (busy) return;
    saving(true);
    fail('');
    notice('');
    const system = ['automation', 'run'].includes(route);
    const payload = JSON.stringify([path, route, d]);
    if (last.current.payload !== payload)
      last.current = { payload, key: crypto.randomUUID() };
    try {
      const result = await send(
        (system ? api : path) + '/' + route,
        system ? d : { ...d, operationKey: last.current.key },
      );
      last.current.payload = '';
      action('');
      notice(
        route === 'run'
          ? result.count + ' invoices generated.'
          : route === 'reminders'
            ? 'Reminder sent.'
            : 'Saved successfully.',
      );
      if (route === 'payments') view('Receipts');
      if (route === 'invoices') view('Invoices');
      reload((x) => x + 1);
    } catch (e) {
      fail(feedback(e));
    } finally {
      saving(false);
    }
  }
  const summary = vendor ? overview : s;
  return (
    <div className="ops">
      <section className="op-box">
        <div className="op-bar">
          <h2 className="flex gap-2 items-center">
            <Wallet size={18} />
            {vendor ? 'Financial overview' : 'Your account'}
          </h2>
          {vendor?.role === 'OWNER' && overview && (
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2">
                Automatic
                <select
                  aria-label="Automatic billing"
                  value={overview.frequency}
                  disabled={busy}
                  onChange={(e) =>
                    save('automation', { frequency: e.target.value })
                  }
                >
                  {['OFF', 'DAILY', 'WEEKLY', 'MONTHLY'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              {overview.frequency !== 'OFF' && (
                <button disabled={busy} onClick={() => save('run', {})}>
                  Run now
                </button>
              )}
            </div>
          )}
        </div>
        <div className="op-tools">
          {vendor && (
            <label>
              Customer account
              <select
                value={id}
                disabled={busy}
                onChange={(e) => {
                  select(e.target.value);
                  action('');
                  notice('');
                }}
              >
                <option value="">All customers</option>
                {overview?.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.phone}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            From
            <input
              type="date"
              value={from}
              onChange={(e) => start(e.target.value)}
            />
          </label>
          <label>
            Through
            <input
              type="date"
              value={to}
              onChange={(e) => end(e.target.value)}
            />
          </label>
        </div>
      </section>
      {error && <p role="alert">{error}</p>}
      {success && (
        <p role="status" className="text-primary">
          {success}
        </p>
      )}
      {loading && <p>Loading accounts…</p>}
      {summary && (
        <div className="op-metrics">
          {[
            ['Outstanding', price(summary.outstanding)],
            ['Advance', price(summary.advance)],
            ['Charges', price(summary.billed)],
            ['Collected', price(vendor ? overview!.collected : s!.received)],
            ['Refunded', price(summary.refunded)],
            [
              'Overdue',
              vendor
                ? overview!.overdue
                : s!.invoices.filter((i) => i.overdue).length,
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      )}
      {vendor && !id && (
        <div className="op-box">
          <h2>Customer accounts</h2>
          <p>
            Choose an account to issue invoices, record payments and view its
            ledger. Automatic billing processes closed calendar periods on
            workspace entry.
          </p>
        </div>
      )}
      {s && (
        <>
          {vendor && (
            <>
              <section className="op-box">
                <div className="op-bar">
                  {[
                    ['invoices', 'New invoice'],
                    ['payments', 'Record payment'],
                    ['adjustments', 'Adjust'],
                    ['refunds', 'Refund / reverse'],
                  ].map(([x, l]) => (
                    <button
                      key={x}
                      disabled={busy}
                      className="flex items-center gap-1"
                      onClick={() => action(mode === x ? '' : x)}
                    >
                      {x === 'invoices' ? (
                        <FilePlus2 size={16} />
                      ) : x === 'payments' ? (
                        <ReceiptText size={16} />
                      ) : null}
                      {l}
                    </button>
                  ))}
                  <button
                    className="flex gap-1 items-center"
                    disabled={busy}
                    onClick={() => save('reminders', {})}
                  >
                    <BellRing size={16} />
                    Remind
                  </button>
                </div>
              </section>
              <Actions s={s} mode={mode} busy={busy} submit={save} />
            </>
          )}
          <section className="op-box">
            <div className="op-bar">
              <div className="op-tabs">
                {['Invoices', 'Receipts', 'Ledger'].map((x) => (
                  <button
                    aria-pressed={tab === x}
                    key={x}
                    onClick={() => view(x)}
                  >
                    {x}
                  </button>
                ))}
              </div>
              <Documents api={path} type="statement" range={params} />
            </div>
            {tab === 'Invoices' &&
              (s.invoices.length ? (
                s.invoices.map((i) => (
                  <div key={i.id}>
                    <div className="op-row">
                      <div>
                        <b>{i.number}</b>
                        <small>
                          {i.start} – {i.end}
                        </small>
                      </div>
                      <div>
                        {price(i.amount)} · {i.status}{' '}
                        {i.overdue && '· OVERDUE'}
                        <small>
                          {price(i.due)} due by {i.dueDate}
                        </small>
                      </div>
                      <Documents api={path} type="invoice" id={i.id} />
                    </div>
                    <details>
                      <summary className="cursor-pointer text-primary">
                        {i.lines.length} lines · {price(i.applied)} applied
                      </summary>
                      {i.lines.map((x, n) => (
                        <div key={n} className="op-row">
                          <span>
                            {x.description}
                            <small>
                              {x.date} · {x.quantity} × {price(x.rate)}
                            </small>
                          </span>
                          {price(x.amount)}
                        </div>
                      ))}
                    </details>
                  </div>
                ))
              ) : (
                <p>No invoices for this period.</p>
              ))}
            {tab === 'Receipts' && (
              <>
                {!s.payments.length && <p>No live payments for this period.</p>}
                {s.payments.map((p) => (
                  <div key={p.id} className="op-row">
                    <span>
                      <b>
                        {p.method} · {price(p.amount)}
                      </b>
                      <small>
                        {p.date} · {p.reference || p.id.slice(0, 8)} {p.notes}
                      </small>
                      {p.allocations.map((a) => (
                        <small key={a.invoice}>
                          {s.invoices.find((x) => x.id === a.invoice)?.number ||
                            'Invoice'}{' '}
                          · {price(a.amount)}
                        </small>
                      ))}
                      {p.amount !== p.refundable && (
                        <small>After refunds {price(p.refundable)}</small>
                      )}
                    </span>
                    <Documents api={path} type="receipt" id={p.id} />
                  </div>
                ))}
                {s.historical.map((x, i) => (
                  <p key={i}>
                    Imported · {x.date} {x.reference} · {price(x.amount)} ·
                    included in opening balance
                  </p>
                ))}
              </>
            )}
            {tab === 'Ledger' && (
              <>
                <p>Carried forward {price(s.carry)}</p>
                {s.entries.map((x) => (
                  <div className="op-row" key={x.id}>
                    <span>
                      {x.label}
                      <small>
                        {x.date} · {x.kind}
                      </small>
                    </span>
                    <span>
                      {price(x.amount)}
                      <small>Balance {price(x.balance)}</small>
                    </span>
                  </div>
                ))}
                <b>Closing balance {price(s.balance)}</b>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
