import { defaults, CreditPolicy } from '@/components/accounts';
import Link from 'next/link';
import { useEffect, useState, useTransition, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarClock,
  Check,
  Droplet,
  Milk,
  Pencil,
  Plus,
  Search,
  Utensils,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Notice } from '@/components/forms';
import { feedback, send } from '@/lib/request';
import { vendorApi, type Dashboard } from '../types';
import { Pagination, Resource } from '../customers/shared';
import { money, type Page } from '../customers/types';
import {
  WEEKDAYS,
  formatWeekdays,
  minuteLabel,
  planUrl,
  preferenceLabel,
  pricingLabel,
  subUrl,
  type BillingFreq,
  type CatalogData,
  type MealPreference,
  type Plan,
  type PlanCadence,
  type PricingModel,
} from '../subscriptions/types';

type SlotDraft = {
  credits?: string;
  enabled: boolean;
  slotName: string;
  slotId?: string;
  quantity: string;
  unitRate: string;
};

const DEFAULT_SLOT_NAMES = [
  { name: 'Breakfast', startMinute: 480 },
  { name: 'Lunch', startMinute: 750 },
  { name: 'Dinner', startMinute: 1170 },
];

function PlanEditor({
  data,
  plan,
  catalog,
  onDone,
}: {
  data: Dashboard;
  plan?: Plan;
  catalog: CatalogData;
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [rules, setRules] = useState({ ...defaults, ...plan?.creditPolicy });
  const [automatic, setAutomatic] = useState(plan?.automaticUnits ?? true);
  const [products, setProducts] = useState(catalog.services);
  const [newProduct, setNewProduct] = useState('');
  const [product, setProduct] = useState(
    plan?.planItems[0]?.serviceId ?? catalog.services[0]?.id ?? '',
  );
  const [name, setName] = useState(plan?.name ?? '');
  const [description, setDescription] = useState(plan?.description ?? '');
  const [cadence, setCadence] = useState<PlanCadence>(
    plan?.cadence ?? 'MONTHLY',
  );
  const [pricing, setPricing] = useState<PricingModel>(
    plan?.pricing ?? 'PREPAID_UNITS',
  );
  const [billingFrequency, setBillingFrequency] = useState<BillingFreq>(
    plan?.billingFrequency ?? 'MONTHLY',
  );
  const [price, setPrice] = useState(plan ? String(plan.price) : '3000');
  const [includedUnits, setIncludedUnits] = useState(
    plan?.includedUnits ? String(plan.includedUnits) : '30',
  );
  const [validityDays, setValidityDays] = useState(
    plan?.validityDays ? String(plan.validityDays) : '30',
  );
  const [deliveryDays, setDeliveryDays] = useState<number[]>(
    plan?.deliveryDays?.length ? plan.deliveryDays : [1, 2, 3, 4, 5, 6, 7],
  );
  const [mealPreference, setMealPreference] = useState<MealPreference>(
    plan?.mealPreference ?? 'VEG',
  );
  const [customPreference, setCustomPreference] = useState(
    plan?.customPreference ?? '',
  );

  const availableSlots = catalog.slots.length
    ? catalog.slots.map((s) => ({
        id: s.id,
        name: s.name,
        startMinute: s.startMinute,
      }))
    : DEFAULT_SLOT_NAMES.map((s) => ({ id: undefined, ...s }));

  const [slotDrafts, setSlotDrafts] = useState<SlotDraft[]>(() =>
    availableSlots.map((s) => {
      const match = plan?.planItems.find(
        (pi) =>
          (s.id && pi.slotId === s.id) ||
          pi.slot.name.toLowerCase() === s.name.toLowerCase(),
      );
      return {
        enabled: match ? true : !plan && s.name === 'Lunch',
        slotName: s.name,
        slotId: s.id,
        credits: match?.credits ?? '',
        quantity: match ? String(Number(match.quantity)) : '1',
        unitRate: match ? String(Number(match.unitRate)) : '100',
      };
    }),
  );

  const scheduled =
    slotDrafts
      .filter((x) => x.enabled)
      .reduce((n, x) => n + Number(x.credits || x.quantity), 0) *
    deliveryDays.reduce(
      (n, w) =>
        n +
        Math.floor(Number(validityDays) / 7) +
        Number(w <= Number(validityDays) % 7),
      0,
    );
  async function addProduct() {
    setBusy(true);
    setError('');
    try {
      const saved = await send(vendorApi(data) + 'catalog/services', {
        name: newProduct.trim(),
        unit: 'meal',
        quantityStep: 1,
        baseRate: 0,
      });
      setProducts((prev) => [...prev, saved]);
      setProduct(saved.id);
      setNewProduct('');
    } catch (e) {
      setError(feedback(e));
    } finally {
      setBusy(false);
    }
  }
  function changeCadence(next: PlanCadence) {
    setCadence(next);
    if (!plan) {
      if (next === 'DAILY') {
        setValidityDays('1');
        setBillingFrequency('DAILY');
      } else if (next === 'WEEKLY') {
        setValidityDays('7');
        setBillingFrequency('WEEKLY');
      } else if (next === 'MONTHLY') {
        setValidityDays('30');
        setBillingFrequency('MONTHLY');
      }
    }
  }

  function toggleDay(day: number) {
    setDeliveryDays((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day].sort((a, b) => a - b),
    );
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const chosen = slotDrafts.filter((s) => s.enabled);
    if (!chosen.length) {
      setError('Select at least one meal slot (Breakfast, Lunch or Dinner).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const body = {
        name: name.trim(),
        description: description.trim() || null,
        cadence,
        pricing,
        billingFrequency,
        price: Number(price),
        includedUnits:
          pricing === 'PREPAID_UNITS' && !automatic
            ? Number(includedUnits)
            : null,
        creditPolicy: pricing === 'PREPAID_UNITS' ? rules : undefined,
        validityDays: validityDays ? Number(validityDays) : null,
        deliveryDays,
        mealPreference,
        customPreference:
          mealPreference === 'CUSTOM' ? customPreference.trim() : null,
        businessTypeCode: 'TIFFIN',
        items: chosen.map((s) => ({
          slotId: s.slotId,
          serviceId: product || undefined,
          credits: s.credits ? Number(s.credits) : undefined,
          slotName: s.slotName,
          quantity: Number(s.quantity),
          unitRate: Number(s.unitRate),
        })),
      };
      await send(
        vendorApi(data) + 'plans' + (plan ? '/' + plan.id : ''),
        body,
        plan ? 'PUT' : 'POST',
      );
      startTransition(() => {
        router.replace(planUrl(data));
        router.refresh();
      });
      onDone();
    } catch (err) {
      setError(feedback(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="crm crm-editor" onSubmit={save}>
      <Link prefetch={false} className="v-link" href={planUrl(data)}>
        <ArrowLeft size={16} />
        All meal plans
      </Link>
      <fieldset disabled={busy || pending} className="space-y-5">
        <section className="v-card v-group">
          <h2>
            <Utensils size={19} />
            {plan ? 'Edit subscription plan' : 'Create subscription plan'}
          </h2>
          {products.length > 0 && (
            <label>
              Product
              <select
                value={product}
                onChange={(e) => setProduct(e.target.value)}
              >
                {products.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.unit}
                  </option>
                ))}
              </select>
            </label>
          )}
          <details className="v-full text-sm">
            <summary className="cursor-pointer font-semibold text-primary">
              Add a tiffin product
            </summary>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                aria-label="Product name"
                className="sub-input grow"
                placeholder="Product name"
                maxLength={80}
                value={newProduct}
                onChange={(e) => setNewProduct(e.target.value)}
              />
              <Button
                type="button"
                disabled={newProduct.trim().length < 2}
                onClick={addProduct}
              >
                Add product
              </Button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Tiffin products use whole meals. Set quantities, credits and rates
              in the slot list.
            </p>
          </details>
          <div className="v-full">
            <p className="mb-2 text-xs font-semibold text-slate-600">
              Service category (Milk and RO Water remain locked for future
              expansion)
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Tiffin', icon: Utensils, enabled: true },
                { label: 'RO Water', icon: Droplet, enabled: false },
                { label: 'Milk', icon: Milk, enabled: false },
              ].map((cat) => (
                <div
                  key={cat.label}
                  className={
                    'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold ' +
                    (cat.enabled
                      ? 'border-primary bg-teal-50 text-primary'
                      : 'border-slate-200 bg-slate-50 text-slate-400')
                  }
                >
                  <cat.icon size={16} />
                  <span>{cat.label}</span>
                  {!cat.enabled && <small>(Soon)</small>}
                </div>
              ))}
            </div>
          </div>
          <div>
            <Field
              label="Plan name"
              name="planName"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Monthly Veg Lunch (30 Meals)"
              minLength={2}
              maxLength={100}
            />
            <label>
              Plan cadence
              <select
                aria-label="Plan cadence"
                value={cadence}
                onChange={(e) => changeCadence(e.target.value as PlanCadence)}
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="CUSTOM">Custom validity</option>
              </select>
            </label>
            <label>
              Pricing model
              <select
                aria-label="Pricing model"
                value={pricing}
                onChange={(e) => setPricing(e.target.value as PricingModel)}
              >
                <option value="PREPAID_UNITS">
                  Prepaid quantity (meal credits)
                </option>
                <option value="FIXED_PERIOD">Fixed-price period</option>
                <option value="PER_DELIVERY">Pay per delivery</option>
              </select>
            </label>
            <label>
              Billing frequency (separate from delivery days)
              <select
                aria-label="Billing frequency"
                value={billingFrequency}
                onChange={(e) =>
                  setBillingFrequency(e.target.value as BillingFreq)
                }
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="ONE_TIME">One-time / Prepaid cycle</option>
              </select>
            </label>
            <Field
              label={
                pricing === 'PER_DELIVERY'
                  ? 'Default rate / cycle price (₹)'
                  : 'Plan price (₹)'
              }
              name="planPrice"
              type="number"
              min="0"
              step=".01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
            {pricing === 'PREPAID_UNITS' && (
              <Field
                label={
                  automatic
                    ? 'Estimated credits · auto'
                    : 'Included meal credits'
                }
                name="includedUnits"
                type="number"
                min={1}
                step={1}
                value={automatic ? String(scheduled) : includedUnits}
                onChange={(e) => {
                  setAutomatic(false);
                  setIncludedUnits(e.target.value);
                }}
              />
            )}
            <Field
              label="Validity (days)"
              name="validityDays"
              type="number"
              required={pricing !== 'PER_DELIVERY' && cadence === 'CUSTOM'}
              min={1}
              max={3650}
              placeholder={
                pricing === 'PER_DELIVERY' ? 'Optional (ongoing)' : '30'
              }
              value={validityDays}
              onChange={(e) => setValidityDays(e.target.value)}
            />
            <label>
              Meal preference
              <select
                aria-label="Meal preference"
                value={mealPreference}
                onChange={(e) =>
                  setMealPreference(e.target.value as MealPreference)
                }
              >
                <option value="VEG">Vegetarian</option>
                <option value="NON_VEG">Non-Vegetarian</option>
                <option value="CUSTOM">Custom preference</option>
              </select>
            </label>
            {mealPreference === 'CUSTOM' && (
              <Field
                label="Custom preference label"
                name="customPreference"
                value={customPreference}
                onChange={(e) => setCustomPreference(e.target.value)}
                placeholder="e.g. Jain, High-Protein, No Garlic"
                maxLength={60}
              />
            )}
            <div className="v-full">
              <span className="sub-field-label mb-2">
                Default delivery schedule (independent of billing frequency)
              </span>
              <div className="sub-days">
                {WEEKDAYS.map((day) => (
                  <button
                    key={day.id}
                    type="button"
                    className="sub-day"
                    aria-pressed={deliveryDays.includes(day.id)}
                    onClick={() => toggleDay(day.id)}
                  >
                    {day.short}
                  </button>
                ))}
              </div>
            </div>
            <label className="v-full">
              Description (optional)
              <textarea
                name="description"
                rows={2}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes shown when assigning this plan"
              />
            </label>
          </div>
        </section>

        <section className="v-card v-group">
          <h2>
            <CalendarClock size={19} />
            Meal slots included (individual or combined)
          </h2>
          <div className="v-full space-y-3">
            {slotDrafts.map((slot, idx) => (
              <div
                key={slot.slotName}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e2e9e7] p-3.5"
              >
                <button
                  type="button"
                  aria-pressed={slot.enabled}
                  className="sub-pill"
                  onClick={() =>
                    setSlotDrafts((rows) =>
                      rows.map((r, i) =>
                        i === idx ? { ...r, enabled: !r.enabled } : r,
                      ),
                    )
                  }
                >
                  {slot.enabled && <Check size={13} />}
                  {slot.slotName}
                </button>
                {slot.enabled && (
                  <div className="flex flex-wrap items-center gap-3 ml-auto">
                    <label className="text-xs font-semibold">
                      Qty / meal
                      <input
                        aria-label={slot.slotName + ' quantity'}
                        type="number"
                        min={1}
                        step={1}
                        className="sub-input mt-1 w-24"
                        value={slot.quantity}
                        onChange={(e) =>
                          setSlotDrafts((rows) =>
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
                      Credits / delivery
                      <input
                        type="number"
                        min={1}
                        step={1}
                        className="sub-input mt-1 w-24"
                        aria-label={slot.slotName + ' credits'}
                        value={slot.credits ?? ''}
                        placeholder={slot.quantity}
                        onChange={(e) =>
                          setSlotDrafts((rows) =>
                            rows.map((r, i) =>
                              i === idx ? { ...r, credits: e.target.value } : r,
                            ),
                          )
                        }
                      />
                    </label>
                    <label className="text-xs font-semibold">
                      Rate (₹)
                      <input
                        aria-label={slot.slotName + ' rate'}
                        type="number"
                        min={0}
                        step=".01"
                        className="sub-input mt-1 w-28"
                        value={slot.unitRate}
                        onChange={(e) =>
                          setSlotDrafts((rows) =>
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
            ))}
          </div>
        </section>
        {pricing === 'PREPAID_UNITS' && (
          <>
            <div className="v-card space-y-2">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={automatic}
                  onChange={(e) => setAutomatic(e.target.checked)}
                  className="size-4 accent-[#00796B]"
                />
                Calculate credits from delivery days and quantities
              </label>
              <p className="text-xs text-slate-500">
                {automatic
                  ? 'Estimate uses a Monday start. Assignment uses the actual start date.'
                  : 'A fixed allowance applies regardless of schedule.'}{' '}
                Leave slot credits blank to use quantity.
              </p>
            </div>
            <CreditPolicy rules={rules} change={setRules} />
          </>
        )}
      </fieldset>
      <div className="crm-save">
        <Notice error={error} />
        <Link prefetch={false} href={planUrl(data)}>Cancel</Link>
        <Button type="submit" disabled={busy || pending}>
          {busy ? 'Saving…' : plan ? 'Save plan changes' : 'Create plan'}
        </Button>
      </div>
    </form>
  );
}

export function PlansPanel({ data }: { data: Dashboard }) {
  const query = useSearchParams();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const mode = query.get('mode');
  const editId = query.get('plan');

  const [status, setStatus] = useState<'ACTIVE' | 'ARCHIVED' | 'ALL'>('ACTIVE');
  const [cadence, setCadence] = useState('');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(q);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const currency = (v: string | number) => money(v, data.tenant.currency);

  async function toggleArchive(plan: Plan) {
    setBusyId(plan.id);
    setActionError('');
    try {
      await send(
        vendorApi(data) +
          'plans/' +
          plan.id +
          (plan.archivedAt ? '/restore' : '/archive'),
        {},
        'PATCH',
      );
      setVersion((v) => v + 1);
      startTransition(() => router.refresh());
    } catch (e) {
      setActionError(feedback(e));
    } finally {
      setBusyId(null);
    }
  }

  if (mode === 'new') {
    return (
      <Resource<CatalogData> path={vendorApi(data) + 'catalog'}>
        {(catalog) => (
          <PlanEditor
            data={data}
            catalog={catalog}
            onDone={() => setVersion((v) => v + 1)}
          />
        )}
      </Resource>
    );
  }

  if (mode === 'edit' && editId) {
    return (
      <Resource<CatalogData> path={vendorApi(data) + 'catalog'}>
        {(catalog) => (
          <Resource<Plan> path={vendorApi(data) + 'plans/' + editId}>
            {(plan) => (
              <PlanEditor
                data={data}
                plan={plan}
                catalog={catalog}
                onDone={() => setVersion((v) => v + 1)}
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
    limit: '12',
  });
  if (cadence) params.set('cadence', cadence);
  if (debouncedQ) params.set('q', debouncedQ);

  return (
    <div className="crm">
      <div className="v-card flex flex-wrap items-center gap-3 justify-between">
        <div className="sub-filter-bar">
          {(['ACTIVE', 'ARCHIVED', 'ALL'] as const).map((s) => (
            <button
              key={s}
              className="sub-pill"
              aria-pressed={status === s}
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
            >
              {s === 'ACTIVE'
                ? 'Active'
                : s === 'ARCHIVED'
                  ? 'Archived'
                  : 'All'}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="crm-search">
            <Search size={16} />
            <input
              type="search"
              aria-label="Search plans"
              placeholder="Search plans"
              className="sub-input pl-9"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter by cadence"
            value={cadence}
            onChange={(e) => {
              setCadence(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All cadences</option>
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
            <option value="CUSTOM">Custom</option>
          </select>
        </div>
      </div>

      <Notice error={actionError} />

      <Resource<Page<Plan>>
        key={version + ':' + params.toString()}
        path={vendorApi(data) + 'plans?' + params.toString()}
      >
        {(result) => (
          <>
            {!result.total ? (
              <div className="v-card v-empty">
                <span className="v-icon">
                  <Utensils />
                </span>
                <strong>No meal plans found</strong>
                Create reusable Daily, Weekly, Monthly or Custom Tiffin plans.
                <Button asChild className="mt-3">
                  <Link prefetch={false} href={planUrl(data, undefined, 'new')}>
                    <Plus size={16} />
                    Create first plan
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="sub-grid">
                {result.items.map((plan) => (
                  <article className="v-card sub-card" key={plan.id}>
                    <div className="v-row">
                      <div className="min-w-0">
                        <h2>{plan.name}</h2>
                        <small>
                          {plan.cadence} · {pricingLabel(plan.pricing)}
                        </small>
                      </div>
                      <strong className="text-lg text-primary">
                        {currency(plan.price)}
                      </strong>
                    </div>
                    <div className="sub-chips">
                      <span className="sub-chip">
                        {preferenceLabel(
                          plan.mealPreference,
                          plan.customPreference,
                        )}
                      </span>
                      {plan.includedUnits && (
                        <span className="sub-chip violet">
                          {Number(plan.includedUnits)} meals
                        </span>
                      )}
                      {plan.validityDays && (
                        <span className="sub-chip amber">
                          {plan.validityDays} days
                        </span>
                      )}
                      <span className="sub-chip muted">
                        Bills{' '}
                        {plan.billingFrequency.toLowerCase().replace('_', ' ')}
                      </span>
                      {plan.archivedAt && (
                        <span className="sub-chip red">Archived</span>
                      )}
                    </div>
                    {plan.description && <p>{plan.description}</p>}
                    <div className="space-y-1.5 border-y border-[#eaf0ee] py-3 text-xs">
                      <div className="font-semibold text-[#4e6360]">
                        Schedule: {formatWeekdays(plan.deliveryDays)}
                      </div>
                      {plan.planItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex justify-between gap-2"
                        >
                          <span>
                            {item.slot.name} (
                            {minuteLabel(item.slot.startMinute)})
                          </span>
                          <strong>
                            {Number(item.quantity)} × {currency(item.unitRate)}
                          </strong>
                        </div>
                      ))}
                    </div>
                    <div className="v-row text-xs mt-auto">
                      <span>
                        {plan._count.subscriptions} active subscribers
                      </span>
                      <div className="flex items-center gap-2">
                        {!plan.archivedAt && (
                          <>
                            <Link prefetch={false}
                              href={planUrl(data, plan.id, 'edit')}
                              className="sub-btn-outline"
                            >
                              <Pencil size={13} />
                              Edit
                            </Link>
                            <Link prefetch={false}
                              href={
                                subUrl(data, undefined, 'new') +
                                '&plan=' +
                                plan.id
                              }
                              className="v-link"
                            >
                              Assign
                            </Link>
                          </>
                        )}
                        <button
                          type="button"
                          className="sub-btn-outline"
                          disabled={busyId === plan.id || pending}
                          onClick={() => toggleArchive(plan)}
                        >
                          {plan.archivedAt ? (
                            <>
                              <ArchiveRestore size={13} />
                              Restore
                            </>
                          ) : (
                            <>
                              <Archive size={13} />
                              Archive
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
            {result.total > result.limit && (
              <Pagination result={result} go={setPage} />
            )}
          </>
        )}
      </Resource>
    </div>
  );
}
