import { ResumeChoice } from '../marketplace/choices';
import { RequestHistory } from '../marketplace/checkout';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { identity, readApi, type Customer } from '@/lib/session';
import { Connect, SignOut } from '@/components/workspace-actions';
import { CustomerHub } from './hub';

export async function CustomerContent({
  initialTab,
  back,
}: {
  initialTab: 'Home' | 'Meals' | 'Profile';
  back: string;
}) {
  const profile = await identity(back);
  if (!profile.user.customerReadyAt) redirect(profile.redirect);
  const customer = await readApi<Customer>('onboarding/customer', back);
  const links = [
    ...profile.workspaces.filter((w) => w.kind === 'CUSTOMER'),
    ...(profile.inactiveConnections ?? []),
  ];
  const activeLinks = links.filter((w) => w.status === 'ACTIVE');
  return (
    <main className="m-account">
      {back === '/customer' && <ResumeChoice />}
      <div className="m-width">
        <div className="flex justify-between items-center">
          <div>
            <p className="text-sm font-semibold text-primary">
              Customer dashboard
            </p>
          </div>
          <SignOut />
        </div>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight break-words">
          Welcome, {customer.name}
        </h1>
        <p className="mt-3 break-words text-slate-600">
          {customer.customerAddress}, {customer.customerCity}
        </p>
        <details className="my-5" open={!activeLinks.length}>
          <summary className="font-semibold cursor-pointer text-primary text-sm">
            My vendors · {activeLinks.length} connected · Add a vendor
          </summary>
          <div className="mt-4 grid items-start gap-5 md:grid-cols-2">
            <section className="rounded-2xl border border-teal-950/10 bg-white p-6">
              <h2 className="mb-4 text-xl font-semibold">My vendors</h2>
              {!links.length && (
                <p className="text-sm text-slate-600">
                  You haven’t connected to a vendor yet.
                </p>
              )}
              {links.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-2 border-t border-slate-100 py-4"
                >
                  <span className="min-w-0 break-words">{v.name}</span>
                  <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-primary">
                    {v.status === 'ACTIVE' ? 'Approved' : v.status}
                  </span>
                </div>
              ))}
            </section>
            <Connect />
          </div>
        </details>
        <RequestHistory />
        <CustomerHub
          initialTab={initialTab}
          vendors={activeLinks}
          customer={customer}
        />
        {profile.redirect.startsWith('/vendor') && (
          <Link href={profile.redirect} className="mt-4 block text-primary">
            Vendor dashboard →
          </Link>
        )}
      </div>
    </main>
  );
}
