import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Inbox, Link2, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/forms';
import { feedback, send } from '@/lib/request';
import { timestamp, vendorApi } from '../types';
import { Avatar, Pagination, Resource } from './shared';
import { url, type Page, type RequestItem, type WorkspaceProps } from './types';

export function Requests({ data }: WorkspaceProps) {
  const router = useRouter();
  const [page, setPage] = useState(1),
    [version, reload] = useState(0),
    [busy, setBusy] = useState(false);
  const [review, setReview] = useState<{ id: string; approve: boolean } | null>(
    null,
  );
  const [error, setError] = useState(''),
    [done, setDone] = useState('');
  const [pending, startTransition] = useTransition();
  const path = vendorApi(data) + 'customers/requests';
  async function decide(item: RequestItem, approve: boolean) {
    setError('');
    setBusy(true);
    setDone('');
    const customerId = item.matches[0]?.id;
    try {
      await send(
        path + '/' + item.id + (approve ? '/approve' : '/reject'),
        approve ? (customerId ? { customerId } : { create: true }) : {},
        'PATCH',
      );
      setDone(approve ? 'Customer connected.' : 'Request rejected.');
      setReview(null);
      reload((n) => n + 1);
      setPage(1);
      startTransition(() => router.refresh());
    } catch (e) {
      setError(feedback(e));
    } finally {
      setBusy(false);
    }
  }
  function choose(id: string, approve: boolean) {
    setError('');
    setDone('');
    setReview({ id, approve });
  }
  return (
    <div className="crm crm-requests">
      <p>
        Check the customer’s identity before connecting a registered account.
        Matching details are suggestions only.
      </p>
      {done && (
        <div role="status" className="v-link">
          <Check size={18} />
          {done}
        </div>
      )}
      <Resource<Page<RequestItem>> key={version} path={path + '?page=' + page}>
        {(result) => (
          <>
            {!result.total && (
              <div className="v-card v-empty">
                <Inbox />
                <strong>No pending requests</strong>Share your invitation to
                receive customer requests.
                <Link prefetch={false}
                  className="v-link mt-2"
                  href={'/vendor?tenant=' + data.tenant.id + '&view=invite'}
                >
                  Open invitations
                </Link>
              </div>
            )}
            {result.items.map((item) => {
              const [match] = item.matches;
              const conflict =
                item.matches.length > 1 || match?.archived || match?.linked;
              return (
                <section className="v-card" key={item.id}>
                  <div className="crm-person">
                    <Avatar name={item.user.name} />
                    <div>
                      <strong>{item.user.name}</strong>
                      <small>
                        {item.user.phone} · {item.user.email}
                      </small>
                      <small>
                        {[item.user.customerAddress, item.user.customerCity]
                          .filter(Boolean)
                          .join(', ')}
                      </small>
                    </div>
                    <small>
                      {timestamp(item.updatedAt, data.tenant.timezone)}
                    </small>
                  </div>
                  <div className="crm-matches">
                    {item.matches.length === 0
                      ? 'No matching customer. Approving will create a fresh profile.'
                      : item.matches.map((m) => (
                          <div key={m.id}>
                            <Link2 size={16} />
                            <span>
                              Matching profile ·{' '}
                              <Link prefetch={false}
                                className="underline"
                                href={url(data, m.id)}
                              >
                                {m.name}
                              </Link>{' '}
                              · {m.phone}
                            </span>
                          </div>
                        ))}
                    {conflict && (
                      <p>
                        {item.matches.length > 1
                          ? 'Resolve the conflicting phone and email matches before linking.'
                          : match.archived
                            ? 'Restore the customer before approving.'
                            : 'This profile is connected to another account.'}
                      </p>
                    )}
                  </div>
                  {review?.id === item.id ? (
                    <div className="crm-confirm">
                      <p>
                        {review.approve
                          ? match
                            ? 'Connect this account to ' +
                              match.name +
                              ' and retain their history?'
                            : 'Create a customer profile and connect this account?'
                          : 'Reject this request? The customer may apply again.'}
                      </p>
                      <Notice error={error} />
                      <div>
                        <button disabled={busy} onClick={() => setReview(null)}>
                          Cancel
                        </button>
                        <Button
                          disabled={busy || pending}
                          onClick={() => decide(item, review.approve)}
                        >
                          {busy
                            ? 'Saving…'
                            : review.approve
                              ? 'Confirm approval'
                              : 'Confirm rejection'}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="crm-save">
                      <button
                        disabled={busy}
                        onClick={() => choose(item.id, false)}
                      >
                        Reject
                      </button>
                      <Button
                        disabled={busy || conflict}
                        onClick={() => choose(item.id, true)}
                      >
                        {match ? 'Link and approve' : 'Add and approve'}
                      </Button>
                    </div>
                  )}
                </section>
              );
            })}
            {result.total > result.limit && (
              <Pagination
                go={(n) => {
                  setPage(n);
                  setReview(null);
                }}
                result={result}
              />
            )}
          </>
        )}
      </Resource>
    </div>
  );
}
