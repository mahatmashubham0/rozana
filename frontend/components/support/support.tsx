'use client';
import { useState, useEffect, type FormEvent } from 'react';
import { MessageSquareText, Paperclip } from 'lucide-react';
import { send, feedback } from '@/lib/request';
import { Button } from '../ui/button';
import { vendorApi, type Dashboard } from '../vendor/types';
export type Report = { id: string; slot: string; date: string };
type Ticket = {
  id: string;
  subject: string;
  name?: string;
  category: string;
  status: string;
  decision?: string;
  createdAt: string;
  request?: {
    address?: string;
    price?: string;
    mealPreference?: string;
    customPreference?: string;
    target: string;
  };
  messages: {
    id: string;
    body: string;
    createdAt: string;
    mine: boolean;
    attachment?: string;
  }[];
};
async function attachment(form: FormData) {
  const file = form.get('photo') as File;
  if (!file?.size) return form.get('url') || undefined;
  if (file.size > 8_000_000) throw Error('Choose an image up to 8 MB.');
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 780 / Math.max(image.width, image.height));
  canvas.width = image.width * scale;
  canvas.height = image.height * scale;
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.75, 0.55, 0.35, 0.2]) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= 72000) return data;
  }
  throw Error('Choose a smaller image or share an HTTPS link.');
}
export function VendorSupport({ data }: { data: Dashboard }) {
  return <Support api={vendorApi(data) + 'support'} vendor />;
}
export function Support({
  api,
  vendor = false,
  report,
  clear,
}: {
  api: string;
  vendor?: boolean;
  report?: Report;
  clear?: () => void;
}) {
  const [tickets, set] = useState<Ticket[]>(),
    [busy, save] = useState(false),
    [error, fail] = useState(''),
    [version, reload] = useState(0),
    [filter, choose] = useState('All');
  const base = vendor ? api : api + '/tickets';
  useEffect(() => {
    let live = true;
    send(base, {}, 'GET')
      .then((r) => live && set(r))
      .catch((e) => live && fail(feedback(e)));
    return () => {
      live = false;
    };
  }, [base, version]);
  async function submit(e: FormEvent<HTMLFormElement>, t?: Ticket) {
    e.preventDefault();
    const el = e.currentTarget,
      d = new FormData(el);
    save(true);
    fail('');
    try {
      const message = String(d.get('message')).trim();
      const status = String(d.get('status'));
      if (
        vendor &&
        status === 'APPROVED' &&
        !confirm('Approve and apply this request?')
      )
        return;
      await send(
        base + (t ? '/' + t.id + (vendor ? '/decision' : '/replies') : ''),
        {
          message,
          attachment: await attachment(d),
          ...(vendor
            ? { status }
            : !t
              ? {
                  category: d.get('category'),
                  subject: d.get('subject'),
                  occurrenceId: report?.id,
                }
              : {}),
        },
      );
      el.reset();
      clear?.();
      reload((x) => x + 1);
    } catch (e) {
      fail(feedback(e));
    } finally {
      save(false);
    }
  }
  function composer(t?: Ticket) {
    return (
      <form className="grid gap-3" onSubmit={(e) => submit(e, t)}>
        {!t && (
          <div className="op-tools">
            <label>
              Category
              <select
                name="category"
                defaultValue={report ? 'MISSING' : 'QUALITY'}
              >
                {[
                  'QUALITY',
                  'MISSING',
                  'INCORRECT',
                  'BILLING',
                  'LATE',
                  'OTHER',
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Subject
              <input
                name="subject"
                required
                minLength={3}
                maxLength={120}
                defaultValue={report ? 'Delivery issue' : ''}
              />
            </label>
          </div>
        )}
        <label>
          {t ? 'Response' : 'Description'}
          <textarea
            name="message"
            rows={2}
            required
            minLength={2}
            maxLength={1500}
          />
        </label>
        <details>
          <summary className="text-primary cursor-pointer">
            <Paperclip size={14} className="inline" /> Add a photo or secure
            link
          </summary>
          <div className="op-tools mt-2">
            <label>
              Photo
              <input
                name="photo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
              />
            </label>
            <label>
              HTTPS attachment
              <input name="url" type="url" pattern="https://.*" />
            </label>
          </div>
        </details>
        <div className="op-bar">
          {vendor && (
            <label>
              Decision
              <select name="status">
                <option>IN_PROGRESS</option>
                {t?.request ? (
                  <>
                    <option>APPROVED</option>
                    <option>REJECTED</option>
                  </>
                ) : (
                  <option>RESOLVED</option>
                )}
              </select>
            </label>
          )}
          <Button disabled={busy}>
            {busy ? 'Sending…' : t ? 'Send response' : 'Submit complaint'}
          </Button>
        </div>
      </form>
    );
  }
  const shown = tickets?.filter(
    (t) =>
      filter === 'All' || (filter === 'Closed') === (t.status === 'RESOLVED'),
  );
  return (
    <div className="ops">
      {error && <p role="alert">{error}</p>}
      {!vendor && (
        <section className="op-box">
          <h2>Report an issue</h2>
          {report && (
            <p>
              Linked to {report.slot} on {report.date}{' '}
              <button onClick={clear}>Clear</button>
            </p>
          )}
          {composer()}
        </section>
      )}
      <section className="op-box">
        <div className="op-bar">
          <h2 className="flex gap-2 items-center">
            <MessageSquareText size={18} />
            Requests & complaints
          </h2>
          <div className="op-tabs">
            {['All', 'Open', 'Closed'].map((v) => (
              <button
                key={v}
                aria-pressed={filter === v}
                onClick={() => choose(v)}
              >
                {v}
              </button>
            ))}
          </div>
          <button onClick={() => reload((x) => x + 1)}>Refresh</button>
        </div>
        {!shown ? (
          <p>Loading messages…</p>
        ) : !shown.length ? (
          <p>No conversations here yet.</p>
        ) : (
          shown.map((t) => (
            <details key={t.id}>
              <summary className="op-row cursor-pointer">
                <span>
                  <b>{t.subject}</b>
                  <small>
                    {t.name} · {t.category} ·{' '}
                    {new Date(t.createdAt).toLocaleDateString('en-IN')}
                  </small>
                </span>
                <b className="text-primary">{t.decision || t.status}</b>
              </summary>
              {t.request && (
                <p className="bg-teal-50 rounded-xl p-3 break-words">
                  Requested ·{' '}
                  {[
                    t.request.address,
                    t.request.price,
                    t.request.mealPreference,
                    t.request.customPreference,
                    t.request.target,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              {t.messages.map((m) => (
                <div
                  key={m.id}
                  className={
                    'p-3 my-3 rounded-xl whitespace-pre-wrap break-words ' +
                    (m.mine ? 'ml-5 bg-teal-50' : 'mr-5 bg-slate-50')
                  }
                >
                  <b>{m.mine ? 'You' : vendor ? 'Customer' : 'Vendor'}</b> ·{' '}
                  {new Date(m.createdAt).toLocaleString('en-IN')}
                  <p>{m.body}</p>
                  {m.attachment?.startsWith('data:image/jpeg;base64,') ? (
                    <img
                      alt="Ticket photo"
                      className="mt-2 max-w-full rounded-lg"
                      loading="lazy"
                      src={m.attachment}
                    />
                  ) : m.attachment?.startsWith('https://') ? (
                    <a href={m.attachment} target="_blank" rel="noreferrer">
                      View attachment
                    </a>
                  ) : null}
                </div>
              ))}
              {t.status !== 'RESOLVED' && composer(t)}
            </details>
          ))
        )}
      </section>
    </div>
  );
}
