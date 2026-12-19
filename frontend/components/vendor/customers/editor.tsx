import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import {
  ArrowLeft,
  CalendarRange,
  Check,
  ChevronRight,
  Contact,
  History,
  Plus,
  ReceiptText,
  Trash2,
  UserRoundPlus,
  Utensils,
} from 'lucide-react';
import { Field, Notice } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { feedback, send } from '@/lib/request';
import { vendorApi } from '../types';
import { money, url, type WorkspaceProps, type Customer } from './types';

type Payment = {
  id: number;
  amount: string;
  paidOn: string;
  reference: string;
};
const blankPayment = (id: number): Payment => ({
  id,
  amount: '',
  paidOn: '',
  reference: '',
});
const cents = (n: string) => Math.round(Number(n) * 100);
export function Editor({
  data,
  customer,
}: { customer?: Customer } & WorkspaceProps) {
  const [existing, setExisting] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const [total, setTotal] = useState(''),
    [used, setUsed] = useState(''),
    [price, setPrice] = useState('');
  const [prior, setPrior] = useState(''),
    [advance, setAdvance] = useState('');
  const [payments, setPayments] = useState([blankPayment(0)]);
  const [joining, setJoining] = useState(''),
    [start, setStart] = useState('');
  const [importKey, setImportKey] = useState('');
  const paid = payments.reduce((sum, p) => sum + cents(p.amount), 0);
  const net = cents(price) + cents(prior) - paid - cents(advance);
  const remaining = Number(total) - Number(used);
  const currency = (value: number) =>
    money(value === 0 ? 0 : value / 100, data.tenant.currency);
  const yesterday = new Date(Date.parse(data.today) - 86400000)
    .toISOString()
    .slice(0, 10);
  const back = url(data, customer?.id);
  function update(id: number, change: Partial<Payment>) {
    setPayments((rows) =>
      rows.map((p) => (p.id === id ? { ...p, ...change } : p)),
    );
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const field = (k: string) => String(form.get(k) ?? '').trim();
    const profile = {
      name: field('name'),
      phone: field('phone'),
      email: field('email') || undefined,
      address: field('address') || undefined,
      area: field('area') || undefined,
      notes: field('notes') || undefined,
      status: field('status'),
      defaultQuantity: Number(field('defaultQuantity')),
      unitRate: field('unitRate') ? Number(field('unitRate')) : undefined,
    };
    if (existing && remaining < 0) {
      setError('Consumed meals cannot exceed the total.');
      return;
    }
    const opening = existing
      ? {
          joinedOn: joining,
          start,
          expiry: field('expiry'),
          totalUnits: Number(total),
          consumedUnits: Number(used),
          planAmount: Number(price),
          priorBalance: Number(prior),
          advance: Number(advance),
          previousPayments: payments
            .filter(
              (p) => Number(p.amount) > 0 || p.paidOn || p.reference.trim(),
            )
            .map((p) => ({
              amount: Number(p.amount),
              paidOn: p.paidOn || undefined,
              reference: p.reference.trim() || undefined,
            })),
        }
      : undefined;
    setBusy(true);
    setError('');
    try {
      const externalKey = importKey || crypto.randomUUID();
      setImportKey(externalKey);
      const result = await send(
        vendorApi(data) + 'customers' + (customer ? '/' + customer.id : ''),
        customer
          ? profile
          : {
              ...profile,
              mode: existing ? 'EXISTING' : 'NEW',
              externalKey,
              opening,
            },
        customer ? 'PUT' : 'POST',
      );
      startTransition(() => {
        router.replace(url(data, result.id));
        router.refresh();
      });
    } catch (err) {
      setError(feedback(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="crm crm-editor" onSubmit={save}>
      <Link prefetch={false} href={back} className="v-link">
        <ArrowLeft size={16} />
        {customer ? 'Back to customer' : 'All customers'}
      </Link>
      {!customer && (
        <div className="crm-choices">
          {(
            [
              ['New customer', 'Start with a fresh profile', UserRoundPlus],
              [
                'Existing customer',
                'Bring over a plan and past payments',
                History,
              ],
            ] as const
          ).map(([title, subtitle, Icon], i) => (
            <button
              type="button"
              key={title}
              aria-pressed={existing === !!i}
              onClick={() => {
                setExisting(!!i);
                setError('');
              }}
            >
              <span className="v-icon">
                <Icon size={21} />
              </span>
              <span>
                <strong>{title}</strong>
                <small>{subtitle}</small>
              </span>
              <i>{existing === !!i && <Check size={14} />}</i>
            </button>
          ))}
        </div>
      )}
      <div className={'crm-editor-body ' + (existing ? 'importing' : '')}>
        <fieldset disabled={busy || pending}>
          <section className="v-card v-group">
            <h2>
              <Contact size={19} />
              Customer details
            </h2>
            <div>
              <Field
                name="name"
                label="Full name"
                placeholder="Customer name"
                defaultValue={customer?.name}
                minLength={2}
                maxLength={100}
              />
              <Field
                name="phone"
                label="Phone number"
                type="tel"
                defaultValue={customer?.phone ?? ''}
                placeholder="10-digit number"
                maxLength={22}
              />
              <Field
                name="email"
                label="Email (optional)"
                required={false}
                type="email"
                defaultValue={customer?.email ?? ''}
                maxLength={254}
              />
              <label>
                Status
                <select
                  name="status"
                  defaultValue={
                    customer && !customer.isActive
                      ? 'INACTIVE'
                      : customer?.onVacation
                        ? 'VACATION'
                        : 'ACTIVE'
                  }
                >
                  <option value="ACTIVE">Active</option>
                  <option value="VACATION">On vacation</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </label>
              <Field
                name="address"
                label="Address"
                placeholder="Building, street and city"
                required={false}
                defaultValue={customer?.address ?? ''}
                maxLength={350}
              />
              <Field
                name="area"
                label="Area"
                required={false}
                defaultValue={customer?.area ?? ''}
                maxLength={80}
              />
              <Field
                name="unitRate"
                label="Rate per meal (₹)"
                type="number"
                required={false}
                defaultValue={customer?.unitRate ?? ''}
                placeholder="Optional"
                min=".01"
                step=".01"
                max={99999999999}
              />
              <Field
                name="defaultQuantity"
                label="Default quantity"
                type="number"
                min={1}
                max={999999999}
                defaultValue={customer?.defaultQuantity ?? 1}
              />
              <label className="v-full">
                Notes (optional)
                <textarea
                  name="notes"
                  maxLength={1000}
                  defaultValue={customer?.notes ?? ''}
                  placeholder="Meal preferences or delivery instructions"
                  rows={2}
                />
              </label>
            </div>
          </section>
          {existing && (
            <>
              <section className="v-card v-group">
                <h2>
                  <CalendarRange size={19} />
                  Original subscription
                </h2>
                <div>
                  <Field
                    type="date"
                    name="joinedOn"
                    label="Original joining date"
                    value={joining}
                    max={data.today}
                    min="1900-01-01"
                    onChange={(e) => setJoining(e.target.value)}
                  />
                  <Field
                    type="date"
                    name="start"
                    label="Subscription start"
                    min={joining}
                    max={data.today}
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                  <Field
                    type="date"
                    name="expiry"
                    label="Expiry date"
                    min={start}
                  />
                  <Field
                    type="number"
                    name="planAmount"
                    label="Total plan amount (₹)"
                    value={price}
                    min="0"
                    step=".01"
                    onChange={(e) => setPrice(e.target.value)}
                  />
                  <Field
                    type="number"
                    name="totalUnits"
                    label="Total meals"
                    value={total}
                    min={1}
                    max={999999999}
                    onChange={(e) => setTotal(e.target.value)}
                  />
                  <Field
                    type="number"
                    name="consumedUnits"
                    label="Consumed meals"
                    value={used}
                    min={0}
                    max={total || 999999999}
                    onChange={(e) => setUsed(e.target.value)}
                  />
                </div>
              </section>
              <section className="v-card crm-payments">
                <h2>
                  <ReceiptText size={19} />
                  Previous payments
                </h2>
                <p>
                  Enter each payment once or enter the total as one payment.
                  Dates and references are optional.
                </p>
                {payments.map((row, i) => (
                  <div className="crm-payment" key={row.id}>
                    <Field
                      name={'amount' + i}
                      label="Amount (₹)"
                      type="number"
                      min={row.paidOn || row.reference.trim() ? 0.01 : 0}
                      step=".01"
                      placeholder="0"
                      value={row.amount}
                      required={!!row.paidOn || !!row.reference.trim()}
                      onChange={(e) =>
                        update(row.id, { amount: e.target.value })
                      }
                    />
                    <Field
                      name={'paidOn' + i}
                      label="Paid on"
                      type="date"
                      required={false}
                      min={joining}
                      max={yesterday}
                      value={row.paidOn}
                      onChange={(e) =>
                        update(row.id, { paidOn: e.target.value })
                      }
                    />
                    <Field
                      name={'reference' + i}
                      label="Reference"
                      required={false}
                      maxLength={100}
                      value={row.reference}
                      onChange={(e) =>
                        update(row.id, { reference: e.target.value })
                      }
                    />
                    <button
                      type="button"
                      aria-label={'Remove payment ' + (i + 1)}
                      onClick={() =>
                        setPayments(payments.filter((p) => p.id !== row.id))
                      }
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                ))}
                <button
                  className="v-link my-4"
                  type="button"
                  disabled={payments.length >= 100}
                  onClick={() =>
                    setPayments([
                      ...payments,
                      blankPayment((payments.at(-1)?.id ?? 0) + 1),
                    ])
                  }
                >
                  <Plus size={16} />
                  Add payment
                </button>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    name="advance"
                    label="Additional advance (₹)"
                    type="number"
                    required={false}
                    step=".01"
                    min="0"
                    value={advance}
                    onChange={(e) => setAdvance(e.target.value)}
                    placeholder="0"
                  />
                  <Field
                    name="priorBalance"
                    label="Earlier balance (₹)"
                    type="number"
                    required={false}
                    step=".01"
                    value={prior}
                    onChange={(e) => setPrior(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <p>
                  Exclude the payments above from the advance. For an older
                  balance, enter dues as positive and credit as negative. Leave
                  both blank if none.
                </p>
              </section>
            </>
          )}
        </fieldset>
        {existing && (
          <aside className="v-card crm-summary" aria-live="polite">
            <h2>Opening summary</h2>
            <div className="crm-meals">
              <Utensils size={19} />
              <span>Remaining meals</span>
              <strong>{remaining >= 0 ? remaining : 'Invalid'}</strong>
            </div>
            <dl>
              {[
                ['Plan amount', cents(price)],
                ['Earlier balance', cents(prior)],
                ['Previous payments', -paid],
                ['Additional advance', -cents(advance)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{currency(Number(value))}</dd>
                </div>
              ))}
            </dl>
            <div className="crm-net">
              <small>Opening balance</small>
              <strong>{currency(net)}</strong>
              <span>
                {net < 0
                  ? 'Advance credit'
                  : net > 0
                    ? 'Pending dues'
                    : 'Settled'}
              </span>
            </div>
            <p>
              Only the net balance carries forward. Past payments and consumed
              meals stay in the customer’s history.
            </p>
          </aside>
        )}
      </div>
      <div className="crm-save">
        <Notice error={error} />
        <Link prefetch={false} href={back}>Cancel</Link>
        <Button
          type="submit"
          disabled={busy || pending || (existing && remaining < 0)}
        >
          {busy || pending
            ? 'Saving…'
            : customer
              ? 'Save changes'
              : existing
                ? 'Import customer'
                : 'Save customer'}
          <ChevronRight size={16} />
        </Button>
      </div>
    </form>
  );
}
