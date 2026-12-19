'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { send, feedback } from '@/lib/request';
import { Button } from '../ui/button';
import type { Customer } from '@/lib/session';
export function ProfileSettings({
  customer,
  api,
  request,
}: {
  customer: Customer;
  api?: string;
  request: (type: string, target?: string, address?: string) => void;
}) {
  const prefs = customer.customerPreferences,
    router = useRouter();
  const [addresses, set] = useState(prefs?.addresses || []),
    [meal, choose] = useState(prefs?.mealPreference || 'VEG'),
    [error, fail] = useState(''),
    [busy, save] = useState(false),
    [done, notice] = useState('');
  async function disconnect() {
    if (
      !confirm(
        'Disconnect from this vendor? You will lose access until reapproved. Service and dues continue. To stop service, request cancellation first.',
      )
    )
      return;
    save(true);
    try {
      await send(api + '/disconnect', { confirm: true });
      window.location.reload();
    } catch (e) {
      fail(feedback(e));
      save(false);
    }
  }
  return (
    <div className="ops">
      <form
        className="op-box"
        onSubmit={async (e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          save(true);
          notice('');
          fail('');
          try {
            await send('onboarding/customer/profile', {
              name: d.get('name'),
              phone: d.get('phone'),
              address: d.get('address'),
              city: d.get('city'),
              mealPreference: meal,
              customPreference: d.get('custom') || undefined,
              addresses: addresses.map((x) => x.trim()).filter(Boolean),
              billing: d.has('billing'),
              service: d.has('service'),
            });
            notice('Profile saved. You can now request a vendor change.');
            router.refresh();
          } catch (e) {
            fail(feedback(e));
          } finally {
            save(false);
          }
        }}
      >
        <h2>Personal details</h2>
        <div className="op-tools">
          <label>
            Full name
            <input required name="name" defaultValue={customer.name} />
          </label>
          <label>
            Mobile
            <input
              required
              type="tel"
              name="phone"
              defaultValue={customer.phone}
            />
          </label>
          <label>
            City
            <input required name="city" defaultValue={customer.customerCity} />
          </label>
        </div>
        <label>
          Default delivery address
          <input
            name="address"
            required
            defaultValue={customer.customerAddress}
          />
        </label>
        {addresses.map((v, i) => (
          <div key={i} className="op-bar">
            <label className="flex-1">
              Saved address {i + 1}
              <input
                minLength={5}
                value={v}
                onChange={(e) =>
                  set(addresses.map((a, n) => (i === n ? e.target.value : a)))
                }
              />
            </label>
            <button
              type="button"
              onClick={() => set(addresses.filter((_, n) => n !== i))}
            >
              Remove
            </button>
          </div>
        ))}
        <button
          className="self-start"
          type="button"
          disabled={addresses.length >= 8}
          onClick={() => set([...addresses, ''])}
        >
          + Add address
        </button>
        <div className="op-tools">
          <label>
            Food preference
            <select value={meal} onChange={(e) => choose(e.target.value)}>
              <option value="VEG">Vegetarian</option>
              <option value="NON_VEG">Non-vegetarian</option>
              <option value="CUSTOM">Custom</option>
            </select>
          </label>
          {meal === 'CUSTOM' && (
            <label>
              Preference details
              <input
                required
                name="custom"
                maxLength={80}
                defaultValue={prefs?.customPreference || ''}
              />
            </label>
          )}
        </div>
        <h2>Dashboard notifications</h2>
        <label className="flex gap-2">
          <input
            type="checkbox"
            name="billing"
            defaultChecked={prefs?.billing ?? true}
          />{' '}
          Payment reminders
        </label>
        <label className="flex gap-2">
          <input
            type="checkbox"
            name="service"
            defaultChecked={prefs?.service ?? true}
          />{' '}
          Service and support updates
        </label>
        {error && <p role="alert">{error}</p>}
        {done && <p role="status">{done}</p>}
        <Button disabled={busy}>
          {busy ? 'Saving…' : 'Save personal details'}
        </Button>
      </form>
      {api && (
        <section className="op-box">
          <h2>Delivery location for this vendor</h2>
          <p>
            Changes need vendor approval. Apply saved food preferences from a
            subscription on Home.
          </p>
          {[
            customer.customerAddress + ', ' + customer.customerCity,
            ...(prefs?.addresses || []),
          ].map((x, i) => (
            <div className="op-row" key={i}>
              <span>{x}</span>
              <button onClick={() => request('ADDRESS', undefined, x)}>
                Request this address
              </button>
            </div>
          ))}
        </section>
      )}
      <div className="op-box">
        <h2>Account security</h2>
        <div className="op-bar">
          <Link href="/forgot-password">Reset password by email</Link>
          <Link href="/sessions">Manage signed-in devices</Link>
          {api && (
            <button disabled={busy} onClick={disconnect}>
              Disconnect vendor
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
