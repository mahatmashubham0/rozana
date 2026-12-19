import { Button } from '@/components/ui/button';
import type { Statement } from './finance';
function periodEnd(start: string, period: string) {
  if (!start) return '';
  const d = new Date(start);
  if (period === 'WEEKLY') d.setUTCDate(d.getUTCDate() + 6);
  if (period === 'MONTHLY') d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return d.toISOString().slice(0, 10);
}
export function Actions({
  s,
  mode,
  busy,
  submit,
}: {
  s: Statement;
  mode: string;
  busy: boolean;
  submit: (path: string, body: Record<string, string>) => void;
}) {
  const today = s.today;
  if (!mode) return null;
  const invoice = mode === 'invoices',
    refund = mode === 'refunds',
    payment = mode === 'payments';
  return (
    <form
      key={mode}
      className="op-box"
      onSubmit={(e) => {
        e.preventDefault();
        const d = Object.fromEntries(
          [...new FormData(e.currentTarget)].filter(([, v]) => v),
        ) as Record<string, string>;
        if (invoice && d.period !== 'CUSTOM')
          d.end = periodEnd(d.start, d.period);
        if (refund && !confirm('Post a permanent refund entry?')) return;
        submit(mode, d);
      }}
    >
      <h2>
        {invoice
          ? 'Issue an invoice'
          : payment
            ? 'Record a payment'
            : refund
              ? 'Reverse or refund a receipt'
              : 'Adjust the account'}
      </h2>
      <div className="op-tools">
        {invoice ? (
          <>
            <label>
              Invoice period
              <select
                name="period"
                onChange={(e) => {
                  const end = e.currentTarget.form!.elements.namedItem(
                    'end',
                  ) as HTMLInputElement;
                  end.disabled = e.target.value !== 'CUSTOM';
                }}
              >
                <option>DAILY</option>
                <option>WEEKLY</option>
                <option>MONTHLY</option>
                <option>CUSTOM</option>
              </select>
            </label>
            <label>
              Start date
              <input
                type="date"
                name="start"
                required
                max={today}
                defaultValue={today}
              />
            </label>
            <label>
              Custom end
              <input
                type="date"
                name="end"
                required
                disabled
                max={today}
                defaultValue={today}
              />
            </label>
            <label>
              Due date
              <input type="date" name="due" defaultValue={today} required />
            </label>
          </>
        ) : (
          <>
            {refund && (
              <label>
                Receipt
                <select required name="paymentId">
                  <option value="">Choose payment</option>
                  {s.payments
                    .filter((p) => p.refundable !== '0.00')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.date} · {p.reference || p.method} · {p.refundable}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {!refund && !payment && (
              <label>
                Adjustment
                <select name="kind">
                  <option value="EXTRA">Additional charge</option>
                  <option value="DISCOUNT">Discount / credit</option>
                </select>
              </label>
            )}
            <label>
              Amount
              <input
                name="amount"
                required
                inputMode="decimal"
                pattern="[0-9]+([.][0-9]{1,2})?"
                placeholder="0.00"
              />
            </label>
            {payment ? (
              <>
                <label>
                  Method
                  <select name="method">
                    {['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'OTHER'].map(
                      (x) => (
                        <option key={x}>{x}</option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  Payment date
                  <input
                    type="date"
                    name="date"
                    max={today}
                    defaultValue={today}
                    required
                  />
                </label>
                <label>
                  Reference
                  <input name="reference" maxLength={100} />
                </label>
                <label>
                  Notes
                  <input name="notes" maxLength={300} />
                </label>
                <label>
                  Subscription
                  <select name="subscriptionId">
                    <option value="">General receipt</option>
                    {s.terms?.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Allocate
                  <select name="invoiceId">
                    <option value="">Oldest due first</option>
                    {s.invoices
                      .filter((i) => i.due !== '0.00')
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.number} · {x.due}
                        </option>
                      ))}
                  </select>
                </label>
              </>
            ) : (
              <label>
                Reason
                <input
                  name={refund ? 'reason' : 'description'}
                  required
                  minLength={3}
                  maxLength={200}
                />
              </label>
            )}
          </>
        )}
      </div>
      <div className="op-bar">
        <small>
          {invoice
            ? 'Use Monday for a week or day 1 for a month. Only unbilled lines are included.'
            : refund
              ? 'Use the remaining receipt value for a full reversal. Record a corrected payment separately.'
              : 'Excess funds are carried forward.'}
        </small>
        <Button disabled={busy}>
          {busy
            ? 'Saving…'
            : invoice
              ? 'Issue invoice'
              : payment
                ? 'Save payment'
                : refund
                  ? 'Post refund'
                  : 'Post adjustment'}
        </Button>
      </div>
    </form>
  );
}
