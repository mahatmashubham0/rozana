import { marketing } from '@/lib/marketing';
import { Measurement } from '@/components/marketplace/measurement';
import { redirect } from 'next/navigation';
import { identity, readApi } from '@/lib/session';
import { platformName } from '@/lib/platform';
import { VendorWorkspace } from '@/components/vendor/workspace';
import type { Dashboard } from '@/components/vendor/types';
import '@fontsource-variable/manrope';
import './vendor.css';
import './marketplace.css';
import './customers.css';
import './subscriptions.css';
export default async function VendorPage({
  searchParams,
}: {
  searchParams: Promise<{
    tenant?: string;
    view?: string;
    customer?: string;
    subscription?: string;
    plan?: string;
    mode?: string;
  }>;
}) {
  const {
    tenant: id,
    view,
    customer,
    subscription,
    plan,
    mode,
  } = await searchParams;
  const tab =
    typeof view === 'string' &&
    /^(settings|invite|notices|profile|customers|requests|plans|subscriptions|menus|deliveries|billing|support|marketplace|meal-requests)$/.test(
      view,
    )
      ? '&view=' + view
      : '';
  const customerPart =
    typeof customer === 'string' && /^[a-f0-9-]{36}$/.test(customer)
      ? '&customer=' + customer
      : '';
  const subPart =
    typeof subscription === 'string' && /^[a-f0-9-]{36}$/.test(subscription)
      ? '&subscription=' + subscription
      : '';
  const planPart =
    typeof plan === 'string' && /^[a-f0-9-]{36}$/.test(plan)
      ? '&plan=' + plan
      : '';
  const modePart = mode === 'edit' || mode === 'new' ? '&mode=' + mode : '';
  const back = id
    ? '/vendor?tenant=' +
      id +
      tab +
      customerPart +
      subPart +
      planPart +
      modePart
    : '/continue';
  const profile = await identity(back);
  const vendors = profile.workspaces.filter(
    (w) => w.kind === 'VENDOR' && ['OWNER', 'MANAGER'].includes(w.status),
  );
  if (!id || !vendors.some((v) => v.id === id)) redirect(profile.redirect);
  const data = await readApi<Dashboard>('vendors/' + id + '/dashboard', back);
  const tracking = marketing();
  return (
    <>
      {tracking.enabled && <Measurement codes={tracking.codes} privateSignup />}
      <VendorWorkspace
        key={id}
        data={data}
        profile={profile}
        vendors={vendors}
        brand={platformName}
      />
    </>
  );
}
