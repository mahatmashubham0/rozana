import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  History,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Utensils,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/forms';
import { send, feedback } from '@/lib/request';
import { vendorApi } from '../types';
import {
  formatWeekdays,
  pricingLabel,
  subUrl,
  type Subscription,
} from '../subscriptions/types';
import { Avatar, Badge, Pagination, Resource } from './shared';
import {
  day,
  money,
  url,
  type Page,
  type Profile,
  type RecordRow,
  type WorkspaceProps,
} from './types';

function Records({ data, id }: WorkspaceProps & { id: string }) {
  const [tab, setTab] = useState('payments'),
    [page, setPage] = useState(1);
  const currency = (n: string) => money(n, data.tenant.currency);
  return (
    <section className="v-card crm-history">
      <div className="crm-tabs">
        {['payments', 'subscriptions', 'deliveries'].map((type) => (
          <button
            aria-pressed={tab === type}
            key={type}
            onClick={() => {
              setTab(type);
              setPage(1);
            }}
          >
            {type[0].toUpperCase() + type.slice(1)}
          </button>
        ))}
      </div>
      <Resource<Page<RecordRow>>
        path={
          vendorApi(data) +
          'customers/' +
          id +
          '/history?type=' +
          tab +
          '&page=' +
          page
        }
      >
        {(result) => (
          <>
            {!result.total && (
              <div className="v-empty">
                <History size={20} />
                <strong>No {tab} recorded</strong>
                {tab === 'deliveries'
                  ? 'Imported meal usage appears in the opening plan.'
                  : 'This history will appear when records are available.'}
              </div>
            )}
            {result.items.map((r) => (
              <div className="crm-history-item" key={r.id}>
                {tab === 'payments' ? (
                  <>
                    <div>
                      <strong>
                        {r.source === 'ADVANCE'
                          ? 'Imported advance'
                          : r.source === 'HISTORICAL'
                            ? 'Previous payment'
                            : r.method}
                      </strong>
                      <small>
                        {r.paidOn ? day(r.paidOn) : 'Imported without a date'}
                        {r.reference && ' · ' + r.reference}
                      </small>
                      {r.refunds?.map((f, i) => (
                        <small key={i}>
                          Refunded {currency(f.amount)} · {f.reason}
                        </small>
                      ))}
                    </div>
                    <b>{currency(r.amount)}</b>
                  </>
                ) : tab === 'subscriptions' ? (
                  <>
                    <div>
                      <strong>
                        {r.openingUsage
                          ? 'Imported plan'
                          : r.pricing.replaceAll('_', ' ')}
                        {r.includedUnits && ' · ' + r.includedUnits + ' meals'}
                      </strong>
                      <small>
                        {day(r.originalStart)} –{' '}
                        {day(r.effectiveEnd || r.originalEnd)} ·{' '}
                        {r.status.toLowerCase()}
                      </small>
                    </div>
                    <b>{currency(r.agreedPrice)}</b>
                  </>
                ) : (
                  <>
                    <div>
                      <strong>
                        {r.description} · {r.quantity} × {currency(r.unitRate)}
                      </strong>
                      <small>
                        {day(r.serviceDate)}
                        {r.source === 'HISTORICAL' && ' · Imported'}
                      </small>
                    </div>
                    <b>{r.delivered ? 'Delivered' : 'Missed'}</b>
                  </>
                )}
              </div>
            ))}
            {result.total > result.limit && (
              <Pagination go={setPage} result={result} />
            )}
          </>
        )}
      </Resource>
    </section>
  );
}
export function CustomerProfile({
  data,
  profile,
  refresh,
}: WorkspaceProps & { profile: Profile; refresh: () => void }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const {
    id,
    archivedAt,
    openingPlan: plan,
    openingBalance: balance,
    finance,
  } = profile;
  const currency = (amount: string | number) =>
    money(amount, data.tenant.currency);
  async function archive() {
    setBusy(true);
    setError('');
    try {
      await send(
        vendorApi(data) +
          'customers/' +
          id +
          (archivedAt ? '/restore' : '/archive'),
        {},
        'PATCH',
      );
      setConfirm(false);
      refresh();
      startTransition(() => router.refresh());
    } catch (e) {
      setError(feedback(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="crm">
      <Link prefetch={false} className="v-link" href={url(data)}>
        <ArrowLeft size={16} />
        All customers
      </Link>
      <div className="crm-profile">
        <section className="v-card crm-contact">
          <Avatar name={profile.name} />
          <h2>{profile.name}</h2>
          <Badge customer={profile} />
          <div className="crm-contact-details">
            <span>
              <Phone />
              {profile.phone || 'No phone'}
            </span>
            <span>
              <Mail />
              {profile.email || 'No email'}
            </span>
            <span>
              <MapPin />
              {[profile.address, profile.area].filter(Boolean).join(', ') ||
                'No address'}
            </span>
          </div>
          <dl>
            <div>
              <dt>Joined</dt>
              <dd>{day(profile.serviceStart ?? profile.liveFrom)}</dd>
            </div>
            <div>
              <dt>Rate per meal</dt>
              <dd>
                {profile.unitRate ? currency(profile.unitRate) : 'Not set'}
              </dd>
            </div>
            <div>
              <dt>Default quantity</dt>
              <dd>{profile.defaultQuantity}</dd>
            </div>
          </dl>
          <p className="crm-link-state">
            {profile.customerLink?.status === 'ACTIVE' ? (
              <>
                <CheckCircle2 size={15} />
                Connected · {profile.customerLink.user?.email}
              </>
            ) : (
              'No connected account'
            )}
          </p>
          {profile.notes && <p className="crm-notes">{profile.notes}</p>}
          {!archivedAt && (
            <Button asChild className="w-full mt-5" variant="outline">
              <Link prefetch={false} href={url(data, id, 'edit')}>
                <Pencil size={16} />
                Edit customer
              </Link>
            </Button>
          )}
          {!confirm ? (
            <button className="crm-archive" onClick={() => setConfirm(true)}>
              {archivedAt ? (
                <>
                  <ArchiveRestore size={16} />
                  Restore customer
                </>
              ) : (
                <>
                  <Archive size={16} />
                  Archive customer
                </>
              )}
            </button>
          ) : (
            <div className="crm-confirm">
              <p>
                {archivedAt
                  ? 'Restore this profile? Reconnecting a login needs a fresh request.'
                  : 'Archive this profile and disconnect its login? All history and balances will be preserved.'}
              </p>
              <div>
                <button onClick={() => setConfirm(false)} disabled={busy}>
                  Cancel
                </button>
                <button
                  className="v-link"
                  disabled={busy || pending}
                  onClick={archive}
                >
                  {busy
                    ? 'Saving…'
                    : archivedAt
                      ? 'Confirm restore'
                      : 'Confirm archive'}
                </button>
              </div>
            </div>
          )}
          <Notice error={error} />
        </section>
        <div className="crm-records">
          <section className="v-card crm-balance">
            <div>
              <small>Pending dues</small>
              <strong>{currency(finance.outstanding)}</strong>
            </div>
            <div>
              <small>Advance credit</small>
              <strong>{currency(finance.credit)}</strong>
            </div>
            <div>
              <small>Opening balance</small>
              <strong>{currency(balance?.netAmount ?? 0)}</strong>
            </div>
          </section>
          {plan && (
            <section className="v-card crm-plan">
              <h2>
                <Utensils size={18} />
                Opening plan
              </h2>
              <p>
                {day(plan.originalStart)} – {day(plan.originalEnd)} ·{' '}
                {currency(plan.agreedPrice)}
              </p>
              <div className="crm-progress">
                <div>
                  <strong>{plan.remainingUnits} meals remaining</strong>
                  <span>
                    {plan.openingUsage.consumedUnits} of{' '}
                    {plan.openingUsage.totalUnits} consumed
                  </span>
                </div>
                <progress
                  aria-label="Meals consumed at import"
                  max={Number(plan.openingUsage.totalUnits)}
                  value={Number(plan.openingUsage.consumedUnits)}
                />
              </div>
                <small>
                Usage at import · {day(profile.liveFrom)}
                {Number(balance?.priorBalance) !== 0 && balance
                  ? ' · Earlier balance ' + currency(balance.priorBalance)
                  : ''}
              </small>
            </section>
          )}
          <section className="v-card space-y-3">
            <div className="v-row">
              <h2>
                <Utensils size={18} />
                Subscriptions
              </h2>
              {!archivedAt && (
                <Link prefetch={false}
                  href={
                    subUrl(data, undefined, 'new') + '&customer=' + id
                  }
                  className="v-link"
                >
                  <CalendarPlus size={15} />
                  Assign plan
                </Link>
              )}
            </div>
            <Resource<{ items: Subscription[]; total: number }>
              path={vendorApi(data) + 'customers/' + id + '/subscriptions'}
            >
              {(res) =>
                !res.items.length ? (
                  <p>No subscriptions assigned yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {res.items.map((s) => (
                      <Link prefetch={false}
                        key={s.id}
                        href={subUrl(data, s.id)}
                        className="block rounded-xl border border-[#e2e9e7] bg-[#f8fbfa] p-3 hover:border-primary"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <strong>
                            {s.plan?.name ??
                              (s.isMigrated
                                ? 'Imported opening plan'
                                : 'Custom subscription')}
                          </strong>
                          <span className="sub-chip">{s.status}</span>
                        </div>
                        <small>
                          {pricingLabel(s.pricing)} · {day(s.originalStart)} –{' '}
                          {s.effectiveEnd ? day(s.effectiveEnd) : 'Ongoing'} ·{' '}
                          {currency(s.agreedPrice)}
                          {s.mealBalance.totalMeals !== null
                            ? ` · ${s.mealBalance.remainingMeals}/${s.mealBalance.totalMeals} meals left`
                            : ''}
                        </small>
                        {s.subscriptionItems.length > 0 && (
                          <small>
                            {s.subscriptionItems
                              .map(
                                (it) =>
                                  `${it.slot.name} (${formatWeekdays(
                                    it.schedules.map((sc) => sc.weekday),
                                  )})`,
                              )
                              .join(' · ')}
                          </small>
                        )}
                      </Link>
                    ))}
                  </div>
                )
              }
            </Resource>
          </section>
          <Records id={id} data={data} />
        </div>
      </div>
    </div>
  );
}
