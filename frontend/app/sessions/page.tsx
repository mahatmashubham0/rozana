import Link from 'next/link';
import { identity, readApi, type Session } from '@/lib/session';
import { Workspace } from '@/components/workspace';
import { SignOut } from '@/components/workspace-actions';
export default async function Sessions() {
  const profile = await identity('/sessions');
  const list = await readApi<Session[]>('auth/sessions', '/sessions');
  return (
    <Workspace profile={profile}>
      <Link className="text-primary" href={profile.redirect}>
        ← Back to workspace
      </Link>
      <h1 className="my-6 text-3xl font-semibold">Active sessions</h1>
      <ul className="divide-y divide-teal-950/10 rounded-2xl bg-white px-6">
        {list.map((session) => (
          <li
            className="flex flex-wrap items-center justify-between gap-4 py-5"
            key={session.id}
          >
            <div className="min-w-0 max-w-lg">
              <p className="font-semibold">
                {session.current ? 'This device' : 'Other session'}
              </p>
              <p className="my-2 text-sm break-words text-slate-600">
                {session.userAgent || 'Unknown device'}
              </p>
              <p className="text-xs text-slate-500">
                Last sign-in or refresh ·{' '}
                {new Date(session.lastUsedAt).toUTCString()}
              </p>
            </div>
            {!session.current && <SignOut id={session.id} />}
          </li>
        ))}
      </ul>
    </Workspace>
  );
}
