import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { Brand } from './brand';
import { SignOut } from './workspace-actions';
import type { Profile } from '@/lib/session';

export function Workspace({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="border-b border-teal-950/10 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-5">
          <Link href="/continue">
            <Brand />
          </Link>
          <nav className="flex items-center gap-4 text-sm font-semibold">
            <Link
              className="flex items-center gap-1 text-primary"
              href="/sessions"
            >
              <ShieldCheck size={17} />
              Sessions
            </Link>
            <SignOut />
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-10 sm:py-16">
        <p className="mb-6 text-sm text-slate-600 break-all">
          {profile.user.email}
        </p>
        {children}
      </main>
    </>
  );
}
