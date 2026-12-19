import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/brand';
import { AccountForm } from '@/components/forms';
import { identity } from '@/lib/session';

export default async function Page() {
  const profile = await identity();
  if (profile.redirect !== '/onboarding/customer') redirect(profile.redirect);
  return (
    <AuthShell>
      <AccountForm mode="customer" name={profile.user.name} />
    </AuthShell>
  );
}
