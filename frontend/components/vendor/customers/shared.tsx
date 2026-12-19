import { useEffect, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, LoaderCircle } from 'lucide-react';
import { send, feedback } from '@/lib/request';
import { Notice } from '@/components/forms';
import { status, type Customer, type Page } from './types';

export function Resource<T>({
  path,
  children,
}: {
  path: string;
  children: (data: T) => ReactNode;
}) {
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{
    path: string;
    value?: T;
    error?: string;
  }>();
  useEffect(() => {
    let disposed = false;
    send(path, {}, 'GET')
      .then((value) => {
        if (!disposed) setResponse({ path, value });
      })
      .catch((e) => {
        if (!disposed) setResponse({ path, error: feedback(e) });
      });
    return () => {
      disposed = true;
    };
  }, [path, attempt]);
  if (response?.path === path && response.error)
    return (
      <div className="v-card space-y-3">
        <Notice error={response.error} />
        <button
          className="v-link"
          onClick={() => {
            setResponse(undefined);
            setAttempt((x) => x + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  if (response?.path !== path || !response.value)
    return (
      <div role="status" className="v-empty">
        <LoaderCircle className="animate-spin" />
        Loading records…
      </div>
    );
  return children(response.value);
}
export function Pagination({
  result,
  go,
}: {
  result: Page<unknown>;
  go: (n: number) => void;
}) {
  const { page, total, limit } = result;
  const first = (page - 1) * limit;
  return (
    <div className="crm-pages">
      <span>
        {first < total
          ? first + 1 + '–' + Math.min(total, first + limit) + ' of ' + total
          : '0 results'}
      </span>
      <button
        disabled={page <= 1}
        aria-label="Previous page"
        onClick={() => go(page - 1)}
      >
        <ChevronLeft size={16} />
      </button>
      <b>{page}</b>
      <button
        disabled={page * limit >= total}
        onClick={() => go(page + 1)}
        aria-label="Next page"
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
export function Avatar({ name }: { name: string }) {
  return (
    <span className="crm-avatar">
      {name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase()}
    </span>
  );
}
export function Badge({ customer }: { customer: Customer }) {
  const name = status(customer);
  return (
    <span className="crm-badge" data-state={name}>
      {name}
    </span>
  );
}
