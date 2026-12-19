import Link from 'next/link';
import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarOff, Check, Inbox, Plus, Trash2, Utensils, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Notice } from '@/components/forms';
import { feedback, send } from '@/lib/request';
import { vendorApi, type Dashboard } from '../types';
import { Pagination, Resource } from '../customers/shared';
import { day, type Page } from '../customers/types';
import {
  subUrl,
  type CatalogData,
  type ExtraMealRequestItem,
  type HolidayItem,
  type LeaveRequestItem,
} from '../subscriptions/types';

export function MealRequestsHub({ data }: { data: Dashboard }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<'extra' | 'leave' | 'holidays'>('extra');
  const [status, setStatus] = useState<'PENDING' | 'ALL'>('PENDING');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Holiday form state
  const [hDate, setHDate] = useState(data.today);
  const [hName, setHName] = useState('');
  const [hSlotId, setHSlotId] = useState('');
  const [hExtend, setHExtend] = useState(true);

  async function decide(
    kind: 'extra-meals' | 'leave-requests',
    id: string,
    approve: boolean,
  ) {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      const res = await send(
        vendorApi(data) + kind + '/' + id + (approve ? '/approve' : '/reject'),
        {},
        'PATCH',
      );
      setNotice(
        approve
          ? kind === 'leave-requests'
            ? `Leave approved${res.extensionDays ? ` (+${res.extensionDays} expiry days)` : ''}.`
            : 'Extra meal request approved (preparation count updated).'
          : 'Request rejected.',
      );
      setVersion((v) => v + 1);
      startTransition(() => router.refresh());
    } catch (e) {
      setError(feedback(e));
    } finally {
      setBusyId(null);
    }
  }

  async function addHoliday(e: FormEvent) {
    e.preventDefault();
    setBusyId('holiday');
    setError('');
    setNotice('');
    try {
      const res = await send(vendorApi(data) + 'holidays', {
        holidayDate: hDate,
        name: hName.trim(),
        slotId: hSlotId || null,
        extendExpiry: hExtend,
      });
      setHName('');
      setNotice(
        `Holiday saved. ${res.affectedSubscriptions} active subscription(s) adjusted without deducting meal credits.`,
      );
      setVersion((v) => v + 1);
      startTransition(() => router.refresh());
    } catch (e) {
      setError(feedback(e));
    } finally {
      setBusyId(null);
    }
  }

  async function removeHoliday(id: string) {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      await send(vendorApi(data) + 'holidays/' + id, {}, 'DELETE');
      setNotice('Holiday removed.');
      setVersion((v) => v + 1);
      startTransition(() => router.refresh());
    } catch (e) {
      setError(feedback(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="crm">
      <div className="v-card flex flex-wrap items-center justify-between gap-3">
        <div className="sub-filter-bar">
          <button
            className="sub-pill"
            aria-pressed={tab === 'extra'}
            onClick={() => {
              setTab('extra');
              setPage(1);
            }}
          >
            Extra meal requests ({data.requests.quantity})
          </button>
          <button
            className="sub-pill"
            aria-pressed={tab === 'leave'}
            onClick={() => {
              setTab('leave');
              setPage(1);
            }}
          >
            Vacations & leave ({data.requests.leave})
          </button>
          <button
            className="sub-pill"
            aria-pressed={tab === 'holidays'}
            onClick={() => setTab('holidays')}
          >
            Kitchen holidays
          </button>
        </div>

        {tab !== 'holidays' && (
          <div className="sub-filter-bar">
            {(['PENDING', 'ALL'] as const).map((s) => (
              <button
                key={s}
                className="sub-pill"
                aria-pressed={status === s}
                onClick={() => {
                  setStatus(s);
                  setPage(1);
                }}
              >
                {s === 'PENDING' ? 'Pending only' : 'All history'}
              </button>
            ))}
          </div>
        )}
      </div>

      {notice && (
        <div role="status" className="v-note">
          {notice}
        </div>
      )}
      <Notice error={error} />

      {tab === 'extra' && (
        <Resource<Page<ExtraMealRequestItem>>
          key={'em:' + version + ':' + status + ':' + page}
          path={vendorApi(data) + `extra-meals?status=${status}&page=${page}`}
        >
          {(res) => (
            <>
              {!res.total ? (
                <div className="v-card v-empty">
                  <Utensils />
                  <strong>No extra meal requests</strong>
                  Customer requests for additional meals will appear here for approval.
                </div>
              ) : (
                <div className="space-y-3">
                  {res.items.map((item) => (
                    <section className="v-card" key={item.id}>
                      <div className="v-row flex-wrap">
                        <div>
                          <strong>
                            {item.subscription?.customer.name ?? 'Customer'} ·{' '}
                            {item.slot.name} on {day(item.serviceDate)}
                          </strong>
                          <small>
                            {Number(item.originalQuantity)} →{' '}
                            {Number(item.requestedQuantity)} meals (+
                            {Number(item.requestedQuantity) -
                              Number(item.originalQuantity)}
                            ){item.note ? ' · ' + item.note : ''}
                          </small>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={
                              'sub-chip ' +
                              (item.status === 'APPROVED'
                                ? ''
                                : item.status === 'PENDING'
                                  ? 'amber'
                                  : 'muted')
                            }
                          >
                            {item.status}
                          </span>
                          {item.subscription && (
                            <Link prefetch={false}
                              href={subUrl(data, item.subscription.id)}
                              className="sub-btn-outline"
                            >
                              View subscription
                            </Link>
                          )}
                          {item.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                className="sub-btn-danger"
                                disabled={busyId === item.id || pending}
                                onClick={() =>
                                  decide('extra-meals', item.id, false)
                                }
                              >
                                <X size={14} />
                                Reject
                              </button>
                              <Button
                                disabled={busyId === item.id || pending}
                                onClick={() =>
                                  decide('extra-meals', item.id, true)
                                }
                              >
                                <Check size={14} />
                                Approve
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </section>
                  ))}
                </div>
              )}
              {res.total > res.limit && <Pagination result={res} go={setPage} />}
            </>
          )}
        </Resource>
      )}

      {tab === 'leave' && (
        <Resource<Page<LeaveRequestItem>>
          key={'lv:' + version + ':' + status + ':' + page}
          path={vendorApi(data) + `leave-requests?status=${status}&page=${page}`}
        >
          {(res) => (
            <>
              {!res.total ? (
                <div className="v-card v-empty">
                  <Inbox />
                  <strong>No leave requests</strong>
                  Scheduled vacation and slot leave requests appear here.
                </div>
              ) : (
                <div className="space-y-3">
                  {res.items.map((item) => (
                    <section className="v-card" key={item.id}>
                      <div className="v-row flex-wrap">
                        <div>
                          <strong>
                            {item.subscription?.customer.name ?? 'Customer'} ·{' '}
                            {day(item.startsOn)} – {day(item.endsOn)}
                          </strong>
                          <small>
                            {item.slot ? item.slot.name + ' only' : 'All meals'}
                            {item.reason ? ' · ' + item.reason : ''}
                            {item.extensionDays > 0
                              ? ` · Extended +${item.extensionDays} day(s)`
                              : ''}
                          </small>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={
                              'sub-chip ' +
                              (item.status === 'APPROVED'
                                ? ''
                                : item.status === 'PENDING'
                                  ? 'amber'
                                  : 'muted')
                            }
                          >
                            {item.status}
                          </span>
                          {item.subscription && (
                            <Link prefetch={false}
                              href={subUrl(data, item.subscription.id)}
                              className="sub-btn-outline"
                            >
                              View subscription
                            </Link>
                          )}
                          {item.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                className="sub-btn-danger"
                                disabled={busyId === item.id || pending}
                                onClick={() =>
                                  decide('leave-requests', item.id, false)
                                }
                              >
                                <X size={14} />
                                Reject
                              </button>
                              <Button
                                disabled={busyId === item.id || pending}
                                onClick={() =>
                                  decide('leave-requests', item.id, true)
                                }
                              >
                                <Check size={14} />
                                Approve
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </section>
                  ))}
                </div>
              )}
              {res.total > res.limit && <Pagination result={res} go={setPage} />}
            </>
          )}
        </Resource>
      )}

      {tab === 'holidays' && (
        <div className="sub-split">
          <Resource<{ items: HolidayItem[] }>
            key={'hol:' + version}
            path={vendorApi(data) + 'holidays'}
          >
            {(res) => (
              <section className="v-card space-y-3">
                <h2>
                  <CalendarOff size={18} />
                  Scheduled kitchen holidays
                </h2>
                {!res.items.length ? (
                  <p>No holidays scheduled yet.</p>
                ) : (
                  res.items.map((h) => (
                    <div className="sub-occ-row" key={h.id}>
                      <div>
                        <strong>{h.name}</strong>
                        <small>
                          {day(h.holidayDate)} ·{' '}
                          {h.slot ? h.slot.name + ' only' : 'Full day closed'} ·{' '}
                          {h.extendExpiry
                            ? 'Extends prepaid/fixed expiry'
                            : 'No expiry extension'}
                        </small>
                      </div>
                      {h.holidayDate >= data.today && (
                        <button
                          type="button"
                          className="sub-btn-danger"
                          disabled={busyId === h.id}
                          onClick={() => removeHoliday(h.id)}
                        >
                          <Trash2 size={14} />
                          Remove
                        </button>
                      )}
                    </div>
                  ))
                )}
              </section>
            )}
          </Resource>

          <Resource<CatalogData> path={vendorApi(data) + 'catalog'}>
            {(catalog) => (
              <form className="v-card space-y-4" onSubmit={addHoliday}>
                <h2>
                  <Plus size={18} />
                  Add holiday
                </h2>
                <Field
                  label="Holiday name"
                  name="holidayName"
                  value={hName}
                  onChange={(e) => setHName(e.target.value)}
                  placeholder="e.g. Diwali Break"
                  minLength={2}
                  maxLength={100}
                />
                <Field
                  label="Date"
                  name="holidayDate"
                  type="date"
                  min={data.today}
                  value={hDate}
                  onChange={(e) => setHDate(e.target.value)}
                />
                <label className="sub-field-label">
                  Meal slot scope
                  <select
                    className="sub-input"
                    value={hSlotId}
                    onChange={(e) => setHSlotId(e.target.value)}
                  >
                    <option value="">All meals (whole day)</option>
                    {catalog.slots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} only
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={hExtend}
                    onChange={(e) => setHExtend(e.target.checked)}
                  />
                  Extend active prepaid/fixed subscription expiry by 1 day
                </label>
                <Button type="submit" disabled={busyId === 'holiday'}>
                  {busyId === 'holiday' ? 'Saving…' : 'Schedule holiday'}
                </Button>
              </form>
            )}
          </Resource>
        </div>
      )}
    </div>
  );
}

