'use client';

import { AccountPanel } from '@/components/accounts';
import { useEffect, useState, type FormEvent } from 'react';
import {
  CalendarOff,
  CalendarRange,
  Plus,
  SkipForward,
  Utensils,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Notice } from '@/components/forms';
import { feedback, send } from '@/lib/request';
import type { Workspace } from '@/lib/session';
import {
  WEEKDAYS,
  formatWeekdays,
  minuteLabel,
  preferenceLabel,
  pricingLabel,
  type DailyMenuResponse,
  type HolidayItem,
  type LeaveRequestItem,
  type MealPreference,
  type WeeklyMenuResponse,
} from '@/components/vendor/subscriptions/types';
import type { Policy } from '@/components/vendor/types';

type CustomerOverview = {
  tenant: {
    id: string;
    businessName: string;
    timezone: string;
    currency: string;
  };
  today: string;
  policy: Policy;
  subscriptions: {
    creditTerms?: object;
    id: string;
    originalStart: string;
    originalEnd: string | null;
    effectiveEnd: string | null;
    status: string;
    pricing: 'PREPAID_UNITS' | 'FIXED_PERIOD' | 'PER_DELIVERY';
    billingFrequency: string;
    agreedPrice: string;
    mealPreference: MealPreference;
    customPreference: string | null;
    plan: { id: string; name: string; cadence: string } | null;
    subscriptionItems: {
      id: string;
      quantity: string;
      slotId: string;
      slot: { id: string; name: string; startMinute: number };
      schedules: { weekday: number }[];
    }[];
    mealBalance: {
      totalMeals: number | null;
      consumedMeals: number;
      remainingMeals: number | null;
    };
    daysRemaining: number | null;
  }[];
  upcomingOccurrences: {
    id: string;
    subscriptionId: string;
    serviceDate: string;
    plannedQuantity: string;
    status: string;
    slot: { id: string; name: string; startMinute: number };
  }[];
  leaveRequests: LeaveRequestItem[];
  extraMealRequests: {
    id: string;
    subscriptionId: string;
    serviceDate: string;
    slot: { id: string; name: string };
    originalQuantity: string;
    requestedQuantity: string;
    status: string;
    note: string | null;
  }[];
  holidays: HolidayItem[];
  dailyMenu: DailyMenuResponse;
  weeklyMenus: WeeklyMenuResponse;
};

