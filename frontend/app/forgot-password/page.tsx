import { AuthShell } from '@/components/brand';
import { AccountForm } from '@/components/forms';
import Link from 'next/link';
import { authOptions } from '@/lib/session';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const initial = (await searchParams).error;
  const options = await authOptions();
  if (!options.recovery) {
    return (
      <AuthShell>
        <h1 className="text-2xl font-semibold">Email recovery is unavailable</h1>
        <p className="my-4 text-muted-foreground">
          This preview cannot send password reset links.
        </p>
        <Link className="font-semibold text-primary" href="/login">Back to sign in</Link>
      </AuthShell>
    );
  }
  return (
    <AuthShell>
      <AccountForm
        mode="forgot-password"
        initial={initial}
        ready={options.google}
      />
    </AuthShell>
  );
}
