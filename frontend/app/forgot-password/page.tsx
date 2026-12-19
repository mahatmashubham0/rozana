import { AuthShell } from '@/components/brand';
import { AccountForm } from '@/components/forms';
import { googleAvailable } from '@/lib/session';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const initial = (await searchParams).error;
  return (
    <AuthShell>
      <AccountForm
        mode="forgot-password"
        initial={initial}
        ready={await googleAvailable()}
      />
    </AuthShell>
  );
}
