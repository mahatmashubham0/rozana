import { CreditSummary } from '@/components/accounts';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  ChartSpline,
  HandCoins,
  Moon,
  ScanQrCode,
  Store,
  Settings2,
  Sun,
  Sunrise,
  Truck,
  Users,
  Wallet,
  CalendarClock,
  CalendarRange,
  ClipboardList,
  Inbox,
  Activity,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { feedback, send } from '@/lib/request';
import { Notice } from '@/components/forms';
import { Button } from '@/components/ui/button';
import {
  dateLabel,
  timestamp,
  vendorApi,
  type Dashboard,
  type Chart,
} from './types';
import { day as formatCalDay } from './customers/types';
import { subUrl } from './subscriptions/types';
import type { Section } from './workspace';

function money(value: string | number, currency: string) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(value));
}
function Metric({
  name,
  value,
  icon: Icon,
  tone,
  hint,
}: {
  name: string;
  value: string;
  icon: LucideIcon;
  tone: string;
  hint: string;
}) {
  return (
    <section className={'v-card v-metric ' + tone}>
      {tone === 'hero' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 260 150"
          preserveAspectRatio="none"
        >
          {Array.from({ length: 22 }, (_, i) => (
            <path
              key={i}
              d={
                'M ' +
                (32 + i * 6) +
                ' 170 Q 238 ' +
                (100 + i * 4) +
                ' 202 ' +
                (52 + i * 4) +
                ' T 280 ' +
                (2 + i * 4)
              }
            />
          ))}
        </svg>
      )}
      <div className="flex items-center gap-2.5">
        <span className="v-icon">
          <Icon size={19} />
        </span>
        {name}
      </div>
      <strong>{value}</strong>
      <small>{hint}</small>
    </section>
  );
}
function Revenue({ data }: { data: Dashboard }) {
  const [chart, setChart] = useState<Chart>(data.chart);
  const [period, setPeriod] = useState('7');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hover, setHover] = useState<number | null>(null);
  async function load(from: string, to: string, days: string) {
    setBusy(true);
    setError('');
    setHover(null);
    try {
      const result = await send(
        vendorApi(data) + 'revenue?' + new URLSearchParams({ from, to }),
        {},
        'GET',
      );
      setChart(result);
      setPeriod(days);
    } catch (e) {
      setError(feedback(e));
    } finally {
      setBusy(false);
    }
  }
  function select(days: string) {
    setError('');
    if (days === 'custom') {
      setPeriod(days);
      return;
    }
    const from = new Date(
      Date.parse(data.today) - (Number(days) - 1) * 86400000,
    )
      .toISOString()
      .slice(0, 10);
    void load(from, data.today, days);
  }
  function range(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void load(String(form.get('from')), String(form.get('to')), 'custom');
  }
  const { series } = chart;
  const currency = data.tenant.currency;
  const values = series.flatMap((p) => [Number(p.revenue), Number(p.payments)]);
  // Discounts may push daily charges below zero.
  const low = Math.min(0, ...values),
    high = Math.max(0, ...values);
  const span = high - low;
  const points = (field: 'revenue' | 'payments') => {
    const y = (value: string) => ((high - Number(value)) * 100) / span;
    if (series.length === 1) {
      const value = y(series[0][field]);
      return '0,' + value + ' 100,' + value;
    }
    return series
      .map((p, i) => (i * 100) / (series.length - 1) + ',' + y(p[field]))
      .join(' ');
  };
  const tickLabel = (i: number) => {
    if (!span && i) return '';
    const value = low + (span * i) / 4;
    return Math.abs(value) < 1000
      ? money(value, currency)
      : new Intl.NumberFormat('en-IN', {
          style: 'currency',
          currency,
          notation: 'compact',
          maximumFractionDigits: 1,
        }).format(value);
  };
  const point = hover !== null && series[hover];
  const tickCount = Math.min(series.length, 5);
  return (
    <section className="v-card v-revenue" aria-busy={busy}>
      <div className="v-row">
        <h2>Revenue overview</h2>
        <select
          aria-label="Revenue period"
          value={period}
          disabled={busy}
          onChange={(e) => select(e.target.value)}
        >
          {[7, 30, 90].map((n) => (
            <option key={n} value={n}>
              Last {n} days
            </option>
          ))}
          <option value="custom">Custom dates</option>
        </select>
      </div>
      {period === 'custom' && (
        <form onSubmit={range} className="v-range">
          <label>
            From
            <input
              type="date"
              name="from"
              defaultValue={chart.from}
              max={data.today}
              required
            />
          </label>
          <label>
            To
            <input
              type="date"
              name="to"
              defaultValue={chart.to}
              max={data.today}
              required
            />
          </label>
          <Button disabled={busy}>Apply</Button>
        </form>
      )}
      <Notice error={error} />
      <div className="v-legend">
        <span>
          <i className="v-dot" />
          Revenue
        </span>
        <span>
          <i className="v-dot amber" />
          Payments
        </span>
      </div>
      <div className="v-plot">
        {[4, 3, 2, 1, 0].map((i) => (
          <div className="v-gridline" key={i}>
            {tickLabel(i)}
            <i />
          </div>
        ))}
        {busy ? (
          <div className="v-empty" role="status">
            Loading chart…
          </div>
        ) : span === 0 ? (
          <div className="v-empty">
            <span className="v-icon">
              <ChartSpline />
            </span>
            <strong>No financial activity yet</strong>Charges and payments will
            appear here.
          </div>
        ) : (
          <div
            className="v-graph"
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              setHover(
                Math.round(
                  Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) *
                    (series.length - 1),
                ),
              );
            }}
            onPointerLeave={() => setHover(null)}
          >
            <svg
              aria-label="Daily revenue and payments"
              role="img"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              {(['payments', 'revenue'] as const).map((field) => (
                <polyline
                  key={field}
                  points={points(field)}
                  vectorEffect="non-scaling-stroke"
                  stroke={field === 'payments' ? '#e89c33' : '#00796b'}
                  fill="none"
                  strokeWidth="3"
                />
              ))}
            </svg>
            {point && (
              <div
                className="v-tip"
                style={{
                  left:
                    Math.min(
                      50,
                      Math.max(
                        0,
                        ((hover ?? 0) * 100) / Math.max(1, series.length - 1) -
                          15,
                      ),
                    ) + '%',
                }}
              >
                {dateLabel(point.day)}
                <br />
                Revenue {money(point.revenue, currency)}
                <br />
                Payments {money(point.payments, currency)}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="v-ticks">
        {Array.from({ length: tickCount }, (_, i) => (
          <span key={i}>
            {dateLabel(
              series[
                Math.round(
                  (i * (series.length - 1)) / Math.max(1, tickCount - 1),
                )
              ].day,
            )}
          </span>
        ))}
      </div>
      {span > 0 && (
        <details>
          <summary>Daily amounts</summary>
          <div className="max-h-40 overflow-auto">
            <table className="w-full text-right">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Revenue</th>
                  <th>Payments</th>
                </tr>
              </thead>
              <tbody>
                {series.map((p) => (
                  <tr key={p.day}>
                    <td>{p.day}</td>
                    <td>{money(p.revenue, currency)}</td>
                    <td>{money(p.payments, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}

export function Overview({
  data,
  go,
}: {
  data: Dashboard;
  go: (key: Section) => void;
}) {
  const {
    finance,
    customers,
    todayStats: stats,
    requests,
    policy,
    tenant,
  } = data;
  const { scheduled, completed, pending } = stats;
  const count = requests.joins + requests.quantity + requests.leave;
  const meals = [
    ['Breakfast', Sunrise, stats.breakfast, 'gold'],
    ['Lunch', Sun, stats.lunch, 'peach'],
    ['Dinner', Moon, stats.dinner, 'violet'],
  ] as const;
  const actions = [
    ['Subscriptions', 'subscriptions', CalendarRange],
    ['Meal plans', 'plans', ClipboardList],
    ['Daily menus', 'menus', Utensils],
    ['Meal requests', 'meal-requests', Inbox],
    ['Customers', 'customers', Users],
    ['Meal policies', 'settings', Settings2],
  ] as const;
  const subSummary = data.subscriptions;
  return (
    <div className="v-overview">
      <div className="v-metrics">
        <Metric
          name="Total revenue"
          value={money(finance.revenue, tenant.currency)}
          icon={ChartNoAxesCombined}
          tone="hero"
          hint="All-time charges"
        />
        <Metric
          name="Payments received"
          value={money(finance.received, tenant.currency)}
          icon={Wallet}
          tone="mint"
          hint="All-time receipts"
        />
        <Metric
          name="Outstanding balance"
          value={money(finance.outstanding, tenant.currency)}
          icon={HandCoins}
          tone="peach"
          hint="Pending collection"
        />
        <Metric
          name="Total customers"
          value={String(customers.total)}
          icon={Users}
          tone="violet"
          hint={
            customers.active +
            ' active · ' +
            customers.inactive +
            ' inactive · ' +
            customers.vacation +
            ' on vacation'
          }
        />
      </div>
      <CreditSummary prefix={vendorApi(data)} />
      <div className="v-middle">
        <Revenue key={JSON.stringify(data.chart)} data={data} />
        <section className="v-card v-today">
          <div className="v-row">
            <h2>Today’s deliveries</h2>
            <Truck className="text-primary" size={21} />
          </div>
          <div className="v-counts">
            {Object.entries({
              Scheduled: scheduled,
              Completed: completed,
              Pending: pending,
            }).map(([key, value]) => (
              <div key={key}>
                <strong>{value}</strong>
                {key}
              </div>
            ))}
          </div>
          <progress
            aria-label="Completed deliveries"
            value={completed}
            max={scheduled || 1}
          />
          <div className="v-row">
            <h3>Meal preparation</h3>
            <small>Portions</small>
          </div>
          {meals.map(([name, Icon, value, tone]) => (
            <div className={'v-meal ' + tone} key={name}>
              <span className="v-icon">
                <Icon size={17} />
              </span>
              {name}
              <strong>{value}</strong>
            </div>
          ))}
          {subSummary && (
            <div className="mt-4 pt-3 border-t border-[#eaf0ee] flex flex-wrap justify-between gap-2 text-xs text-[#546966]">
              <span>Skipped today: {subSummary.skippedToday}</span>
              <span>On leave today: {subSummary.onLeaveToday}</span>
            </div>
          )}
        </section>
      </div>
      {subSummary && (
        <div className="v-middle">
          <section className="v-card">
            <div className="v-row">
              <h2>Subscription overview</h2>
              <button className="v-link" onClick={() => go('subscriptions')}>
                Manage all <ArrowUpRight size={15} />
              </button>
            </div>
            <div className="v-counts mt-4">
              <div>
                <strong>{subSummary.active}</strong>
                Active
              </div>
              <div>
                <strong>{subSummary.paused}</strong>
                Paused
              </div>
              <div>
                <strong>{subSummary.expiring}</strong>
                Expiring soon
              </div>
              <div>
                <strong>{subSummary.expired}</strong>
                Expired
              </div>
            </div>
          </section>
          <section className="v-card">
            <div className="v-row">
              <h2>Upcoming renewals</h2>
              <CalendarClock size={18} className="text-primary" />
            </div>
            {!subSummary.upcomingRenewals.length ? (
              <p>No active subscriptions expiring in the reminder window.</p>
            ) : (
              <div className="space-y-2 mt-3">
                {subSummary.upcomingRenewals.map((r) => (
                  <Link prefetch={false}
                    key={r.id}
                    href={subUrl(data, r.id)}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#f6faf9] px-3 py-2 text-xs hover:bg-[#e8f5f1]"
                  >
                    <span className="min-w-0 truncate">
                      <strong>{r.customerName}</strong>
                      <small>
                        {r.planName ?? 'Custom plan'}
                        {r.remainingMeals !== null
                          ? ` · ${r.remainingMeals} left`
                          : ''}
                      </small>
                    </span>
                    <span className="font-bold text-primary shrink-0">
                      {r.effectiveEnd ? formatCalDay(r.effectiveEnd) : 'Soon'}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
      <div className="v-lower">
        <section className="v-card">
          <h2>Needs attention</h2>
          <div className="v-attention peach">
            <span className="v-icon">
              <CalendarClock size={18} />
            </span>
            <div>
              Expiring subscriptions
              <small>
                Next {policy.expiryNoticeDays}{' '}
                {policy.expiryNoticeDays === 1 ? 'day' : 'days'}
              </small>
            </div>
            <strong>{requests.expiring}</strong>
          </div>
          <div className="v-attention violet">
            <span className="v-icon">
              <Inbox size={18} />
            </span>
            <div>
              Pending requests
              <small>
                {count
                  ? requests.joins +
                    ' joins · ' +
                    requests.leave +
                    ' leave · ' +
                    requests.quantity +
                    ' quantity'
                  : 'No requests waiting'}
              </small>
            </div>
            <strong>{count}</strong>
          </div>
        </section>
        <section className="v-card">
          <div className="v-row">
            <h2>Recent activity</h2>
            <Activity size={18} className="text-primary" />
          </div>
          {data.activity.map((a, i) => (
            <div className="v-entry" key={i}>
              <span className="v-dot" />
              <div>
                {a.label}
                <small>{timestamp(a.at, tenant.timezone)}</small>
              </div>
            </div>
          ))}
        </section>
        <section className="v-card v-quick">
          <h2>Quick actions</h2>
          {actions.map(([name, key, Icon]) => (
            <button key={key} onClick={() => go(key)}>
              <Icon size={17} />
              {name}
              <ArrowUpRight size={15} className="ml-auto" />
            </button>
          ))}
        </section>
      </div>
    </div>
  );
}
