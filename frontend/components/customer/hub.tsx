'use client';
import {consentChange,permission} from '@/lib/marketing/events';
import { useEffect, useState } from 'react';
import {
  House,
  CalendarDays,
  Wallet,
  MessagesSquare,
  UserRound,
  ChevronRight,
  BellRing,
} from 'lucide-react';
import { feedback, send } from '@/lib/request';
import type { Customer, Workspace } from '@/lib/session';
import { Finance } from '../finance';
import { Support, type Report } from '../support';
import { CustomerPortal } from './portal';
import { History } from './history';
import { ProfileSettings } from './profile';
type Snapshot = {
  today: string;
  upiId?: string;
  currency: string;
  finance: { outstanding: string; credit: string };
  alerts: { id: string; title: string; message: string; readAt?: string }[];
  recent: { id: string; date: string; slot: string; quantity: string }[];
  plans: {
    id: string;
    name: string;
    description?: string;
    price: string;
    mealPreference: string;
    cadence: string;
    pricing: string;
    includedUnits?: string;
    validityDays?: number;
    deliveryDays: number[];
    planItems: { quantity: string; slot: { name: string } }[];
  }[];
};
const sections = [
  ['Home', House],
  ['Meals', CalendarDays],
  ['Billing', Wallet],
  ['Support', MessagesSquare],
  ['Profile', UserRound],
] as const;
export function CustomerHub({
  customer,
  vendors,
  initialTab = 'Home',
}: {
  initialTab?: string;
  customer: Customer;
  vendors: Workspace[];
}) {
  const [selected, select] = useState(vendors[0]?.id);
  const vendor = vendors.find((v) => v.id === selected) || vendors[0];
  if (!vendor)
    return (
      <details className="mt-6" open={initialTab === 'Profile'}>
        <summary className="cursor-pointer font-semibold text-primary mb-3">
          Manage profile & preferences
        </summary>
        <ProfileSettings customer={customer} request={() => {}} />
      </details>
    );
  return (
    <div className="pb-24 md:pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3 my-4">
        <h2 className="text-xl font-semibold break-words">{vendor.name}</h2>
        {vendors.length > 1 && (
          <label className="text-sm font-medium">
            Switch vendor{' '}
            <select
              className="border rounded-lg bg-white p-2 max-w-48"
              value={vendor.id}
              onChange={(e) => select(e.target.value)}
            >
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <VendorArea
        initialTab={initialTab}
        key={vendor.id + initialTab}
        vendor={vendor}
        customer={customer}
      />
    </div>
  );
}
function VendorArea({
  vendor,
  customer,
  initialTab,
}: {
  initialTab: string;
  vendor: Workspace;
  customer: Customer;
}) {
  useEffect(()=>{
    const ctrl=new AbortController();
    const check=()=>{if(permission())void import('@/lib/marketing/outcomes').then(m=>m.reconcile(vendor.id,ctrl.signal)).catch(()=>{});};
    check();
    window.addEventListener(consentChange,check);
    return ()=>{ctrl.abort();window.removeEventListener(consentChange,check)};
  },[vendor.id]);
  const base = 'customer/workspaces/' + vendor.id,
    api = base + '/care';
  const [state, set] = useState<Snapshot>(),
    [error, fail] = useState(''),
    [tab, choose] = useState(initialTab),
    [version, reload] = useState(0),
    [report, link] = useState<Report>(),
    [busy, save] = useState(false),
    [success, notice] = useState('');
  useEffect(() => {
    let live = true;
    send(api, {}, 'GET')
      .then((r) => live && set(r))
      .catch((e) => live && fail(feedback(e)));
    return () => {
      live = false;
    };
  }, [api, tab, version]);
  function navigate(x: string, r?: Report) {
    link(r);
    choose(x);
    fail('');
    notice('');
    document.querySelector('#vendor-area')?.scrollIntoView({ block: 'start' });
  }
  async function request(category: string, target?: string, address?: string) {
    if (
      busy ||
      !confirm(
        'Send ' +
          category.toLowerCase() +
          ' request to ' +
          vendor.name +
          ' for approval?',
      )
    )
      return;
    save(true);
    fail('');
    try {
      await send(api + '/requests', { category, target, address });
      navigate('Support');
      notice('Request sent for vendor review.');
    } catch (e) {
      fail(feedback(e));
      document.querySelector('#vendor-area')?.scrollIntoView();
    } finally {
      save(false);
    }
  }
  const currency = state?.currency || 'INR',
    symbol = currency === 'INR' ? '₹' : currency + ' ';
  return (
    <div id="vendor-area" className="scroll-mt-4">
      <nav className="c-tabs" aria-label="Customer navigation">
        {sections.map(([x, Icon]) => (
          <button
            key={x}
            aria-current={tab === x ? 'page' : undefined}
            onClick={() => navigate(x)}
          >
            <Icon size={18} />
            {x}
          </button>
        ))}
      </nav>
      {busy && <p>Sending request…</p>}
      {success && (
        <p role="status" className="my-4 text-primary">
          {success}
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="my-3 p-3 rounded-xl bg-red-50 text-red-900"
        >
          {error}{' '}
          <button
            onClick={() => {
              fail('');
              reload((x) => x + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}
      {!state && !error && <p>Loading your workspace…</p>}
      {state && tab === 'Home' && (
        <>
          <section className="ops">
            <div className="op-metrics">
              <div>
                <small>Amount due</small>
                <strong>
                  {symbol}
                  {state.finance.outstanding}
                </strong>
              </div>
              <div>
                <small>Available credit</small>
                <strong>
                  {symbol}
                  {state.finance.credit}
                </strong>
              </div>
              <div>
                <small>Available plans</small>
                <strong>{state.plans.length}</strong>
              </div>
              <div>
                <small>New alerts</small>
                <strong>{state.alerts.filter((x) => !x.readAt).length}</strong>
              </div>
            </div>
            <div className="op-grid">
              <section className="op-box">
                <div className="op-bar">
                  <h2>Recent deliveries</h2>
                  <button
                    className="flex items-center"
                    onClick={() => navigate('Meals')}
                  >
                    History
                    <ChevronRight size={16} />
                  </button>
                </div>
                {state.recent.length ? (
                  state.recent.slice(0, 3).map((x) => (
                    <div key={x.id} className="op-row">
                      <b>
                        {x.slot} × {x.quantity}
                      </b>
                      <small>{x.date}</small>
                    </div>
                  ))
                ) : (
                  <p>Confirmed deliveries will appear here.</p>
                )}
              </section>
              <section className="op-box">
                <div className="op-bar">
                  <h2 className="flex gap-2 items-center">
                    <BellRing size={16} />
                    Updates
                  </h2>
                  {state.alerts.some((x) => !x.readAt) && (
                    <button
                      onClick={() =>
                        send(api + '/read')
                          .then(() => reload((x) => x + 1))
                          .catch((e) => fail(feedback(e)))
                      }
                    >
                      Mark read
                    </button>
                  )}
                </div>
                <div className="max-h-52 overflow-auto">
                  {state.alerts.length ? (
                    state.alerts.map((x) => (
                      <div key={x.id} className="op-row">
                        <span>
                          <b>
                            {!x.readAt && '• '}
                            {x.title}
                          </b>
                          <small>{x.message}</small>
                        </span>
                      </div>
                    ))
                  ) : (
                    <p>You’re up to date.</p>
                  )}
                </div>
              </section>
            </div>
            <details className="op-box">
              <summary className="cursor-pointer font-semibold text-primary">
                Explore plans from {vendor.name}
              </summary>
              {!state.plans.length && <p>No plans available yet.</p>}
              {state.plans.map((x) => (
                <div className="op-row" key={x.id}>
                  <div>
                    <b>
                      {x.name} · {symbol}
                      {x.price}
                    </b>
                    <small>
                      {x.cadence} · {x.mealPreference} · {x.pricing}{' '}
                      {x.includedUnits && '· ' + x.includedUnits + ' meals'}
                    </small>
                    <p>{x.description}</p>
                    <span>
                      {x.planItems
                        .map((y) => y.slot.name + ' × ' + y.quantity)
                        .join(', ')}{' '}
                      ·{' '}
                      {x.deliveryDays
                        .map(
                          (d) =>
                            ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][
                              d - 1
                            ],
                        )
                        .join(' ')}
                    </span>
                  </div>
                  <button
                    disabled={busy}
                    onClick={() => request('ACTIVATE', x.id)}
                  >
                    Request activation
                  </button>
                </div>
              ))}
            </details>
          </section>
          <CustomerPortal vendors={[vendor]} request={request} />
        </>
      )}
      {state && tab === 'Meals' && (
        <History
          api={api}
          today={state.today}
          report={(r) => navigate('Support', r)}
        />
      )}
      {tab === 'Billing' && (
        <div className="ops">
          {state?.upiId && (
            <div className="op-box">
              <b>Pay {vendor.name} by UPI</b>
              <span>{state.upiId}</span>
            </div>
          )}
          <Finance api={base + '/billing'} currency={currency} />
        </div>
      )}
      {tab === 'Support' && (
        <Support api={api} report={report} clear={() => link(undefined)} />
      )}
      {tab === 'Profile' && (
        <ProfileSettings api={api} customer={customer} request={request} />
      )}
    </div>
  );
}
