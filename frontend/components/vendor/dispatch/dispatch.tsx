'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Truck,
  CheckCheck,
  MapPin,
  Phone,
  Navigation,
  RotateCw,
  History,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { send, feedback } from '@/lib/request';
import { vendorApi, type Dashboard } from '../types';
import { commit, loadQueue, type Pending } from './queue';
type Stop = {
  id: string;
  name: string;
  address?: string;
  area?: string;
  phone?: string;
};
type Row = Stop & {
  customerId: string;
  quantity: string;
  unit: string;
  position?: number;
  route?: string;
  slot: string;
  status: string;
  otp: boolean;
  notes?: string;
  delivery?: { actualQuantity: string; proofUrl?: string; notes?: string };
};
type Day = {
  day: string;
  items: Row[];
  areas: string[];
  slots: string[];
  total: number;
  stats: {
    scheduled: number;
    pending: number;
    completed: number;
    failed: number;
    prepare: number;
    deliver: number;
  };
};
type Route = {
  id: string;
  name: string;
  area?: string;
  routeStops: { customerId: string }[];
};
type Directory = { routes: Route[]; customers: Stop[] };
const links = (r: Stop) => (
  <span className="flex gap-3 text-primary">
    {r.address && (
      <a
        aria-label={'Navigate to ' + r.name}
        target="_blank"
        rel="noreferrer"
        href={
          'https://www.google.com/maps/dir/?api=1&destination=' +
          encodeURIComponent([r.address, r.area].filter(Boolean).join(', '))
        }
      >
        <Navigation size={17} />
      </a>
    )}
    {r.phone && (
      <a
        aria-label={'Call ' + r.name}
        href={'tel:' + r.phone.replace(/[^+0-9]/g, '')}
      >
        <Phone size={17} />
      </a>
    )}
  </span>
);
export function Dispatch({ data, actor }: { data: Dashboard; actor: string }) {
  const api = vendorApi(data) + 'dispatch',
    queueKey = 'razona:dispatch:' + actor + ':' + data.tenant.id;
  const [view, setView] = useState('Stops'),
    [result, setResult] = useState<Day>(),
    [directory, setDirectory] = useState<Directory>({
      routes: [],
      customers: [],
    });
  const [filter, setFilter] = useState({
      date: data.today,
      slot: '',
      q: '',
      area: '',
      status: '',
      sort: 'slot',
      routeId: '',
      customerId: '',
    }),
    [page, setPage] = useState(1);
  const [selected, select] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [version, refresh] = useState(0),
    [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState<Pending[]>([]),
    [online, setOnline] = useState(true),
    lock = useRef(false);
  const [history, setHistory] = useState<
    { action: string; createdAt: string; details: { reason?: string } }[]
  >([]);
  const [editing, edit] = useState<Row>(),
    [action, choose] = useState('DELIVERED');
  const [routeId, route] = useState(''),
    [name, setName] = useState(''),
    [area, setArea] = useState(''),
    [ids, setIds] = useState<string[]>([]);
  const sync = useCallback(async () => {
    if (lock.current || !navigator.onLine) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      let queue = loadQueue(queueKey);
      while (queue.length) {
        const job = queue[0];
        await send(api + '/mark', { items: job.items });
        queue = commit(
          queueKey,
          loadQueue(queueKey).filter(
            (x) => x.items[0].operationKey !== job.items[0].operationKey,
          ),
        );
        setJobs(queue);
        refresh((v) => v + 1);
      }
    } catch (e) {
      setError(feedback(e));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }, [api, queueKey]);
  useEffect(() => {
    const connected = () => {
      setOnline(true);
      void sync();
      refresh((v) => v + 1);
    };
    const disconnected = () => setOnline(false);
    setOnline(navigator.onLine);
    setJobs(loadQueue(queueKey));
    void sync();
    window.addEventListener('online', connected);
    window.addEventListener('offline', disconnected);
    return () => {
      window.removeEventListener('online', connected);
      window.removeEventListener('offline', disconnected);
    };
  }, [queueKey, sync]);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => {
      if (!navigator.onLine) return;
      setLoading(true);
      try {
        await send(api + '/prepare', { date: filter.date });
        const params = new URLSearchParams({
          ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)),
          page: String(page),
        });
        const [rows, options] = await Promise.all([
          send(api + '?' + params, {}, 'GET'),
          send(api + '/routes', {}, 'GET'),
        ]);
        if (live) {
          setResult(rows);
          setDirectory(options);
          select([]);
        }
      } catch (e) {
        if (live) setError(feedback(e));
      } finally {
        if (live) setLoading(false);
      }
    }, 180);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [api, filter, page, version]);
  function change(k: string, v: string) {
    setFilter((old) => ({ ...old, [k]: v }));
    setPage(1);
    select([]);
    setError('');
  }
  function schedule(keys: string[], status: string, form?: FormData) {
    if (!result || !keys.length || busy) return;
    const field = (name: string) =>
      String(form?.get(name) || '').trim() || undefined;
    const past = result.day < data.today;
    if (
      past &&
      !window.confirm('Record this operation for ' + result.day + '?')
    )
      return;
    const items = keys.map((occurrenceId) => ({
      occurrenceId,
      status,
      operationKey: crypto.randomUUID(),
      confirmPast: past,
      quantity: field('qty') ? Number(field('qty')) : undefined,
      reason: field('reason'),
      otp: field('otp'),
      proofUrl: field('proof'),
    }));
    if (items.some((x) => x.otp)) {
      if (!navigator.onLine) {
        setError('Reconnect to verify a customer code.');
        return;
      }
      setBusy(true);
      send(api + '/mark', { items })
        .then(() => {
          edit(undefined);
          refresh((v) => v + 1);
          setError('');
        })
        .catch((e) => setError(feedback(e)))
        .finally(() => setBusy(false));
      return;
    }
    try {
      const queue = loadQueue(queueKey);
      if (queue.some((x) => x.items.some((i) => keys.includes(i.occurrenceId))))
        throw new Error(
          'Already queued. Retry or remove the pending operation.',
        );
      setJobs(commit(queueKey, [...queue, { day: result.day, items }]));
      edit(undefined);
      select([]);
      void sync();
    } catch (e) {
      setError(feedback(e));
    }
  }
  function open(row: Row, action: string) {
    edit(row);
    choose(action);
    setError('');
    setHistory([]);
  }
  function selectRoute(r?: Route) {
    route(r?.id ?? '');
    setName(r?.name ?? '');
    setArea(r?.area ?? '');
    setIds(r?.routeStops.map((x) => x.customerId) ?? []);
  }
  function save(archive = false) {
    if (archive && !confirm('Archive this route?')) return;
    setBusy(true);
    setError('');
    send(api + '/routes', {
      id: routeId || undefined,
      name,
      area,
      customerIds: ids,
      archive,
    })
      .then(() => {
        selectRoute();
        refresh((v) => v + 1);
      })
      .catch((e) => setError(feedback(e)))
      .finally(() => setBusy(false));
  }
  const picker = (k: keyof typeof filter, label: string, values: string[]) => (
    <select
      aria-label={label}
      value={filter[k]}
      onChange={(e) => change(k, e.target.value)}
    >
      <option value="">{label}</option>
      {values.map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  );
  return (
    <div className="ops">
      <div className="op-bar">
        <div className="op-tabs">
          {['Stops', 'Routes'].map((x) => (
            <button
              key={x}
              aria-pressed={x === view}
              onClick={() => setView(x)}
            >
              {x === 'Stops' ? <Truck size={16} /> : <MapPin size={16} />}
              {x}
            </button>
          ))}
        </div>
        <label>
          Service date
          <input
            type="date"
            value={filter.date}
            onChange={(e) => change('date', e.target.value)}
          />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {(!online || jobs.length > 0) && (
        <section className="op-box">
          <b>
            {online ? 'Waiting to sync' : 'Offline · keep this page open'} ·{' '}
            {jobs.length} {jobs.length === 1 ? 'batch' : 'batches'}
          </b>
          {jobs.map((job) => (
            <div className="op-bar" key={job.items[0].operationKey}>
              {job.day} · {job.items.length} × {job.items[0].status}
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm('Remove this unsent batch?'))
                    setJobs(
                      commit(
                        queueKey,
                        jobs.filter((x) => x !== job),
                      ),
                    );
                }}
              >
                Remove
              </button>
            </div>
          ))}
          <Button disabled={busy || !online} onClick={sync}>
            Retry sync
          </Button>
        </section>
      )}
      {view === 'Routes' ? (
        <div className="op-grid">
          <section className="op-box">
            <h2>Delivery routes</h2>
            {directory.routes.map((r) => (
              <button
                key={r.id}
                className="op-row w-full text-left"
                onClick={() => selectRoute(r)}
              >
                {r.name}
                {r.area && ' · ' + r.area}
                <b>
                  {r.routeStops.length}{' '}
                  {r.routeStops.length === 1 ? 'stop' : 'stops'}
                </b>
              </button>
            ))}
            {!directory.routes.length && (
              <p>No routes yet. Select customers in stop order.</p>
            )}
            <button onClick={() => selectRoute()}>New route</button>
          </section>
          <form
            className="op-box"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <h2>{routeId ? 'Edit route' : 'Create route'}</h2>
            <input
              required
              placeholder="Route name"
              aria-label="Route name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <input
              placeholder="Route area"
              value={area}
              onChange={(e) => setArea(e.target.value)}
            />
            <div className="max-h-80 overflow-y-auto">
              {directory.customers.map((c) => (
                <div key={c.id} className="op-row">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={ids.includes(c.id)}
                      onChange={() =>
                        setIds(
                          ids.includes(c.id)
                            ? ids.filter((x) => x !== c.id)
                            : [...ids, c.id],
                        )
                      }
                    />
                    {c.area && c.area + ' · '}
                    {c.name}{' '}
                    {ids.includes(c.id) && '#' + (ids.indexOf(c.id) + 1)}
                  </label>
                  {links(c)}
                </div>
              ))}
            </div>
            <Button disabled={busy}>Save route · {ids.length} stops</Button>
            {routeId && (
              <button type="button" onClick={() => save(true)}>
                Archive route
              </button>
            )}
          </form>
        </div>
      ) : (
        <>
          <div className="op-metrics">
            {Object.entries(result?.stats ?? {}).map(([key, v]) => (
              <div key={key}>
                <small>{key}</small>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <section className="op-box">
            <div className="op-tabs">
              {['', ...(result?.slots ?? [])].map((x) => (
                <button
                  aria-pressed={filter.slot === x}
                  key={x}
                  onClick={() => change('slot', x)}
                >
                  {x || 'All meals'}
                </button>
              ))}
            </div>
            <div className="op-tools">
              <input
                placeholder="Search name, phone or address"
                value={filter.q}
                onChange={(e) => change('q', e.target.value)}
              />
              {picker('area', 'All areas', result?.areas ?? [])}
              {picker('status', 'All statuses', [
                'PENDING',
                'SCHEDULED',
                'DELIVERED',
                'FAILED',
                'SKIPPED',
                'CANCELLED',
              ])}
              <select
                aria-label="Customer filter"
                value={filter.customerId}
                onChange={(e) => change('customerId', e.target.value)}
              >
                <option value="">All customers</option>
                {directory.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Route"
                value={filter.routeId}
                onChange={(e) => change('routeId', e.target.value)}
              >
                <option value="">All routes</option>
                {directory.routes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Sort stops"
                value={filter.sort}
                onChange={(e) => change('sort', e.target.value)}
              >
                {['slot', 'route', 'area', 'name'].map((k) => (
                  <option value={k} key={k}>
                    Sort by {k}
                  </option>
                ))}
              </select>
            </div>
            <div className="op-bar">
              <strong>
                {loading ? 'Loading stops…' : (result?.total ?? 0) + ' stops'}
              </strong>
              {selected.length > 0 && (
                <>
                  <button
                    disabled={busy}
                    onClick={() => schedule(selected, 'DELIVERED')}
                  >
                    Deliver selected ({selected.length})
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => schedule(selected, 'FAILED')}
                  >
                    Fail selected
                  </button>
                </>
              )}
              <button
                aria-label="Refresh stops"
                onClick={() => refresh((v) => v + 1)}
              >
                <RotateCw size={16} />
              </button>
            </div>
            {!loading && !result?.total && (
              <p>
                No matching deliveries. Check the date, route and subscription
                schedule.
              </p>
            )}
            {result?.items.map((r) => (
              <div className="op-row" key={r.id}>
                {r.status === 'PENDING' && !r.otp && (
                  <input
                    type="checkbox"
                    aria-label={'Select ' + r.name}
                    checked={selected.includes(r.id)}
                    onChange={() =>
                      select(
                        selected.includes(r.id)
                          ? selected.filter((x) => x !== r.id)
                          : [...selected, r.id],
                      )
                    }
                  />
                )}
                <div className="min-w-36 flex-1">
                  <b>{r.name}</b>
                  <small>
                    {r.area} · {r.address}{' '}
                    {r.route && r.route + ' #' + r.position}
                  </small>
                </div>
                {links(r)}
                <div>
                  <b>
                    {r.slot} × {r.delivery?.actualQuantity ?? r.quantity}
                  </b>
                  <small>{r.status}</small>
                </div>
                {r.delivery?.proofUrl && (
                  <a
                    href={r.delivery.proofUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Proof
                  </a>
                )}
                {r.status === 'PENDING' && (
                  <>
                    <button onClick={() => open(r, 'DELIVERED')}>
                      Deliver
                    </button>
                    <button onClick={() => open(r, 'FAILED')}>Fail</button>
                  </>
                )}
                {['SCHEDULED', 'PENDING'].includes(r.status) && (
                  <>
                    <button onClick={() => open(r, 'SKIPPED')}>Skip</button>
                    <button onClick={() => open(r, 'CANCELLED')}>Cancel</button>
                  </>
                )}
                {r.status === 'DELIVERED' && (
                  <button onClick={() => open(r, 'REVERSE')}>Reverse</button>
                )}
                {(r.status === 'FAILED' ||
                  (r.status === 'CANCELLED' && r.notes)) && (
                  <button onClick={() => open(r, 'REOPEN')}>Reopen</button>
                )}
                <button
                  aria-label={'History ' + r.name}
                  onClick={async () => {
                    open(r, 'History');
                    try {
                      setHistory(
                        (await send(api + '/' + r.id + '/history', {}, 'GET'))
                          .events,
                      );
                    } catch (e) {
                      setError(feedback(e));
                    }
                  }}
                >
                  <History size={17} />
                </button>
              </div>
            ))}
            <div className="op-bar">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              Page {page}
              <button
                disabled={page * 20 >= (result?.total ?? 0)}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          </section>
        </>
      )}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delivery decision"
          className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/40 p-4"
        >
          <form
            className="op-box max-h-[90dvh] w-full max-w-md overflow-auto"
            onSubmit={(e) => {
              e.preventDefault();
              schedule([editing.id], action, new FormData(e.currentTarget));
            }}
          >
            <h2>
              {editing.name} · {editing.slot}
            </h2>
            <p>
              {action} · {result?.day}
            </p>
            {error && <p role="alert">{error}</p>}
            {action === 'History' ? (
              <>
                <p>{editing.delivery?.notes ?? editing.notes}</p>
                {history.map((e) => (
                  <p key={e.createdAt}>
                    {new Date(e.createdAt).toLocaleString()} · {e.action} ·{' '}
                    {e.details.reason}
                  </p>
                ))}
              </>
            ) : (
              <>
                {action === 'DELIVERED' && (
                  <>
                    <label>
                      Quantity
                      <input
                        name="qty"
                        type="number"
                        min="1"
                        required
                        defaultValue={editing.quantity}
                      />
                    </label>
                    <label>
                      Proof URL
                      <input type="url" name="proof" placeholder="https://…" />
                    </label>
                    {editing.otp && (
                      <input name="otp" required placeholder="Customer code" />
                    )}
                  </>
                )}
                <label>
                  Notes or correction reason
                  <input
                    name="reason"
                    minLength={3}
                    required={['CANCELLED', 'REVERSE', 'REOPEN'].includes(
                      action,
                    )}
                  />
                </label>
                <Button disabled={busy}>
                  <CheckCheck size={16} />
                  Confirm {action.toLowerCase()}
                </Button>
              </>
            )}
            <button type="button" onClick={() => edit(undefined)}>
              Close
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
