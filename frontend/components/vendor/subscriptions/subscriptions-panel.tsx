import { AccountPanel } from '@/components/accounts';
import Link from 'next/link';
import { useEffect, useState, useTransition, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  CalendarRange,
  Check,
  History,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  SkipForward,
  SlidersHorizontal,
  Utensils,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Notice } from '@/components/forms';
import { feedback, send } from '@/lib/request';
import { vendorApi, type Dashboard } from '../types';
import { Pagination, Resource } from '../customers/shared';
import {
  day,
  money,
  url as customerUrl,
  type Customer,
  type Page,
} from '../customers/types';
import {
  WEEKDAYS,
  formatWeekdays,
  minuteLabel,
  preferenceLabel,
  pricingLabel,
  subUrl,
  type BillingFreq,
  type CatalogData,
  type MealPreference,
  type Plan,
  type PricingModel,
  type Subscription,
  type SubscriptionDetail,
} from './types';

function statusChipClass(status: string, isExpiring = false) {
  if (isExpiring) return 'sub-chip amber';
  if (status === 'ACTIVE') return 'sub-chip';
  if (status === 'PAUSED') return 'sub-chip amber';
  if (status === 'SCHEDULED') return 'sub-chip violet';
  if (status === 'EXPIRED' || status === 'CANCELLED') return 'sub-chip red';
  return 'sub-chip muted';
}

type ItemDraft = {
  serviceId?: string;
  credits?: number;
  enabled: boolean;
  slotId?: string;
  slotName: string;
  quantity: string;
  unitRate: string;
  weekdays: number[];
};

const DEFAULT_SLOT_PRESETS = ['Breakfast', 'Lunch', 'Dinner'];

