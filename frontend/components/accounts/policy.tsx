import type { Rules } from './types';
import { toPaise } from './types';
import { Settings2 } from 'lucide-react';
export function CreditPolicy({
  rules,
  change,
}: {
  rules: Rules;
  change: (value: Rules) => void;
}) {
  const toggle = (key: keyof Rules, label: string) => (
    <label className="flex items-center gap-2 text-sm font-medium">
      <input
        type="checkbox"
        className="size-4 accent-[#00796B]"
        checked={!!rules[key]}
        onChange={(e) => change({ ...rules, [key]: e.target.checked })}
      />
      {label}
    </label>
  );
  const field = (
    key: keyof Rules,
    label: string,
    limit: number,
    cash = false,
  ) => (
    <label className="grid gap-1 text-xs font-semibold">
      {label}
      <input
        className="sub-input"
        type="number"
        step={cash ? '0.01' : 1}
        min={0}
        max={limit}
        defaultValue={Number(rules[key]) / (cash ? 100 : 1)}
        onChange={(e) => {
          const v = e.target.value;
          if (e.target.validity.valid)
            change({ ...rules, [key]: cash ? toPaise(v || '0') : Number(v) });
        }}
      />
    </label>
  );
  return (
    <section className="v-card space-y-5">
      <div className="flex items-center gap-2">
        <Settings2 className="text-primary" size={19} />
        <h2>Credits & payment rules</h2>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="grid content-start gap-3">
          <h3 className="font-semibold">Approval & delivery</h3>
          {field('minimumPaise', 'Minimum advance (₹)', 99999999999, true)}
          {toggle('approvePartial', 'Require approval for partial payments')}
          {toggle('requireOtp', 'Require customer code at delivery')}
          {toggle('allowPause', 'Customers can pause and resume')}
          {toggle('extendPause', 'Extend expiry by paused days')}
          <p className="text-xs text-slate-500">
            The full allowance unlocks once the approval and advance
            requirements are met.
          </p>
        </div>
        <div className="grid content-start gap-3">
          <h3 className="font-semibold">Expiry & renewal</h3>
          <label className="grid gap-1 text-xs font-semibold">
            Unused meals
            <select
              className="sub-input"
              value={rules.unused}
              onChange={(e) => change({ ...rules, unused: e.target.value })}
            >
              <option value="MONEY">Deduct value from next bill</option>
              <option value="EXPIRE">Expire unused meals</option>
              <option value="LIMITED">Carry up to a limit</option>
              <option value="FULL">Carry all remaining meals</option>
            </select>
          </label>
          {rules.unused === 'LIMITED' &&
            field('carryLimit', 'Maximum meals carried', 999999)}
          <div className="grid grid-cols-2 gap-3">
            {field('graceDays', 'Grace days', 365)}
            {rules.unused !== 'EXPIRE' &&
              field('adjustmentDays', 'Renew within (days)', 365)}
          </div>
          <p className="text-xs text-slate-500">
            Grace extends the time to use remaining meals. Renewal eligibility
            starts after grace.
          </p>
        </div>
      </div>
      <div className="space-y-3 border-t border-slate-200 pt-4">
        <h3 className="font-semibold">Extra deliveries</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {field(
            'extraLimit',
            'Maximum extra meals · 0 disables extras',
            999999,
          )}
          {field(
            'extraPricePaise',
            'Price per extra meal (₹) · 0 uses slot rate',
            9999999,
            true,
          )}
        </div>
        {toggle('approveExtra', 'Require vendor approval for extra units')}
        {toggle('billAtRenewal', 'Bill extra units at renewal or cancellation')}
      </div>
    </section>
  );
}