function calDay(date?: string | null) {
  if (!date) return 'Ongoing';
  return new Date(date).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function cutoffSummary(policy: Policy) {
  if (policy.skipMode === 'DISABLED')
    return 'Self-service meal skipping is currently disabled by this kitchen.';
  if (policy.skipMode === 'BEFORE_SLOT')
    return `Skip up to ${policy.leadMinutes ?? 0} minutes before each meal slot.`;
  const min = policy.clockMinute ?? 0;
  const hh = String(Math.floor(min / 60)).padStart(2, '0');
  const mm = String(min % 60).padStart(2, '0');
  return `Default skip cutoff: ${hh}:${mm} (${policy.daysBefore ?? 0} day(s) prior).`;
}

export function CustomerPortal({
  vendors,
  request,
}: {
  vendors: Workspace[];
  request: (category: string, target: string) => void;
}) {
  const [replace, setReplace] = useState(false);
  const [selectedId, setSelectedId] = useState(vendors[0]?.id ?? '');
  const [overview, setOverview] = useState<CustomerOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [version, setVersion] = useState(0);

  const [activeSubId, setActiveSubId] = useState<string>('');
  const [actionMode, setActionMode] = useState<
    null | 'skip' | 'leave' | 'extra'
  >(null);
  const [menuTab, setMenuTab] = useState<'today' | 'weekly'>('today');
  const [busy, setBusy] = useState(false);

  // Form states
  const [skipFrom, setSkipFrom] = useState('');
  const [skipTo, setSkipTo] = useState('');
  const [skipSlotId, setSkipSlotId] = useState('');
  const [skipReason, setSkipReason] = useState('');

  const [leaveFrom, setLeaveFrom] = useState('');
  const [leaveTo, setLeaveTo] = useState('');
  const [leaveSlotId, setLeaveSlotId] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  const [extraDate, setExtraDate] = useState('');
  const [extraSlotId, setExtraSlotId] = useState('');
  const [extraQty, setExtraQty] = useState('1');
  const [extraNote, setExtraNote] = useState('');

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    send('customer/workspaces/' + selectedId + '/overview', {}, 'GET')
      .then((res: CustomerOverview) => {
        if (cancelled) return;
        setOverview(res);
        setSkipFrom((v) => v || res.today);
        setSkipTo((v) => v || res.today);
        setLeaveFrom((v) => v || res.today);
        setLeaveTo((v) => v || res.today);
        setExtraDate((v) => v || res.today);
      })
      .catch((e) => {
        if (!cancelled) setError(feedback(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, version]);

  if (!vendors.length) return null;

  async function submitAction(e: FormEvent) {
    e.preventDefault();
    if (!overview || !activeSubId || !actionMode) return;
    setBusy(true);
    setError('');
    setActionMsg('');
    const base =
      'customer/workspaces/' +
      overview.tenant.id +
      '/subscriptions/' +
      activeSubId;
    try {
      if (actionMode === 'skip') {
        const res = await send(base + '/skip', {
          fromDate: skipFrom,
          toDate: skipTo,
          slotId: skipSlotId || undefined,
          reason: skipReason.trim() || undefined,
        });
        setActionMsg(
          `Skipped ${res.skippedCount} meal(s).${
            res.extendedDays > 0
              ? ` Expiry extended by +${res.extendedDays} day(s).`
              : ''
          }`,
        );
      } else if (actionMode === 'leave') {
        const res = await send(base + '/leave-requests', {
          startsOn: leaveFrom,
          endsOn: leaveTo,
          slotId: leaveSlotId || null,
          reason: leaveReason.trim() || undefined,
        });
        setActionMsg(
          res.status === 'APPROVED'
            ? `Vacation approved automatically.${
                res.extensionDays > 0
                  ? ` Expiry extended by +${res.extensionDays} day(s).`
                  : ''
              }`
            : 'Vacation request sent to your kitchen for approval.',
        );
      } else if (actionMode === 'extra') {
        await send(base + '/extra-meals', {
          serviceDate: extraDate,
          slotId: extraSlotId,
          ...(replace
            ? { requestedQuantity: Number(extraQty) }
            : { extraQuantity: Number(extraQty) }),
          note: extraNote.trim() || undefined,
        });
        setActionMsg('Meal quantity sent for vendor approval.');
      }
      setActionMode(null);
      setVersion((v) => v + 1);
    } catch (err) {
      setError(feedback(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">
            Meal plans & self-service
          </h2>
          <p className="text-sm text-slate-600">
            Manage meal skips, vacations, extra meals, and daily menus.
          </p>
        </div>
        {vendors.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {vendors.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={selectedId === v.id}
                onClick={() => {
                  setSelectedId(v.id);
                  setActionMode(null);
                  setActionMsg('');
                }}
                className="rounded-full border border-teal-950/15 bg-white px-4 py-1.5 text-sm font-semibold aria-pressed:border-primary aria-pressed:bg-teal-50 aria-pressed:text-primary"
              >
                {v.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {actionMsg && (
        <p
          role="status"
          className="rounded-xl bg-teal-50 p-3 text-sm font-medium text-primary"
        >
          {actionMsg}
        </p>
      )}
      <Notice error={error} />

      {loading && !overview ? (
        <div className="rounded-2xl border border-teal-950/10 bg-white p-6 text-sm text-slate-500">
          Loading subscription details…
        </div>
      ) : (
        overview && (
          <div className="space-y-6">
            <section className="ops">
              <div className="op-box">
                <div className="op-bar">
                  <h2>Today & upcoming</h2>
                  <small>
                    {overview.today} · {overview.tenant.timezone}
                  </small>
                </div>
                {!overview.upcomingOccurrences.length && (
                  <p>No meals scheduled for the next two weeks.</p>
                )}
                {overview.upcomingOccurrences.slice(0, 6).map((x) => (
                  <div className="op-row" key={x.id}>
                    <span>
                      <b>
                        {x.slot.name} × {x.plannedQuantity}
                      </b>
                      <small>
                        {x.serviceDate === overview.today
                          ? 'Today'
                          : calDay(x.serviceDate)}{' '}
                        · {minuteLabel(x.slot.startMinute)}
                      </small>
                    </span>
                    {x.serviceDate === overview.today &&
                    x.status === 'SCHEDULED'
                      ? 'PENDING'
                      : x.status}
                  </div>
                ))}
                <details>
                  <summary className="text-primary cursor-pointer">
                    Meal and leave policies
                  </summary>
                  <p>{cutoffSummary(overview.policy)}</p>
                  {(
                    ['breakfastCutoff', 'lunchCutoff', 'dinnerCutoff'] as const
                  ).map((k) =>
                    overview.policy[k] != null ? (
                      <p key={k}>
                        {k.replace('Cutoff', '')} ·{' '}
                        {minuteLabel(overview.policy[k]!)}
                      </p>
                    ) : null,
                  )}
                  <p>
                    Leave · {overview.policy.leavePolicy} ·{' '}
                    {overview.policy.leaveNoticeHours ?? 0} hours notice ·{' '}
                    {overview.policy.maxLeaveDays
                      ? overview.policy.maxLeaveDays + ' days maximum'
                      : 'No day limit'}
                  </p>
                  <p>
                    Extension · {overview.policy.extensionRule}{' '}
                    {overview.policy.extensionLimitDays}
                  </p>
                </details>
              </div>
            </section>
            <div className="rounded-2xl border border-teal-950/10 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold">
                  Active & past subscriptions ({overview.tenant.businessName})
                </h3>
                <span className="text-xs font-medium text-slate-500">
                  {cutoffSummary(overview.policy)}
                </span>
              </div>

              {!overview.subscriptions.length ? (
                <p className="text-sm text-slate-600">
                  No subscriptions assigned by {overview.tenant.businessName}{' '}
                  yet.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {overview.subscriptions.map((sub) => (
                    <article
                      key={sub.id}
                      className="rounded-xl border border-teal-950/10 bg-[#fafcfb] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <strong className="text-base">
                            {sub.plan?.name ?? 'Meal subscription'}
                          </strong>
                          <p className="text-xs text-slate-600">
                            {pricingLabel(sub.pricing)} ·{' '}
                            {preferenceLabel(
                              sub.mealPreference,
                              sub.customPreference,
                            )}
                          </p>
                        </div>
                        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-primary">
                          {sub.status}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 space-y-1">
                        <div>
                          Validity: {calDay(sub.originalStart)} –{' '}
                          {calDay(sub.effectiveEnd || sub.originalEnd)}
                          {sub.effectiveEnd && (
                            <p>
                              Next term from{' '}
                              {calDay(
                                new Date(
                                  Date.parse(sub.effectiveEnd) + 86400000,
                                )
                                  .toISOString()
                                  .slice(0, 10),
                              )}
                            </p>
                          )}
                        </div>
                        {sub.subscriptionItems.map((it) => (
                          <div key={it.id}>
                            {it.slot.name} ({minuteLabel(it.slot.startMinute)}):{' '}
                            {Number(it.quantity)} meal(s) ·{' '}
                            {formatWeekdays(it.schedules.map((s) => s.weekday))}
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-3 font-semibold text-xs text-primary">
                        <button onClick={() => request('RENEW', sub.id)}>
                          Request renewal
                        </button>
                        {!['CANCELLED', 'EXPIRED'].includes(sub.status) && (
                          <>
                            <button
                              onClick={() => request('PREFERENCE', sub.id)}
                            >
                              Apply saved food preference
                            </button>
                            <button onClick={() => request('CANCEL', sub.id)}>
                              Request cancellation
                            </button>
                          </>
                        )}
                      </div>
                      {sub.creditTerms && (
                        <AccountPanel
                          customer
                          prefix={'customer/workspaces/' + selectedId + '/'}
                          id={sub.id}
                          refresh={() => setVersion((v) => v + 1)}
                        />
                      )}
                      {!sub.creditTerms &&
                        sub.mealBalance.totalMeals !== null && (
                          <div>
                            <div className="flex justify-between text-xs font-semibold mb-1">
                              <span>
                                {sub.mealBalance.remainingMeals} meals remaining
                              </span>
                              <span className="text-slate-500">
                                {sub.mealBalance.consumedMeals} /{' '}
                                {sub.mealBalance.totalMeals} used
                              </span>
                            </div>
                            <progress
                              className="w-full h-2 rounded"
                              max={sub.mealBalance.totalMeals}
                              value={sub.mealBalance.consumedMeals}
                            />
                          </div>
                        )}

                      {['ACTIVE', 'SCHEDULED'].includes(sub.status) &&
                        sub.subscriptionItems.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveSubId(sub.id);
                                setActionMode('skip');
                                setSkipSlotId('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-teal-950/15 bg-white px-3 py-1.5 text-xs font-semibold text-primary hover:bg-teal-50"
                            >
                              <SkipForward size={13} />
                              Skip meal
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveSubId(sub.id);
                                setActionMode('leave');
                                setLeaveSlotId('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-teal-950/15 bg-white px-3 py-1.5 text-xs font-semibold text-primary hover:bg-teal-50"
                            >
                              <CalendarRange size={13} />
                              Request vacation
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveSubId(sub.id);
                                setActionMode('extra');
                                setExtraSlotId(
                                  sub.subscriptionItems[0]?.slotId ?? '',
                                );
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-teal-950/15 bg-white px-3 py-1.5 text-xs font-semibold text-primary hover:bg-teal-50"
                            >
                              <Plus size={13} />
                              Extra meal
                            </button>
                          </div>
                        )}
                    </article>
                  ))}
                </div>
              )}

              {actionMode && activeSubId && (
                <form
                  onSubmit={submitAction}
                  className="mt-4 rounded-xl border border-primary/20 bg-teal-50/40 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <strong className="text-sm">
                      {actionMode === 'skip'
                        ? 'Skip meal(s)'
                        : actionMode === 'leave'
                          ? 'Request scheduled vacation'
                          : 'Request extra meal'}
                    </strong>
                    <button
                      type="button"
                      className="text-xs font-semibold text-slate-600"
                      onClick={() => setActionMode(null)}
                    >
                      Close
                    </button>
                  </div>
                  {(() => {
                    const sub = overview.subscriptions.find(
                      (s) => s.id === activeSubId,
                    );
                    if (!sub) return null;
                    if (actionMode === 'skip') {
                      return (
                        <div className="grid gap-3 sm:grid-cols-3">
                          <Field
                            label="From date"
                            name="custSkipFrom"
                            type="date"
                            min={overview.today}
                            value={skipFrom}
                            onChange={(e) => {
                              setSkipFrom(e.target.value);
                              if (skipTo < e.target.value)
                                setSkipTo(e.target.value);
                            }}
                          />
                          <Field
                            label="To date"
                            name="custSkipTo"
                            type="date"
                            min={skipFrom}
                            value={skipTo}
                            onChange={(e) => setSkipTo(e.target.value)}
                          />
                          <label className="block text-sm font-medium">
                            Meal slot
                            <select
                              className="mt-1.5 w-full rounded-xl border border-[#d4e0dc] bg-white px-3 py-2.5 text-sm"
                              value={skipSlotId}
                              onChange={(e) => setSkipSlotId(e.target.value)}
                            >
                              <option value="">All slots</option>
                              {sub.subscriptionItems.map((i) => (
                                <option key={i.slotId} value={i.slotId}>
                                  {i.slot.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div className="sm:col-span-3">
                            <Field
                              label="Reason (optional)"
                              name="custSkipReason"
                              required={false}
                              value={skipReason}
                              onChange={(e) => setSkipReason(e.target.value)}
                            />
                          </div>
                        </div>
                      );
                    }
                    if (actionMode === 'leave') {
                      return (
                        <div className="grid gap-3 sm:grid-cols-3">
                          <Field
                            label="Start date"
                            name="custLeaveFrom"
                            type="date"
                            min={overview.today}
                            value={leaveFrom}
                            onChange={(e) => setLeaveFrom(e.target.value)}
                          />
                          <Field
                            label="End date"
                            name="custLeaveTo"
                            type="date"
                            min={leaveFrom}
                            value={leaveTo}
                            onChange={(e) => setLeaveTo(e.target.value)}
                          />
                          <label className="block text-sm font-medium">
                            Scope
                            <select
                              className="mt-1.5 w-full rounded-xl border border-[#d4e0dc] bg-white px-3 py-2.5 text-sm"
                              value={leaveSlotId}
                              onChange={(e) => setLeaveSlotId(e.target.value)}
                            >
                              <option value="">All meals</option>
                              {sub.subscriptionItems.map((i) => (
                                <option key={i.slotId} value={i.slotId}>
                                  {i.slot.name} only
                                </option>
                              ))}
                            </select>
                          </label>
                          <div className="sm:col-span-3">
                            <Field
                              label="Reason (optional)"
                              name="custLeaveReason"
                              required={false}
                              value={leaveReason}
                              onChange={(e) => setLeaveReason(e.target.value)}
                            />
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <Field
                          label="Delivery date"
                          name="custExtraDate"
                          type="date"
                          min={overview.today}
                          value={extraDate}
                          onChange={(e) => setExtraDate(e.target.value)}
                        />
                        <label className="block text-sm font-medium">
                          Meal slot
                          <select
                            className="mt-1.5 w-full rounded-xl border border-[#d4e0dc] bg-white px-3 py-2.5 text-sm"
                            value={extraSlotId}
                            onChange={(e) => setExtraSlotId(e.target.value)}
                          >
                            {sub.subscriptionItems.map((i) => (
                              <option key={i.slotId} value={i.slotId}>
                                {i.slot.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="text-sm flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={replace}
                            onChange={(e) => setReplace(e.target.checked)}
                          />
                          Set new total quantity instead
                        </label>
                        <Field
                          label={
                            replace ? 'New total quantity' : 'Extra meals (+)'
                          }
                          name="custExtraQty"
                          type="number"
                          min={1}
                          step={1}
                          value={extraQty}
                          onChange={(e) => setExtraQty(e.target.value)}
                        />
                        <div className="sm:col-span-3">
                          <Field
                            label="Note (optional)"
                            name="custExtraNote"
                            required={false}
                            value={extraNote}
                            onChange={(e) => setExtraNote(e.target.value)}
                          />
                        </div>
                      </div>
                    );
                  })()}
                  <Button type="submit" disabled={busy}>
                    {busy ? 'Submitting…' : 'Submit request'}
                  </Button>
                </form>
              )}
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <section className="rounded-2xl border border-teal-950/10 bg-white p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-lg font-semibold">
                    <Utensils size={18} className="text-primary" />
                    Kitchen menu
                  </h3>
                  <div className="flex gap-1.5">
                    {(['today', 'weekly'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={menuTab === t}
                        onClick={() => setMenuTab(t)}
                        className="rounded-full border border-teal-950/15 px-3 py-1 text-xs font-semibold aria-pressed:bg-primary aria-pressed:text-white"
                      >
                        {t === 'today' ? 'Today' : 'Weekly'}
                      </button>
                    ))}
                  </div>
                </div>

                {menuTab === 'today' ? (
                  <div className="space-y-3">
                    {overview.dailyMenu.slots.map((slot) => (
                      <div
                        key={slot.slot.name}
                        className="rounded-xl border border-slate-100 p-3"
                      >
                        <div className="flex justify-between text-xs font-semibold text-primary">
                          <span>
                            {slot.slot.name} (
                            {minuteLabel(slot.slot.startMinute)})
                          </span>
                          <span>{slot.name ?? 'Menu not published'}</span>
                        </div>
                        {slot.items.length > 0 && (
                          <ul className="mt-2 space-y-1 text-sm">
                            {slot.items.map((item, i) => (
                              <li
                                key={i}
                                className="flex items-center justify-between gap-2"
                              >
                                <span>{item.name}</span>
                                <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-primary">
                                  {preferenceLabel(
                                    item.preference,
                                    item.customLabel,
                                  )}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-auto">
                    {!overview.weeklyMenus.templates.length ? (
                      <p className="text-sm text-slate-600">
                        Weekly menu templates are not published yet.
                      </p>
                    ) : (
                      overview.weeklyMenus.templates.map((t) => (
                        <div
                          key={t.id}
                          className="rounded-xl border border-slate-100 p-3 text-sm"
                        >
                          <div className="text-xs font-semibold text-primary">
                            {WEEKDAYS.find((w) => w.id === t.weekday)?.label} ·{' '}
                            {t.slot.name}
                          </div>
                          <div className="font-medium">{t.name}</div>
                          <div className="text-xs text-slate-600">
                            {t.items.map((i) => i.name).join(', ')}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-teal-950/10 bg-white p-6 space-y-4">
                <h3 className="flex items-center gap-2 text-lg font-semibold">
                  <CalendarOff size={18} className="text-primary" />
                  Requests & holidays
                </h3>
                {overview.holidays.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Upcoming kitchen holidays
                    </p>
                    {overview.holidays.map((h) => (
                      <div
                        key={h.id}
                        className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900"
                      >
                        <strong>{h.name}</strong> · {calDay(h.holidayDate)} (
                        {h.slot ? h.slot.name : 'All meals'})
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  {overview.leaveRequests.map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs"
                    >
                      <div>
                        <strong>
                          Leave: {calDay(l.startsOn)} – {calDay(l.endsOn)}
                        </strong>
                        <div className="text-slate-500">
                          {l.slot ? l.slot.name : 'All meals'}
                          {l.extensionDays > 0
                            ? ` · +${l.extensionDays}d extended`
                            : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 font-semibold text-primary">
                          {l.status}
                        </span>
                        {l.status === 'PENDING' && (
                          <button
                            type="button"
                            className="text-red-700 font-semibold"
                            onClick={async () => {
                              await send(
                                'customer/workspaces/' +
                                  overview.tenant.id +
                                  '/leave-requests/' +
                                  l.id +
                                  '/cancel',
                                {},
                                'PATCH',
                              );
                              setVersion((v) => v + 1);
                            }}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {overview.extraMealRequests.map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs"
                    >
                      <div>
                        <strong>
                          Extra {q.slot.name} on {calDay(q.serviceDate)}
                        </strong>
                        <div className="text-slate-500">
                          {Number(q.originalQuantity)} →{' '}
                          {Number(q.requestedQuantity)} meals
                        </div>
                      </div>
                      <span className="rounded-full bg-teal-50 px-2 py-0.5 font-semibold text-primary">
                        {q.status}
                      </span>
                    </div>
                  ))}
                  {!overview.leaveRequests.length &&
                    !overview.extraMealRequests.length &&
                    !overview.holidays.length && (
                      <p className="text-sm text-slate-600">
                        No leave requests, extra meal requests, or holidays yet.
                      </p>
                    )}
                </div>
              </section>
            </div>
          </div>
        )
      )}
    </section>
  );
}
