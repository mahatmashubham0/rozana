import { notFound } from 'next/navigation';
import { AuthShell } from '@/components/brand';
import { InviteEntry } from './invite-entry';
export default async function Join({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  if (!/^[a-zA-Z0-9_-]{4,32}$/.test(code)) notFound();
  return (
    <AuthShell>
      <InviteEntry code={code} />
    </AuthShell>
  );
}
