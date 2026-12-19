import Link from 'next/link';
import { useState, useEffect } from 'react';
import {
  ArrowRight,
  Search,
  Users,
  UserPlus,
  UserCheck,
  UserRoundMinus,
  Palmtree,
  ScanQrCode,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { vendorApi } from '../types';
import { Resource, Pagination, Avatar, Badge } from './shared';
import {
  url,
  money,
  type Customer,
  type Page,
  type WorkspaceProps,
} from './types';

export function Directory({ data }: WorkspaceProps) {
  const [q, search] = useState(''),
    [area, setArea] = useState(''),
    [sort, setSort] = useState('NEWEST'),
    [status, filter] = useState('ALL');
  const [page, setPage] = useState(1),
    [limit, setLimit] = useState(10);
  const [terms, setTerms] = useState({ q: '', area: '' });
  useEffect(() => {
    const timer = setTimeout(() => {
      setTerms({ q, area });
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [q, area]);
  const path =
    vendorApi(data) +
    'customers?' +
    new URLSearchParams({
      ...terms,
      sort,
      status,
      page: String(page),
      limit: String(limit),
    });
  const { total, active, inactive, vacation } = data.customers;
  const options = [
    ['ALL', 'All customers', total, Users, 'mint'],
    ['ACTIVE', 'Active', active, UserCheck, 'mint'],
    ['INACTIVE', 'Inactive', inactive, UserRoundMinus, 'violet'],
    ['VACATION', 'On vacation', vacation, Palmtree, 'peach'],
  ] as const;
  function change(next: string) {
    filter(next);
    setPage(1);
  }
  function clear() {
    change('ALL');
    search('');
    setArea('');
    setSort('NEWEST');
  }
  return (
    <div className="crm">
      <div className="crm-stats">
        {options.map(([key, label, n, Icon, tone]) => (
          <button
            key={key}
            aria-pressed={status === key}
            className={'v-card ' + tone}
            onClick={() => change(key)}
          >
            <span className="v-icon">
              <Icon size={19} />
            </span>
            <span>
              {label}
              <strong>{n}</strong>
            </span>
          </button>
        ))}
      </div>
      <section className="v-card crm-list">
        <div className="crm-toolbar">
          <label className="crm-search">
            <Search size={17} />
            <input
              type="search"
              aria-label="Search customers"
              placeholder="Search name, phone or email"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <input
            aria-label="Filter by area"
            placeholder="Area"
            value={area}
            onChange={(e) => setArea(e.target.value)}
          />
          <select
            aria-label="Customer status filter"
            value={status}
            onChange={(e) => change(e.target.value)}
          >
            {options.map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
            <option value="ARCHIVED">Archived</option>
          </select>
          <select
            aria-label="Sort customers"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="NEWEST">Newest first</option>
            <option value="OLDEST">Oldest first</option>
            <option value="NAME_ASC">Name A–Z</option>
            <option value="NAME_DESC">Name Z–A</option>
          </select>
        </div>
        <Resource<Page<Customer>> path={path}>
          {(result) => (
            <>
              {result.items.length ? (
                <div role="table" aria-label="Customer list">
                  <div className="crm-table crm-head" role="row">
                    {[
                      'Customer',
                      'Area',
                      'Rate / unit',
                      'Default qty',
                      'Status',
                      '',
                    ].map((h) => (
                      <span role="columnheader" key={h}>
                        {h}
                      </span>
                    ))}
                  </div>
                  {result.items.map((c) => (
                    <div role="row" className="crm-table crm-record" key={c.id}>
                      <div role="cell" className="crm-person">
                        <Avatar name={c.name} />
                        <div>
                          <Link prefetch={false} href={url(data, c.id)}>{c.name}</Link>
                          <small>
                            {c.phone || c.email || 'No contact added'}
                          </small>
                        </div>
                      </div>
                      <span role="cell" className="crm-area">
                        {c.area || '—'}
                      </span>
                      <span role="cell" className="crm-rate">
                        {c.unitRate
                          ? money(c.unitRate, data.tenant.currency)
                          : 'Not set'}
                      </span>
                      <span role="cell" className="crm-qty">
                        {c.defaultQuantity}
                      </span>
                      <div role="cell">
                        <Badge customer={c} />
                      </div>
                      <span role="cell">
                        <ArrowRight size={17} />
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="v-empty">
                  <span className="v-icon">
                    <Users />
                  </span>
                  {!total && status === 'ALL' && !q && !area ? (
                    <>
                      <strong>Add your first customer</strong>Start a new
                      profile or bring over an existing plan and balance.
                      <Button asChild className="mt-3">
                        <Link prefetch={false} href={url(data, undefined, 'new')}>
                          <UserPlus size={17} />
                          Get started
                        </Link>
                      </Button>
                    </>
                  ) : (
                    <>
                      <strong>
                        {status === 'ARCHIVED'
                          ? 'No archived customers found'
                          : 'No matching customers'}
                      </strong>
                      <button className="v-link" onClick={clear}>
                        Clear filters
                      </button>
                    </>
                  )}
                </div>
              )}
              <div className="crm-footer">
                <label>
                  Rows{' '}
                  <select
                    aria-label="Rows per page"
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      setPage(1);
                    }}
                  >
                    {[5, 10, 20, 50].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <Pagination result={result} go={setPage} />
              </div>
            </>
          )}
        </Resource>
      </section>
      <div className="crm-callout">
        <ScanQrCode />
        <div>
          <strong>Connect a registered customer</strong>
          <p>
            Share your vendor code or QR. Review the request before linking
            their account.
          </p>
        </div>
        <Link prefetch={false}
          className="v-link"
          href={'/vendor?tenant=' + data.tenant.id + '&view=invite'}
        >
          Share invitation <ArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
}
