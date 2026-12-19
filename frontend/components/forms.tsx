'use client';
import { completedSignup } from '@/lib/marketing/events';
import Link from 'next/link';
import { useState, type ComponentProps, type FormEvent } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  Store,
  UserRound,
  CheckCircle2,
  Utensils,
  Milk,
  Droplet,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { send, feedback } from '@/lib/request';

type Mode =
  | 'register'
  | 'login'
  | 'forgot-password'
  | 'reset-password'
  | 'vendor'
  | 'customer';
const labels = {
  register: [
    'Create your account',
    'Choose how you want to get started.',
    'Create account',
  ],
  login: ['Welcome back', 'Sign in to your workspace.', 'Sign in'],
  'forgot-password': [
    'Forgot your password?',
    'Enter your account email to request a password reset link.',
    'Send reset link',
  ],
  'reset-password': [
    'Choose a new password',
    'Use a unique password of at least 12 characters.',
    'Reset password',
  ],
  vendor: [
    'Set up your business',
    'Add your tiffin service details to finish registration.',
    'Open vendor dashboard',
  ],
  customer: [
    'Complete your profile',
    'Tell us where you would like your meals delivered.',
    'Open customer dashboard',
  ],
};
const messages: Record<string, string> = {
  google:
    'Google sign-in was cancelled or could not be verified. Please try again.',
  existing:
    'This email already has an account. Use the original sign-in method.',
  signup: 'Choose Vendor or Customer on the registration page first.',
};
export function Field({
  label,
  name,
  ...props
}: ComponentProps<'input'> & { label: string; name: string }) {
  const [visible, setVisible] = useState(false);
  const secret = props.type === 'password';
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <Input
          id={name}
          name={name}
          required
          {...props}
          type={visible ? 'text' : props.type}
          className={secret ? 'pr-12' : ''}
        />
        {secret && (
          <button
            type="button"
            aria-label={visible ? 'Hide ' + label : 'Show ' + label}
            onClick={() => setVisible(!visible)}
            className="absolute inset-y-0 right-0 px-4 text-slate-500"
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
    </div>
  );
}
export function Notice({ error }: { error: string }) {
  return error ? (
    <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
      {error}
    </p>
  ) : null;
}
function GoogleButton({ ready, role }: { ready: boolean; role: string }) {
  return (
    <div className="mt-6">
      <Button
        type="button"
        variant="outline"
        disabled={!ready}
        onClick={() =>
          window.location.assign(
            '/api/auth/google' + (role ? '?role=' + role : ''),
          )
        }
        className="w-full border-slate-200 text-foreground"
      >
        <svg aria-hidden width="19" height="19" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.99.66-2.25 1.06-3.71 1.06-2.87 0-5.3-1.94-6.17-4.55H2.14v2.84A11 11 0 0 0 12 23Z"
          />
          <path
            fill="#FBBC05"
            d="M5.83 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.14a11 11 0 0 0 0 9.86Z"
          />
          <path
            fill="#EA4335"
            d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.55 10.55 0 0 0 12 1 11 11 0 0 0 2.14 7.07l3.69 2.84A6.56 6.56 0 0 1 12 5.36Z"
          />
        </svg>
        Continue with Google
      </Button>
      {!ready && (
        <p className="mt-2 text-center text-xs text-slate-500">
          Google sign-in is unavailable on this server.
        </p>
      )}
      <div className="my-5 flex items-center gap-4 text-xs text-slate-500">
        <hr className="grow border-slate-200" />
        or use email
        <hr className="grow border-slate-200" />
      </div>
    </div>
  );
}
export function AccountForm({
  initialRole = 'VENDOR',
  mode,
  ready = false,
  recovery = true,
  initial = '',
  name = '',
}: {
  mode: Mode;
  initialRole?: 'CUSTOMER' | 'VENDOR';
  ready?: boolean;
  recovery?: boolean;
  initial?: string;
  name?: string;
}) {
  const [role, setRole] = useState<string>(initialRole);
  const [error, setError] = useState(
    Object.hasOwn(messages, initial) ? messages[initial] : '',
  );
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const login = mode === 'login',
    register = mode === 'register',
    setup = mode === 'vendor' || mode === 'customer',
    reset = mode === 'reset-password';
  const [title, description, action] = labels[mode];
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      if (register) body.role = role;
      if (mode === 'vendor') body.serviceType = 'TIFFIN';
      if (reset) {
        body.token =
          new URLSearchParams(location.hash.slice(1)).get('token') || '';
        if (!body.token)
          throw Error('Open the full link from your password reset email.');
        if (body.password !== body.confirm)
          throw Error('The passwords do not match.');
        delete body.confirm;
      }
      for (const key of ['area', 'gstNumber', 'upiId'])
        if (!body[key]?.trim()) delete body[key];
      const data = await send((setup ? 'onboarding/' : 'auth/') + mode, body);
      if (setup && data?.redirect) completedSignup();
      if (data?.redirect) {
        window.location.replace(data.redirect);
        return;
      }
      if (reset) history.replaceState(null, '', location.pathname);
      setDone(
        data?.message || 'Password updated. Sign in with your new password.',
      );
    } catch (err) {
      setError(feedback(err));
    }
    setBusy(false);
  }
  if (done)
    return (
      <div role="status">
        <CheckCircle2 className="mb-5 text-primary" size={44} />
        <h1 className="text-3xl font-semibold">
          {reset ? 'Password updated' : 'Check your inbox'}
        </h1>
        <p className="my-5 text-slate-600">{done}</p>
        <Button asChild>
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  return (
    <>
      <h1 className="text-[clamp(28px,4vw,36px)] leading-tight font-semibold tracking-tight">
        {title}
      </h1>
      <p className="mt-2 text-[15px] text-slate-600">{description}</p>
      {register && (
        <div
          className="mt-5 grid grid-cols-2 gap-3"
          role="group"
          aria-label="Account type"
        >
          {(['VENDOR', 'CUSTOMER'] as const).map((r) => (
            <button
              type="button"
              key={r}
              disabled={busy}
              aria-pressed={role === r}
              onClick={() => setRole(r)}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-3 text-sm font-semibold aria-pressed:border-primary aria-pressed:bg-teal-50 aria-pressed:text-primary"
            >
              {r === 'VENDOR' ? <Store size={18} /> : <UserRound size={18} />}
              {r === 'VENDOR' ? 'Vendor' : 'Customer'}
            </button>
          ))}
        </div>
      )}
      {(login || register) && (
        <GoogleButton ready={ready} role={register ? role : ''} />
      )}
      <form
        onSubmit={submit}
        className={setup || reset || mode === 'forgot-password' ? 'mt-6' : ''}
      >
        <fieldset className="space-y-4" disabled={busy}>
          {mode === 'vendor' && (
            <div>
              <p className="mb-2 text-sm font-medium">Business type</p>
              <div className="grid grid-cols-3 gap-2">
                {['Tiffin', 'RO Water', 'Milk'].map((type, i) => {
                  const Icon = [Utensils, Droplet, Milk][i];
                  return (
                    <label
                      key={type}
                      className={
                        'flex flex-col items-center gap-1 rounded-xl border py-3 text-xs font-medium ' +
                        (i
                          ? 'border-slate-200 text-slate-500'
                          : 'border-primary bg-teal-50 text-primary')
                      }
                    >
                      <input
                        type="radio"
                        aria-label={type}
                        className="sr-only"
                        disabled={i > 0}
                        checked={!i}
                        readOnly
                      />
                      <Icon size={20} />
                      {type}
                      <small>{i ? 'Coming soon' : 'Selected'}</small>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
          {mode === 'vendor' && (
            <Field
              label="Business name"
              name="businessName"
              minLength={2}
              maxLength={100}
              placeholder="Your tiffin service"
              autoComplete="organization"
            />
          )}
          {(register || setup) && (
            <Field
              label={mode === 'vendor' ? 'Owner name' : 'Full name'}
              name="name"
              autoComplete="name"
              placeholder="Your full name"
              minLength={2}
              maxLength={80}
              defaultValue={name}
            />
          )}
          {setup ? (
            <>
              <Field
                label="Phone number"
                name="phone"
                type="tel"
                autoComplete="tel"
                placeholder="+919876543210"
                pattern="[+]?[0-9]{8,15}"
                title="8 to 15 digits, optionally starting with +"
              />
              <Field
                label={
                  mode === 'vendor' ? 'Business address' : 'Delivery address'
                }
                name="address"
                autoComplete="street-address"
                minLength={5}
                maxLength={250}
                placeholder="Street, building and unit"
              />
              <div
                className={mode === 'vendor' ? 'grid grid-cols-2 gap-3' : ''}
              >
                {mode === 'vendor' && (
                  <Field
                    label="Area (optional)"
                    name="area"
                    required={false}
                    maxLength={80}
                  />
                )}
                <Field
                  label="City"
                  name="city"
                  minLength={2}
                  maxLength={80}
                  autoComplete="address-level2"
                />
              </div>
              {mode === 'vendor' && (
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-primary">
                    GST and UPI details (optional)
                  </summary>
                  <div className="mt-3 grid gap-3">
                    <Field
                      label="GST number"
                      name="gstNumber"
                      required={false}
                      pattern="[A-Z0-9]{15}"
                    />
                    <Field
                      label="UPI ID"
                      name="upiId"
                      required={false}
                      placeholder="business@bank"
                    />
                  </div>
                </details>
              )}
            </>
          ) : (
            <>
              {!reset && (
                <Field
                  name="email"
                  label="Email address"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  placeholder="you@example.com"
                />
              )}
              {(login || register || reset) && (
                <Field
                  label={reset ? 'New password' : 'Password'}
                  type="password"
                  name="password"
                  placeholder={
                    login ? 'Enter your password' : 'At least 12 characters'
                  }
                  autoComplete={login ? 'current-password' : 'new-password'}
                  minLength={login ? 1 : 12}
                  maxLength={128}
                />
              )}
              {reset && (
                <Field
                  label="Confirm password"
                  type="password"
                  name="confirm"
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                />
              )}
              {login && !recovery && (
                <p className="text-sm text-muted-foreground">
                  Email recovery is unavailable in this preview.
                </p>
              )}
              {login && recovery && (
                <div className="text-right">
                  <Link
                    className="text-sm font-semibold text-primary hover:underline"
                    href="/forgot-password"
                  >
                    Forgot password?
                  </Link>
                </div>
              )}
            </>
          )}
          <Notice error={error} />
          <Button type="submit" className="mt-1 w-full">
            {busy ? (
              <>
                <LoaderCircle size={18} className="animate-spin" />
                Please wait…
              </>
            ) : (
              <>
                {action}
                <ArrowRight size={17} />
              </>
            )}
          </Button>
        </fieldset>
      </form>
      <div className="mt-7 text-center text-sm text-slate-600">
        {setup ? (
          <button
            className="text-primary"
            onClick={async () => {
              try {
                await send('auth/logout');
                location.replace('/login');
              } catch (err) {
                setError(feedback(err));
              }
            }}
          >
            Sign out
          </button>
        ) : (
          <>
            {login ? 'New here? ' : register ? 'Already have an account? ' : ''}
            <Link
              href={login ? '/register' : '/login'}
              className="font-semibold text-primary hover:underline"
            >
              {login
                ? 'Create an account'
                : register
                  ? 'Sign in'
                  : 'Back to sign in'}
            </Link>
          </>
        )}
      </div>
    </>
  );
}
