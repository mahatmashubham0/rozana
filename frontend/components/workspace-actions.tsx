'use client';
import { useState, useEffect, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Scan } from './customer/scan';
import { LogOut } from 'lucide-react';
import { Button } from './ui/button';
import { Field, Notice } from './forms';
import { feedback, send } from '@/lib/request';

export function SignOut({ id }: { id?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function logout() {
    setBusy(true);
    setError('');
    try {
      if (id) {
        await send('auth/sessions/' + id, {}, 'DELETE');
        router.refresh();
      } else {
        await send('auth/logout');
        location.replace('/login');
      }
    } catch (err) {
      setError(feedback(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button
        disabled={busy}
        onClick={logout}
        className="flex items-center gap-1 text-sm font-semibold text-primary"
      >
        <LogOut size={16} />
        {busy ? 'Signing out…' : id ? 'Revoke' : 'Sign out'}
      </button>
      <Notice error={error} />
    </div>
  );
}

export function Connect() {
  const [code, setCode] = useState('');
  useEffect(() => {
    const saved = sessionStorage.getItem('vendor-invitation');
    if (saved) {
      setCode(saved);
      sessionStorage.removeItem('vendor-invitation');
    }
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError('');

    try {
      await send('onboarding/connections', {
        joinCode: new FormData(form).get('joinCode'),
      });
      // Reload the server-rendered workspace list even when this page was just reached via onboarding.
      window.location.reload();
    } catch (err) {
      setError(feedback(err));
      setBusy(false);
    }
  }
  return (
    <form
      className="space-y-4 rounded-2xl border border-teal-950/10 bg-white p-6"
      onSubmit={submit}
    >
      <h2 className="text-xl font-semibold">Connect to a vendor</h2>
      <p className="text-sm text-slate-600">
        Enter the code shared by your tiffin provider. New connections require
        approval.
      </p>
      <Scan setCode={setCode} fail={setError} />
      <Field
        label="Vendor code"
        name="joinCode"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Enter code"
        minLength={4}
        maxLength={32}
      />
      <Notice error={error} />
      <Button disabled={busy}>
        {busy ? 'Sending…' : 'Request connection'}
      </Button>
    </form>
  );
}