function AssignSubscriptionForm({
  data,
  customers,
  plans,
  catalog,
  presetCustomerId,
  presetPlanId,
}: {
  data: Dashboard;
  customers: Customer[];
  plans: Plan[];
  catalog: CatalogData;
  presetCustomerId?: string;
  presetPlanId?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const initialPlan =
    plans.find((p) => p.id === presetPlanId) ?? plans[0] ?? null;
  const [customerId, setCustomerId] = useState(
    presetCustomerId ?? customers[0]?.id ?? '',
  );
  const [planId, setPlanId] = useState<string>(initialPlan?.id ?? '');
  const [startDate, setStartDate] = useState(data.today);
  const [validityDays, setValidityDays] = useState(
    initialPlan?.validityDays ? String(initialPlan.validityDays) : '30',
  );
  const [endDate, setEndDate] = useState('');
  const [pricing, setPricing] = useState<PricingModel>(
    initialPlan?.pricing ?? 'PREPAID_UNITS',
  );
  const [billingFrequency, setBillingFrequency] = useState<BillingFreq>(
    initialPlan?.billingFrequency ?? 'MONTHLY',
  );
  const [agreedPrice, setAgreedPrice] = useState(
    initialPlan ? String(Number(initialPlan.price)) : '3000',
  );
  const [includedUnits, setIncludedUnits] = useState(
    initialPlan?.includedUnits
      ? String(Number(initialPlan.includedUnits))
      : '30',
  );
  const [mealPreference, setMealPreference] = useState<MealPreference>(
    initialPlan?.mealPreference ?? 'VEG',
  );
  const [customPreference, setCustomPreference] = useState(
    initialPlan?.customPreference ?? '',
  );
  const [activateImmediately, setActivateImmediately] = useState(true);
  const [notes, setNotes] = useState('');

  const slotDefs = catalog.slots.length
    ? catalog.slots.map((s) => ({ id: s.id, name: s.name }))
    : DEFAULT_SLOT_PRESETS.map((name) => ({ id: undefined, name }));

  function buildDrafts(plan: Plan | null): ItemDraft[] {
    const days = plan?.deliveryDays?.length
      ? plan.deliveryDays
      : [1, 2, 3, 4, 5, 6, 7];
    return slotDefs.map((s) => {
      const pi = plan?.planItems.find(
        (item) =>
          (s.id && item.slotId === s.id) ||
          item.slot.name.toLowerCase() === s.name.toLowerCase(),
      );
      return {
        enabled: pi ? true : !plan && s.name === 'Lunch',
        slotId: s.id,
        slotName: s.name,
        serviceId: plan?.planItems[0]?.serviceId,
        credits: pi?.credits ? Number(pi.credits) : undefined,
        quantity: pi ? String(Number(pi.quantity)) : '1',
        unitRate: pi ? String(Number(pi.unitRate)) : '100',
        weekdays: [...days],
      };
    });
  }

  const [items, setItems] = useState<ItemDraft[]>(() =>
    buildDrafts(initialPlan),
  );

  function applyPlan(nextPlanId: string) {
    setPlanId(nextPlanId);
    const found = plans.find((p) => p.id === nextPlanId) ?? null;
    if (found) {
      setPricing(found.pricing);
      setBillingFrequency(found.billingFrequency);
      setAgreedPrice(String(Number(found.price)));
      setIncludedUnits(
        found.includedUnits ? String(Number(found.includedUnits)) : '30',
      );
      setValidityDays(found.validityDays ? String(found.validityDays) : '');
      setMealPreference(found.mealPreference);
      setCustomPreference(found.customPreference ?? '');
      setItems(buildDrafts(found));
    }
  }

  function toggleWeekday(idx: number, wd: number) {
    setItems((rows) =>
      rows.map((row, i) => {
        if (i !== idx) return row;
        const next = row.weekdays.includes(wd)
          ? row.weekdays.length > 1
            ? row.weekdays.filter((d) => d !== wd)
            : row.weekdays
          : [...row.weekdays, wd].sort((a, b) => a - b);
        return { ...row, weekdays: next };
      }),
    );
  }

  const automatic = plans.find((p) => p.id === planId)?.automaticUnits;
  async function submit(e: FormEvent) {
    e.preventDefault();
    const chosen = items.filter((i) => i.enabled);
    if (!customerId) {
      setError('Select a customer first.');
      return;
    }
    if (!chosen.length) {
      setError('Enable at least one meal slot.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await send(vendorApi(data) + 'subscriptions', {
        customerId,
        planId: planId || null,
        startDate,
        endDate: endDate || null,
        validityDays: !endDate && validityDays ? Number(validityDays) : null,
        pricing,
        billingFrequency,
        agreedPrice: Number(agreedPrice),
        includedUnits:
          pricing === 'PREPAID_UNITS' && !automatic
            ? Number(includedUnits)
            : null,
        mealPreference,
        customPreference:
          mealPreference === 'CUSTOM' ? customPreference.trim() : null,
        notes: notes.trim() || null,
        activateImmediately,
        businessTypeCode: 'TIFFIN',
        items: chosen.map((c) => ({
          slotId: c.slotId,
          serviceId: c.serviceId,
          credits: c.credits,
          slotName: c.slotName,
          quantity: Number(c.quantity),
          unitRate: Number(c.unitRate),
          weekdays: c.weekdays,
        })),
      });
      startTransition(() => {
        router.replace(subUrl(data, res.id));
        router.refresh();
      });
    } catch (err) {
      setError(feedback(err));
    } finally {
      setBusy(false);
    }
  }

  if (!customers.length) {
    return (
      <div className="v-card v-empty">
        <strong>No customers yet</strong>
        Add a customer before assigning a subscription.
        <Link prefetch={false}
          className="v-link mt-2"
          href={customerUrl(data, undefined, 'new')}
        >
          Add customer
        </Link>
      </div>
    );
  }

  return (
    <form className="crm crm-editor" onSubmit={submit}>
      <Link prefetch={false} className="v-link" href={subUrl(data)}>
        <ArrowLeft size={16} />
        All subscriptions
      </Link>
      <fieldset disabled={busy || pending} className="space-y-5">
        <section className="v-card v-group">
          <h2>
            <CalendarPlus size={19} />
            Assign subscription
          </h2>
          <div>
            <label>
              Customer
              <select
                aria-label="Customer"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Plan template (optional)
              <select
                aria-label="Plan template"
                value={planId}
                onChange={(e) => applyPlan(e.target.value)}
              >
                <option value="">Custom subscription (no template)</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · ₹{Number(p.price)}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Start date"
              name="startDate"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <Field
              label="Validity (days, auto-calculates expiry)"
              name="validityDays"
              type="number"
              required={false}
              min={1}
              max={3650}
              value={validityDays}
              onChange={(e) => setValidityDays(e.target.value)}
              placeholder="e.g. 30"
            />
            <Field
              label="Explicit expiry date (optional override)"
              name="endDate"
              type="date"
              required={false}
              min={startDate}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
            <label>
              Pricing model
              <select
                aria-label="Subscription pricing model"
                value={pricing}
                onChange={(e) => setPricing(e.target.value as PricingModel)}
              >
                <option value="PREPAID_UNITS">Prepaid quantity</option>
                <option value="FIXED_PERIOD">Fixed-price period</option>
                <option value="PER_DELIVERY">Pay per delivery</option>
              </select>
            </label>
            <label>
              Billing frequency
              <select
                aria-label="Subscription billing frequency"
                value={billingFrequency}
                onChange={(e) =>
                  setBillingFrequency(e.target.value as BillingFreq)
                }
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="ONE_TIME">One-time / Prepaid</option>
              </select>
            </label>
            <Field
              label="Agreed contract price (₹)"
              name="agreedPrice"
              type="number"
              min="0"
              step=".01"
              value={agreedPrice}
              onChange={(e) => setAgreedPrice(e.target.value)}
            />
            {pricing === 'PREPAID_UNITS' && (
              <Field
                label={
                  automatic
                    ? 'Estimated credits · auto'
                    : 'Total included meal credits'
                }
                readOnly={automatic}
                name="includedUnits"
                type="number"
                min={1}
                step={1}
                value={includedUnits}
                onChange={(e) => setIncludedUnits(e.target.value)}
              />
            )}
            <label>
              Meal preference
              <select
                aria-label="Subscription meal preference"
                value={mealPreference}
                onChange={(e) =>
                  setMealPreference(e.target.value as MealPreference)
                }
              >
                <option value="VEG">Vegetarian</option>
                <option value="NON_VEG">Non-Vegetarian</option>
                <option value="CUSTOM">Custom</option>
              </select>
            </label>
            {mealPreference === 'CUSTOM' && (
              <Field
                label="Custom preference label"
                name="customPreference"
                value={customPreference}
                onChange={(e) => setCustomPreference(e.target.value)}
                maxLength={60}
              />
            )}
            <label className="v-full flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={activateImmediately}
                onChange={(e) => setActivateImmediately(e.target.checked)}
              />
              Activate immediately when start date is today (uncheck to save as
              Scheduled)
            </label>
            <label className="v-full">
              Notes (optional)
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Special tiffin notes or delivery preferences"
              />
            </label>
          </div>
        </section>

        <section className="v-card v-group">
          <h2>
            <Utensils size={19} />
            Meal slots & delivery schedule
          </h2>
          <div className="v-full space-y-3">
            {items.map((item, idx) => (
              <div
                key={item.slotName}
                className="rounded-xl border border-[#e2e9e7] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center gap-3 justify-between">
                  <button
                    type="button"
                    aria-pressed={item.enabled}
                    className="sub-pill"
                    onClick={() =>
                      setItems((rows) =>
                        rows.map((r, i) =>
                          i === idx ? { ...r, enabled: !r.enabled } : r,
                        ),
                      )
                    }
                  >
                    {item.enabled && <Check size={13} />}
                    {item.slotName}
                  </button>
                  {item.enabled && (
                    <div className="flex flex-wrap gap-3">
                      <label className="text-xs font-semibold">
                        Qty
                        <input
                          aria-label={item.slotName + ' qty'}
                          type="number"
                          min={1}
                          step={1}
                          className="sub-input mt-1 w-20"
                          value={item.quantity}
                          onChange={(e) =>
                            setItems((rows) =>
                              rows.map((r, i) =>
                                i === idx
                                  ? { ...r, quantity: e.target.value }
                                  : r,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="text-xs font-semibold">
                        Rate (₹)
                        <input
                          aria-label={item.slotName + ' unitRate'}
                          type="number"
                          min={0}
                          step=".01"
                          className="sub-input mt-1 w-24"
                          value={item.unitRate}
                          onChange={(e) =>
                            setItems((rows) =>
                              rows.map((r, i) =>
                                i === idx
                                  ? { ...r, unitRate: e.target.value }
                                  : r,
                              ),
                            )
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
                {item.enabled && (
                  <div className="sub-days">
                    {WEEKDAYS.map((wd) => (
                      <button
                        key={wd.id}
                        type="button"
                        className="sub-day"
                        aria-pressed={item.weekdays.includes(wd.id)}
                        onClick={() => toggleWeekday(idx, wd.id)}
                      >
                        {wd.short}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </fieldset>
      <div className="crm-save">
        <Notice error={error} />
        <Link prefetch={false} href={subUrl(data)}>Cancel</Link>
        <Button type="submit" disabled={busy || pending}>
          {busy ? 'Assigning…' : 'Assign subscription'}
        </Button>
      </div>
    </form>
  );
}

function SubscriptionDetailView({
  data,
  sub,
  catalog,
  refresh,
}: {
  data: Dashboard;
  sub: SubscriptionDetail;
  catalog: CatalogData;
  refresh: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [action, setAction] = useState<
    | null
    | 'skip'
    | 'leave'
    | 'extra'
    | 'extend'
    | 'renew'
    | 'schedule'
    | 'cancel'
  >(null);
  const [tab, setTab] = useState<'schedule' | 'requests' | 'events'>(
    'schedule',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  // Skip state
  const [skipFrom, setSkipFrom] = useState(data.today);
  const [skipTo, setSkipTo] = useState(data.today);
  const [skipSlotId, setSkipSlotId] = useState('');
  const [skipReason, setSkipReason] = useState('');
  const [bypassCutoff, setBypassCutoff] = useState(false);

  // Leave state
  const [leaveFrom, setLeaveFrom] = useState(data.today);
  const [leaveTo, setLeaveTo] = useState(data.today);
  const [leaveSlotId, setLeaveSlotId] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  // Extra meal state
  const [extraDate, setExtraDate] = useState(data.today);
  const [extraSlotId, setExtraSlotId] = useState(
    sub.subscriptionItems[0]?.slotId ?? '',
  );
  const [extraQty, setExtraQty] = useState('1');
  const [extraNote, setExtraNote] = useState('');

  // Extend / Renew / Schedule state
  const [extendDays, setExtendDays] = useState('3');
  const [extendReason, setExtendReason] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [renewPrice, setRenewPrice] = useState(String(Number(sub.agreedPrice)));
  const [renewUnits, setRenewUnits] = useState(
    sub.includedUnits ? String(Number(sub.includedUnits)) : '30',
  );
  const [renewValidity, setRenewValidity] = useState('30');

  const slotPresets = catalog.slots.length
    ? catalog.slots.map((s) => ({ id: s.id, name: s.name }))
    : DEFAULT_SLOT_PRESETS.map((name) => ({ id: undefined, name }));

  const [schedDrafts, setSchedDrafts] = useState<ItemDraft[]>(() =>
    slotPresets.map((s) => {
      const existing = sub.subscriptionItems.find(
        (i) =>
          (s.id && i.slotId === s.id) ||
          i.slot.name.toLowerCase() === s.name.toLowerCase(),
      );
      return {
        enabled:
          Boolean(existing) ||
          (!sub.subscriptionItems.length && s.name === 'Lunch'),
        slotId: s.id,
        slotName: s.name,
        quantity: existing ? String(Number(existing.quantity)) : '1',
        unitRate: existing ? String(Number(existing.unitRate)) : '100',
        weekdays: existing
          ? existing.schedules.map((sc) => sc.weekday)
          : [1, 2, 3, 4, 5, 6, 7],
      };
    }),
  );

  const currency = (v: string | number) => money(v, data.tenant.currency);
  const basePath = vendorApi(data) + 'subscriptions/' + sub.id;

  async function runAction(
    path: string,
    body: object,
    successText: string,
    method: 'POST' | 'PUT' = 'POST',
  ) {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const res = await send(basePath + path, body, method);
      setMsg(successText);
      setAction(null);
      if (path === '/renew' && res?.id) {
        startTransition(() => {
          router.replace(subUrl(data, res.id));
          router.refresh();
        });
      } else {
        refresh();
        startTransition(() => router.refresh());
      }
    } catch (e) {
      setError(feedback(e));
    } finally {
      setBusy(false);
    }
  }

  const extDays =
    sub.originalEnd && sub.effectiveEnd
      ? Math.max(
          0,
          Math.round(
            (Date.parse(sub.effectiveEnd) - Date.parse(sub.originalEnd)) /
              86400000,
          ),
        )
      : 0;

  return (
    <div className="crm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link prefetch={false} className="v-link" href={subUrl(data)}>
          <ArrowLeft size={16} />
          All subscriptions
        </Link>
        <Link prefetch={false} className="v-link" href={customerUrl(data, sub.customer.id)}>
          Open customer CRM profile
          <ArrowRight size={15} />
        </Link>
      </div>

      {msg && (
        <div role="status" className="v-note">
          {msg}
        </div>
      )}
      <Notice error={error} />

      {sub.creditTerms && (
        <AccountPanel
          customerName={sub.customer.name}
          prefix={vendorApi(data)}
          id={sub.id}
          refresh={refresh}
        />
      )}
      <div className="sub-split">
        <section className="v-card space-y-4">
          <div className="v-row flex-wrap">
            <div>
              <h2>
                {sub.customer.name} ·{' '}
                {sub.plan?.name ??
                  (sub.isMigrated ? 'Imported opening plan' : 'Custom plan')}
              </h2>
              <small>
                {pricingLabel(sub.pricing)} · Bills{' '}
                {sub.billingFrequency.toLowerCase().replace('_', ' ')} ·{' '}
                {preferenceLabel(sub.mealPreference, sub.customPreference)}
              </small>
            </div>
            <div className="sub-chips">
              {sub.isMigrated && (
                <span className="sub-chip violet">Migrated</span>
              )}
              {sub.isExpiring && (
                <span className="sub-chip amber">
                  Expiring in {sub.daysRemaining}d
                </span>
              )}
              <span className={statusChipClass(sub.status, sub.isExpiring)}>
                {sub.status}
              </span>
            </div>
          </div>

          <dl>
            <div>
              <dt>Contract price (locked)</dt>
              <dd>{currency(sub.agreedPrice)}</dd>
            </div>
            <div>
              <dt>Start date</dt>
              <dd>{day(sub.originalStart)}</dd>
            </div>
            <div>
              <dt>Original expiry</dt>
              <dd>{sub.originalEnd ? day(sub.originalEnd) : 'Ongoing'}</dd>
            </div>
            <div>
              <dt>Effective expiry</dt>
              <dd>
                {sub.effectiveEnd ? day(sub.effectiveEnd) : 'Ongoing'}
                {extDays > 0 && ` (+${extDays}d extended)`}
              </dd>
            </div>
          </dl>

          {sub.mealBalance.totalMeals !== null && (
            <div className="crm-progress">
              <div>
                <strong>
                  {sub.mealBalance.remainingMeals} meals remaining
                </strong>
                <span>
                  {sub.mealBalance.consumedMeals} of{' '}
                  {sub.mealBalance.totalMeals} consumed (
                  {sub.mealBalance.openingConsumed} imported +{' '}
                  {sub.mealBalance.liveDebited} delivered)
                </span>
              </div>
              <progress
                aria-label="Prepaid meal credits consumed"
                max={sub.mealBalance.totalMeals}
                value={sub.mealBalance.consumedMeals}
              />
            </div>
          )}

          <div className="space-y-2 border-t border-[#eaf0ee] pt-3 text-xs">
            <div className="font-semibold text-[#4e6360]">
              Meal items & delivery schedule
            </div>
            {!sub.subscriptionItems.length ? (
              <p>
                No delivery schedule configured yet (Phase 5 migrated plan).
                Click <strong>Edit schedule</strong> to assign meal slots &
                weekdays.
              </p>
            ) : (
              sub.subscriptionItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f6faf9] px-3 py-2"
                >
                  <div>
                    <strong>
                      {item.slot.name} ({minuteLabel(item.slot.startMinute)})
                    </strong>
                    <small>
                      {formatWeekdays(item.schedules.map((s) => s.weekday))}
                    </small>
                  </div>
                  <strong>
                    {Number(item.quantity)} {item.service.unit} ×{' '}
                    {currency(item.unitRate)}
                  </strong>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="v-card space-y-4">
          <h2>Lifecycle actions</h2>
          <div className="sub-actions">
            {sub.status === 'SCHEDULED' && (
              <Button
                disabled={busy || pending}
                onClick={() =>
                  runAction('/activate', {}, 'Subscription activated.')
                }
              >
                <Play size={14} />
                Activate
              </Button>
            )}
            {sub.status === 'ACTIVE' && (
              <button
                type="button"
                className="sub-btn-outline"
                disabled={busy || pending}
                onClick={() => runAction('/pause', {}, 'Subscription paused.')}
              >
                <Pause size={14} />
                Pause
              </button>
            )}
            {sub.status === 'PAUSED' && (
              <Button
                disabled={busy || pending}
                onClick={() =>
                  runAction('/resume', {}, 'Subscription resumed.')
                }
              >
                <Play size={14} />
                Resume
              </Button>
            )}
            {['ACTIVE', 'SCHEDULED'].includes(sub.status) &&
              sub.hasSchedule && (
                <>
                  <button
                    type="button"
                    className="sub-btn-outline"
                    onClick={() => setAction(action === 'skip' ? null : 'skip')}
                  >
                    <SkipForward size={14} />
                    Skip meals
                  </button>
                  <button
                    type="button"
                    className="sub-btn-outline"
                    onClick={() =>
                      setAction(action === 'leave' ? null : 'leave')
                    }
                  >
                    <CalendarRange size={14} />
                    Schedule leave
                  </button>
                  <button
                    type="button"
                    className="sub-btn-outline"
                    onClick={() =>
                      setAction(action === 'extra' ? null : 'extra')
                    }
                  >
                    <Plus size={14} />
                    Extra meal
                  </button>
                </>
              )}
            {!['CANCELLED', 'EXPIRED'].includes(sub.status) && (
              <button
                type="button"
                className="sub-btn-outline"
                onClick={() =>
                  setAction(action === 'schedule' ? null : 'schedule')
                }
              >
                <SlidersHorizontal size={14} />
                Edit schedule
              </button>
            )}
            {sub.effectiveEnd && sub.status !== 'CANCELLED' && (
              <button
                type="button"
                className="sub-btn-outline"
                onClick={() => setAction(action === 'extend' ? null : 'extend')}
              >
                <CalendarPlus size={14} />
                Extend expiry
              </button>
            )}
            {sub.canRenew && (
              <button
                type="button"
                className="sub-btn-outline"
                onClick={() => setAction(action === 'renew' ? null : 'renew')}
              >
                <RefreshCw size={14} />
                Renew
              </button>
            )}
            {['ACTIVE', 'PAUSED', 'SCHEDULED'].includes(sub.status) && (
              <button
                type="button"
                className="sub-btn-danger"
                onClick={() => setAction(action === 'cancel' ? null : 'cancel')}
              >
                <XCircle size={14} />
                Cancel
              </button>
            )}
          </div>

          {action === 'skip' && (
            <form
              className="sub-panel-box"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  '/skip',
                  {
                    fromDate: skipFrom,
                    toDate: skipTo,
                    slotId: skipSlotId || undefined,
                    reason: skipReason.trim() || undefined,
                    bypassCutoff,
                  },
                  'Selected meal(s) skipped while preserving credits.',
                );
              }}
            >
              <strong>Skip meal or date range</strong>
              <small>
                Policy: {sub.policy.skipMode} · Extension:{' '}
                {sub.policy.extensionRule}
              </small>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field
                  label="From date"
                  name="skipFrom"
                  type="date"
                  min={data.today}
                  value={skipFrom}
                  onChange={(e) => {
                    setSkipFrom(e.target.value);
                    if (skipTo < e.target.value) setSkipTo(e.target.value);
                  }}
                />
                <Field
                  label="To date"
                  name="skipTo"
                  type="date"
                  min={skipFrom}
                  value={skipTo}
                  onChange={(e) => setSkipTo(e.target.value)}
                />
              </div>
              <label className="sub-field-label">
                Meal slot
                <select
                  className="sub-input"
                  value={skipSlotId}
                  onChange={(e) => setSkipSlotId(e.target.value)}
                >
                  <option value="">All subscription slots</option>
                  {sub.subscriptionItems.map((i) => (
                    <option key={i.slotId} value={i.slotId}>
                      {i.slot.name}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                label="Reason (optional)"
                name="skipReason"
                required={false}
                value={skipReason}
                onChange={(e) => setSkipReason(e.target.value)}
              />
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={bypassCutoff}
                  onChange={(e) => setBypassCutoff(e.target.checked)}
                />
                Vendor override (bypass skip cutoff policy)
              </label>
              <Button type="submit" disabled={busy}>
                Confirm skip
              </Button>
            </form>
          )}

          {action === 'leave' && (
            <form
              className="sub-panel-box"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  '/leave-requests',
                  {
                    startsOn: leaveFrom,
                    endsOn: leaveTo,
                    slotId: leaveSlotId || null,
                    reason: leaveReason.trim() || undefined,
                  },
                  sub.policy.leavePolicy === 'AUTOMATIC'
                    ? 'Leave scheduled and automatically approved.'
                    : 'Leave request submitted.',
                );
              }}
            >
              <strong>Schedule vacation / leave</strong>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field
                  label="Starts on"
                  name="leaveFrom"
                  type="date"
                  min={data.today}
                  value={leaveFrom}
                  onChange={(e) => setLeaveFrom(e.target.value)}
                />
                <Field
                  label="Ends on"
                  name="leaveTo"
                  type="date"
                  min={leaveFrom}
                  value={leaveTo}
                  onChange={(e) => setLeaveTo(e.target.value)}
                />
              </div>
              <label className="sub-field-label">
                Scope
                <select
                  className="sub-input"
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
              <Field
                label="Reason (optional)"
                name="leaveReason"
                required={false}
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
              />
              <Button type="submit" disabled={busy}>
                Submit leave
              </Button>
            </form>
          )}

          {action === 'extra' && (
            <form
              className="sub-panel-box"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  '/extra-meals',
                  {
                    serviceDate: extraDate,
                    slotId: extraSlotId,
                    extraQuantity: Number(extraQty),
                    note: extraNote.trim() || undefined,
                  },
                  'Extra meal request submitted for approval.',
                );
              }}
            >
              <strong>Request extra meals</strong>
              <Field
                label="Delivery date"
                name="extraDate"
                type="date"
                min={data.today}
                value={extraDate}
                onChange={(e) => setExtraDate(e.target.value)}
              />
              <label className="sub-field-label">
                Meal slot
                <select
                  className="sub-input"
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
              <Field
                label="Extra meals (+)"
                name="extraQty"
                type="number"
                min={1}
                step={1}
                value={extraQty}
                onChange={(e) => setExtraQty(e.target.value)}
              />
              <Field
                label="Note (optional)"
                name="extraNote"
                required={false}
                value={extraNote}
                onChange={(e) => setExtraNote(e.target.value)}
              />
              <Button type="submit" disabled={busy}>
                Submit request
              </Button>
            </form>
          )}

          {action === 'schedule' && (
            <form
              className="sub-panel-box"
              onSubmit={(e) => {
                e.preventDefault();
                const chosen = schedDrafts.filter((d) => d.enabled);
                if (!chosen.length) {
                  setError('Enable at least one meal slot.');
                  return;
                }
                void runAction(
                  '/schedule',
                  {
                    items: chosen.map((c) => ({
                      slotId: c.slotId,
                      slotName: c.slotName,
                      quantity: Number(c.quantity),
                      unitRate: Number(c.unitRate),
                      weekdays: c.weekdays,
                    })),
                  },
                  'Delivery schedule saved without altering contract pricing.',
                  'PUT',
                );
              }}
            >
              <strong>Configure delivery slots & weekdays</strong>
              {schedDrafts.map((item, idx) => (
                <div
                  key={item.slotName}
                  className="rounded-xl border border-[#dce6e3] bg-white p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      className="sub-pill"
                      aria-pressed={item.enabled}
                      onClick={() =>
                        setSchedDrafts((rows) =>
                          rows.map((r, i) =>
                            i === idx ? { ...r, enabled: !r.enabled } : r,
                          ),
                        )
                      }
                    >
                      {item.slotName}
                    </button>
                    {item.enabled && (
                      <input
                        aria-label={'Schedule ' + item.slotName + ' qty'}
                        type="number"
                        min={1}
                        step={1}
                        className="sub-input w-20"
                        value={item.quantity}
                        onChange={(e) =>
                          setSchedDrafts((rows) =>
                            rows.map((r, i) =>
                              i === idx
                                ? { ...r, quantity: e.target.value }
                                : r,
                            ),
                          )
                        }
                      />
                    )}
                  </div>
                  {item.enabled && (
                    <div className="sub-days">
                      {WEEKDAYS.map((wd) => (
                        <button
                          key={wd.id}
                          type="button"
                          className="sub-day"
                          aria-pressed={item.weekdays.includes(wd.id)}
                          onClick={() =>
                            setSchedDrafts((rows) =>
                              rows.map((r, i) => {
                                if (i !== idx) return r;
                                const next = r.weekdays.includes(wd.id)
                                  ? r.weekdays.length > 1
                                    ? r.weekdays.filter((d) => d !== wd.id)
                                    : r.weekdays
                                  : [...r.weekdays, wd.id].sort(
                                      (a, b) => a - b,
                                    );
                                return { ...r, weekdays: next };
                              }),
                            )
                          }
                        >
                          {wd.short}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <Button type="submit" disabled={busy}>
                Save schedule
              </Button>
            </form>
          )}

          {action === 'extend' && (
            <form
              className="sub-panel-box"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  '/extend',
                  {
                    days: Number(extendDays),
                    reason: extendReason.trim() || undefined,
                  },
                  'Subscription expiry extended.',
                );
              }}
            >
              <strong>Extend expiry date</strong>
              <Field
                label="Days to add"
                name="extendDays"
                type="number"
                min={1}
                max={365}
                value={extendDays}
                onChange={(e) => setExtendDays(e.target.value)}
              />
              <Field
                label="Reason (optional)"
                name="extendReason"
                required={false}
                value={extendReason}
                onChange={(e) => setExtendReason(e.target.value)}
              />
              <Button type="submit" disabled={busy}>
                Extend expiry
              </Button>
            </form>
          )}

          {action === 'renew' && (
            <form
              className="sub-panel-box"
              onSubmit={(e) => {
                e.preventDefault();
                const chosen = schedDrafts.filter((d) => d.enabled);
                void runAction(
                  '/renew',
                  {
                    agreedPrice: Number(renewPrice),
                    includedUnits:
                      sub.pricing === 'PREPAID_UNITS'
                        ? Number(renewUnits)
                        : undefined,
                    validityDays: renewValidity
                      ? Number(renewValidity)
                      : undefined,
                    items:
                      !sub.subscriptionItems.length && chosen.length
                        ? chosen.map((c) => ({
                            slotId: c.slotId,
                            slotName: c.slotName,
                            quantity: Number(c.quantity),
                            unitRate: Number(c.unitRate),
                            weekdays: c.weekdays,
                          }))
                        : undefined,
                  },
                  'Subscription renewed.',
                );
              }}
            >
              <strong>Renew subscription</strong>
              <Field
                label="Renewal price (₹)"
                name="renewPrice"
                type="number"
                min={0}
                step=".01"
                value={renewPrice}
                onChange={(e) => setRenewPrice(e.target.value)}
              />
              {sub.pricing === 'PREPAID_UNITS' && (
                <Field
                  label="Included meal credits"
                  name="renewUnits"
                  type="number"
                  min={1}
                  step={1}
                  value={renewUnits}
                  onChange={(e) => setRenewUnits(e.target.value)}
                />
              )}
              <Field
                label="Validity (days)"
                name="renewValidity"
                type="number"
                min={1}
                max={3650}
                value={renewValidity}
                onChange={(e) => setRenewValidity(e.target.value)}
              />
              <Button type="submit" disabled={busy}>
                Confirm renewal
              </Button>
            </form>
          )}

          {action === 'cancel' && (
            <form
              className="sub-panel-box"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  '/cancel',
                  { reason: cancelReason.trim() || undefined },
                  'Subscription cancelled.',
                );
              }}
            >
              <strong>Cancel subscription?</strong>
              <small>
                Future scheduled deliveries will stop. Historical records remain
                intact.
              </small>
              <Field
                label="Reason (optional)"
                name="cancelReason"
                required={false}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
              <Button type="submit" disabled={busy}>
                Confirm cancellation
              </Button>
            </form>
          )}
        </section>
      </div>

      <section className="v-card crm-history">
        <div className="crm-tabs">
          {[
            ['schedule', 'Upcoming schedule'],
            ['requests', 'Leave & extra requests'],
            ['events', 'Lifecycle log'],
          ].map(([key, label]) => (
            <button
              key={key}
              aria-pressed={tab === key}
              onClick={() => setTab(key as typeof tab)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'schedule' && (
          <div className="pt-2">
            {!sub.occurrences.length ? (
              <div className="v-empty">
                <CalendarRange size={20} />
                <strong>No upcoming scheduled deliveries</strong>
                Configure delivery slots or check subscription dates.
              </div>
            ) : (
              sub.occurrences.map((occ) => (
                <div className="sub-occ-row" key={occ.id}>
                  <div>
                    <strong>
                      {day(occ.serviceDate)} · {occ.item.slot.name}
                    </strong>
                    <small>
                      Planned: {Number(occ.plannedQuantity)}{' '}
                      {occ.item.service.unit}
                    </small>
                  </div>
                  <span
                    className={
                      'sub-chip ' +
                      (occ.status === 'SCHEDULED'
                        ? ''
                        : occ.status === 'SKIPPED' || occ.status === 'ON_LEAVE'
                          ? 'amber'
                          : occ.status === 'DELIVERED'
                            ? 'violet'
                            : 'red')
                    }
                  >
                    {occ.status.replace('_', ' ')}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'requests' && (
          <div className="pt-2 space-y-2">
            {!sub.leaveRequests.length && !sub.quantityRequests.length && (
              <div className="v-empty">
                <strong>No leave or extra meal requests</strong>
              </div>
            )}
            {sub.leaveRequests.map((l) => (
              <div className="sub-occ-row" key={l.id}>
                <div>
                  <strong>
                    Leave: {day(l.startsOn)} – {day(l.endsOn)}
                  </strong>
                  <small>
                    {l.slot ? l.slot.name : 'All meals'}
                    {l.extensionDays > 0 && ` · +${l.extensionDays}d extended`}
                  </small>
                </div>
                <span className="sub-chip">{l.status}</span>
              </div>
            ))}
            {sub.quantityRequests.map((q) => (
              <div className="sub-occ-row" key={q.id}>
                <div>
                  <strong>
                    Extra {q.slot.name} on {day(q.serviceDate)}
                  </strong>
                  <small>
                    {Number(q.originalQuantity)} → {Number(q.requestedQuantity)}
                  </small>
                </div>
                <span className="sub-chip">{q.status}</span>
              </div>
            ))}
          </div>
        )}

        {tab === 'events' && (
          <div className="pt-2">
            {!sub.events.length ? (
              <div className="v-empty">
                <History size={20} />
                <strong>No lifecycle events yet</strong>
              </div>
            ) : (
              sub.events.map((ev) => (
                <div className="sub-occ-row" key={ev.id}>
                  <div>
                    <strong>{ev.action}</strong>
                    <small>
                      Effective {day(ev.effectiveOn)}
                      {ev.reason ? ' · ' + ev.reason : ''}
                    </small>
                  </div>
                  <small>{day(ev.createdAt)}</small>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export function SubscriptionsPanel({ data }: { data: Dashboard }) {
  const query = useSearchParams();
  const mode = query.get('mode');
  const subId = query.get('subscription');
  const presetCustomerId = query.get('customer') ?? undefined;
  const presetPlanId = query.get('plan') ?? undefined;

  const [status, setStatus] = useState('ALL');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(q);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const currency = (v: string | number) => money(v, data.tenant.currency);

  if (mode === 'new') {
    return (
      <Resource<CatalogData> path={vendorApi(data) + 'catalog'}>
        {(catalog) => (
          <Resource<Page<Customer>>
            path={vendorApi(data) + 'customers?status=ALL&limit=50'}
          >
            {(custPage) => (
              <Resource<Page<Plan>>
                path={vendorApi(data) + 'plans?status=ACTIVE&limit=50'}
              >
                {(planPage) => (
                  <AssignSubscriptionForm
                    data={data}
                    customers={custPage.items}
                    plans={planPage.items}
                    catalog={catalog}
                    presetCustomerId={presetCustomerId}
                    presetPlanId={presetPlanId}
                  />
                )}
              </Resource>
            )}
          </Resource>
        )}
      </Resource>
    );
  }

  if (subId) {
    return (
      <Resource<CatalogData> path={vendorApi(data) + 'catalog'}>
        {(catalog) => (
          <Resource<SubscriptionDetail>
            key={subId + ':' + version}
            path={vendorApi(data) + 'subscriptions/' + subId}
          >
            {(detail) => (
              <SubscriptionDetailView
                data={data}
                sub={detail}
                catalog={catalog}
                refresh={() => setVersion((v) => v + 1)}
              />
            )}
          </Resource>
        )}
      </Resource>
    );
  }

  const params = new URLSearchParams({
    status,
    page: String(page),
    limit: '15',
  });
  if (debouncedQ) params.set('q', debouncedQ);

  return (
    <div className="crm">
      <div className="v-card flex flex-wrap items-center justify-between gap-3">
        <div className="sub-filter-bar">
          {[
            ['ALL', 'All'],
            ['ACTIVE', 'Active'],
            ['EXPIRING', 'Expiring'],
            ['PAUSED', 'Paused'],
            ['SCHEDULED', 'Scheduled'],
            ['EXPIRED', 'Expired'],
            ['CANCELLED', 'Cancelled'],
          ].map(([key, label]) => (
            <button
              key={key}
              className="sub-pill"
              aria-pressed={status === key}
              onClick={() => {
                setStatus(key);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="crm-search">
          <Search size={16} />
          <input
            type="search"
            aria-label="Search subscriptions"
            placeholder="Customer or plan"
            className="sub-input pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>

      <section className="v-card crm-list">
        <Resource<Page<Subscription>>
          key={version + ':' + params.toString()}
          path={vendorApi(data) + 'subscriptions?' + params.toString()}
        >
          {(result) => (
            <>
              {!result.total ? (
                <div className="v-empty">
                  <span className="v-icon">
                    <CalendarRange />
                  </span>
                  <strong>No subscriptions match</strong>
                  Assign a meal plan or custom subscription to a customer.
                  <Button asChild className="mt-3">
                    <Link prefetch={false} href={subUrl(data, undefined, 'new')}>
                      <Plus size={16} />
                      Assign subscription
                    </Link>
                  </Button>
                </div>
              ) : (
                <div role="table" aria-label="Subscriptions">
                  <div className="sub-table-row head" role="row">
                    <span>Customer & plan</span>
                    <span>Meals</span>
                    <span>Validity</span>
                    <span>Price</span>
                    <span>Status</span>
                  </div>
                  {result.items.map((sub) => (
                    <div
                      className="sub-table-row crm-record"
                      key={sub.id}
                      role="row"
                    >
                      <div>
                        <Link prefetch={false} href={subUrl(data, sub.id)}>
                          <strong>{sub.customer.name}</strong>
                        </Link>
                        <small>
                          {sub.plan?.name ??
                            (sub.isMigrated ? 'Imported plan' : 'Custom plan')}
                        </small>
                      </div>
                      <span>
                        {sub.mealBalance.totalMeals !== null
                          ? `${sub.mealBalance.remainingMeals} / ${sub.mealBalance.totalMeals} left`
                          : `${sub.mealBalance.consumedMeals} delivered`}
                      </span>
                      <span>
                        {day(sub.originalStart)} –{' '}
                        {sub.effectiveEnd ? day(sub.effectiveEnd) : 'Ongoing'}
                      </span>
                      <strong>{currency(sub.agreedPrice)}</strong>
                      <span
                        className={statusChipClass(sub.status, sub.isExpiring)}
                      >
                        {sub.isExpiring ? 'EXPIRING' : sub.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {result.total > result.limit && (
                <Pagination result={result} go={setPage} />
              )}
            </>
          )}
        </Resource>
      </section>
    </div>
  );
}
