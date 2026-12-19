'use client';
import { useEffect, useState } from 'react';
import { feedback, send } from '@/lib/request';
import type { Report } from '../support';
type Meal = Report & { quantity: string; status: string; proof?: string };
export function History({
  api,
  today,
  report,
}: {
  api: string;
  today: string;
  report: (r: Report) => void;
}) {
  const [month, change] = useState(today.slice(0, 7)),
    [data, set] = useState<{ consumed: number; items: Meal[] }>(),
    [error, fail] = useState(''),
    [slot, filter] = useState(''),
    [date, choose] = useState(''),
    [calendar, toggle] = useState(true);
  useEffect(() => {
    let live = true;
    set(undefined);
    fail('');
    send(api + '/deliveries?month=' + month, {}, 'GET')
      .then((r) => live && set(r))
      .catch((e) => live && fail(feedback(e)));
    return () => {
      live = false;
    };
  }, [month, api]);
  const meals = data?.items.filter((x) => !slot || x.slot === slot) ?? [],
    start = new Date(month + '-01'),
    end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  const days = Array.from(
    { length: end.getUTCDate() },
    (_, i) => month + '-' + String(i + 1).padStart(2, '0'),
  );
  const visible = meals.filter((x) => !date || x.date === date);
  return (
    <section className="ops">
      <div className="op-box">
        <div className="op-bar">
          <h2>Delivery history</h2>
          <div className="op-tabs">
            {['Calendar', 'List'].map((x, i) => (
              <button
                key={x}
                aria-pressed={calendar === (i === 0)}
                onClick={() => toggle(!i)}
              >
                {x}
              </button>
            ))}
          </div>
        </div>
        <div className="op-tools">
          <label>
            Month
            <input
              type="month"
              min="2000-01"
              max="2099-12"
              value={month}
              onChange={(e) => {
                if (e.target.value) {
                  change(e.target.value);
                  choose('');
                }
              }}
            />
          </label>
          <label>
            Day
            <select value={date} onChange={(e) => choose(e.target.value)}>
              <option value="">All dates</option>
              {days.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            Meal
            <select value={slot} onChange={(e) => filter(e.target.value)}>
              <option value="">All meals</option>
              {['Breakfast', 'Lunch', 'Dinner'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        {error ? (
          <p role="alert">{error}</p>
        ) : !data ? (
          <p>Loading calendar…</p>
        ) : (
          <>
            <b>
              {data.consumed} {data.consumed === 1 ? 'meal' : 'meals'} delivered
              this month
            </b>
            {calendar && (
              <div className="grid grid-cols-7 gap-1 text-center text-xs">
                {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
                  <b key={d}>{d}</b>
                ))}
                {days.map((d, i) => {
                  const rows = meals.filter((x) => x.date === d);
                  return (
                    <button
                      key={d}
                      className={
                        'p-1 min-h-11 rounded-md aria-pressed:ring-2 ring-primary ' +
                        (d === today ? 'bg-teal-100' : 'bg-slate-50')
                      }
                      style={{
                        gridColumnStart: !i
                          ? start.getUTCDay() || 7
                          : undefined,
                      }}
                      aria-label={d}
                      aria-pressed={date === d}
                      onClick={() => choose(d === date ? '' : d)}
                    >
                      {i + 1}
                      <span className="flex flex-wrap gap-0.5 mt-1 justify-center">
                        {rows.map((x) => (
                          <span
                            key={x.id}
                            title={x.status}
                            className={
                              'size-1.5 rounded-full ' +
                              (x.status === 'DELIVERED'
                                ? 'bg-teal-600'
                                : x.status === 'FAILED'
                                  ? 'bg-red-500'
                                  : x.status === 'PENDING'
                                    ? 'bg-amber-500'
                                    : 'bg-slate-400')
                            }
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
                <small className="col-span-7 mt-2">
                  Green delivered · amber pending · red failed · grey other
                </small>
              </div>
            )}
            {!visible.length && <p>No deliveries match these filters.</p>}
            {visible.map((x) => (
              <div key={x.id} className="op-row">
                <span>
                  <b>
                    {x.slot} × {x.quantity}
                  </b>
                  <small>
                    {x.date} · {x.status}
                  </small>
                </span>
                {x.proof?.startsWith('https://') && (
                  <a href={x.proof} target="_blank" rel="noreferrer">
                    Proof
                  </a>
                )}
                {x.date <= today && (
                  <button onClick={() => report(x)}>Report issue</button>
                )}
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  );
}
