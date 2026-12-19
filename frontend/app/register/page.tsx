import { AuthShell } from '@/components/brand';
import { AccountForm } from '@/components/forms';
import { googleAvailable } from '@/lib/session';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; role?: string }>;
}) {
  const { error: initial, role } = await searchParams;
  return (
    <AuthShell>
      <AccountForm
        mode="register"
        initialRole={role === 'customer' ? 'CUSTOMER' : 'VENDOR'}
        initial={initial}
        ready={await googleAvailable()}
      />
    </AuthShell>
  );
}
