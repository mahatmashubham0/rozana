import { AuthShell } from '@/components/brand';
import { AccountForm } from '@/components/forms';
import { authOptions } from '@/lib/session';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const initial = (await searchParams).error;
  const options = await authOptions();
  return (
    <AuthShell>
      <AccountForm
        mode="login"
        initial={initial}
        ready={options.google}
        recovery={options.recovery}
      />
    </AuthShell>
  );
}
