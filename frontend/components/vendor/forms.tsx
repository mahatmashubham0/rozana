import { useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  CalendarRange,
  CheckCircle2,
  Clock3,
  MapPin,
  Receipt,
  Store,
  Upload,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { Field, Notice } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { feedback, send } from '@/lib/request';
import { vendorApi, type Dashboard } from './types';
import { Resource } from './customers/shared';
import type { CatalogData } from './subscriptions/types';

function Group({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <section className="v-card v-group">
      <h2>
        <Icon size={19} />
        {label}
      </h2>
      <div>{children}</div>
    </section>
  );
}
function Editor({
  data,
  route,
  prepare,
  children,
  uploading = false,
}: {
  data: Dashboard;
  route: 'settings' | 'profile';
  prepare: (form: FormData) => object;
  children: ReactNode;
  uploading?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const readOnly = data.role !== 'OWNER';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setDone(false);
    setError('');
    try {
      await send(
        vendorApi(data) + route,
        prepare(new FormData(event.currentTarget)),
        'PUT',
      );
      setDone(true);
      startTransition(() => router.refresh());
    } catch (e) {
      setError(feedback(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="v-editor"
      onSubmit={submit}
      onChange={() => setDone(false)}
    >
      {readOnly && (
        <p className="v-note">
          Only the business owner can edit these details.
        </p>
      )}
      <fieldset disabled={readOnly || busy || pending}>{children}</fieldset>
      {!readOnly && (
        <div className="v-save">
          <div aria-live="polite">
            {done && (
              <span className="v-link">
                <CheckCircle2 size={17} />
                Changes saved
              </span>
            )}
            <Notice error={error} />
          </div>
          <Button type="submit" disabled={uploading || busy || pending}>
            {busy || pending
              ? 'Saving…'
              : route === 'profile'
                ? 'Save profile'
                : 'Save settings'}
          </Button>
        </div>
      )}
    </form>
  );
}
async function thumbnail(file: File) {
  if (
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
    file.size > 2097152
  )
    throw Error('Choose a PNG, JPEG or WebP file under 2 MB.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error('Could not read this image.');
  });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const scale = 192 / Math.max(bitmap.width, bitmap.height),
    w = bitmap.width * scale,
    h = bitmap.height * scale;
  canvas
    .getContext('2d')!
    .drawImage(bitmap, (192 - w) / 2, (192 - h) / 2, w, h);
  bitmap.close();
  const result = canvas.toDataURL('image/webp', 0.85);
  if (result.length > 90000) throw Error('Choose a smaller image.');
  return result;
}
export function BusinessProfile({ data }: { data: Dashboard }) {
  const { tenant: t } = data;
  const [logo, setLogo] = useState<string | null>();
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const preview = logo === undefined ? t.logo : logo;
  async function upload(file: File) {
    setUploading(true);
    setError('');
    try {
      setLogo(await thumbnail(file));
    } catch (e) {
      setError(feedback(e));
    } finally {
      setUploading(false);
    }
  }
  function prepare(form: FormData) {
    const fields = Object.fromEntries(
      [...form].filter(([, v]) => String(v).trim()),
    );
    return { ...fields, serviceType: 'TIFFIN', logo };
  }
  return (
    <Editor data={data} route="profile" prepare={prepare} uploading={uploading}>
      <section className="v-card v-branding">
        <div className="v-logo">
          {preview ? (
            <img alt="Business logo" src={preview} />
          ) : (
            <Store size={32} />
          )}
        </div>
        <div className="min-w-0">
          <h2>{t.businessName}</h2>
          <p>
            Vendor code · <code>{t.joinCode}</code>
          </p>
          {data.role === 'OWNER' && (
            <div className="flex flex-wrap items-center gap-4 mt-3">
              <label className="v-link cursor-pointer focus-within:underline">
                <Upload size={15} />
                {uploading ? 'Processing…' : 'Upload logo'}
                <input
                  className="sr-only"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void upload(file);
                    e.target.value = '';
                  }}
                />
              </label>
              {preview && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    setLogo(null);
                    setError('');
                  }}
                >
                  Remove logo
                </button>
              )}
              <small>PNG, JPEG or WebP · 2 MB max</small>
            </div>
          )}
          <Notice error={error} />
        </div>
      </section>
      <Group label="Business details" icon={Building2}>
        <Field
          label="Business name"
          name="businessName"
          defaultValue={t.businessName}
          minLength={2}
          maxLength={100}
        />
        <Field
          label="Owner name"
          name="name"
          defaultValue={t.ownerName}
          minLength={2}
          maxLength={80}
        />
        <Field
          label="Contact email"
          type="email"
          name="email"
          defaultValue={t.email ?? ''}
          maxLength={254}
        />
        <Field
          label="Phone number"
          type="tel"
          name="phone"
          defaultValue={t.phone}
          pattern="[+]?[0-9]{8,15}"
        />
      </Group>
      <Group label="Business address" icon={MapPin}>
        <div className="v-full">
          <Field
            label="Street address"
            name="address"
            defaultValue={t.address}
            minLength={5}
            maxLength={250}
          />
        </div>
        <Field
          label="Area (optional)"
          name="area"
          required={false}
          defaultValue={t.area ?? ''}
          maxLength={80}
        />
        <Field
          label="City"
          name="city"
          defaultValue={t.city ?? ''}
          minLength={2}
          maxLength={80}
        />
      </Group>
      <Group label="Tax and payment details" icon={Receipt}>
        <Field
          label="GST number (optional)"
          name="gstNumber"
          required={false}
          pattern="[A-Z0-9]{15}"
          title="15 uppercase letters and digits"
          defaultValue={t.gstNumber ?? ''}
        />
        <Field
          label="UPI ID (optional)"
          name="upiId"
          required={false}
          placeholder="business@bank"
          defaultValue={t.upiId ?? ''}
        />
        <div className="v-full">
          <Field
            label="Business notes (optional)"
            name="notes"
            required={false}
            maxLength={500}
            defaultValue={t.notes ?? ''}
          />
        </div>
      </Group>
    </Editor>
  );
}
function time(min: number | null) {
  return min === null
    ? ''
    : String(Math.floor(min / 60)).padStart(2, '0') +
        ':' +
        String(min % 60).padStart(2, '0');
}
export function Settings({ data }: { data: Dashboard }) {
  const p = data.policy;
  const [skip, setSkip] = useState<string>(p.skipMode);
  const [leave, setLeave] = useState<string>(p.leavePolicy);
  const [extend, setExtend] = useState<string>(p.extensionRule);
  const slots = ['breakfastCutoff', 'lunchCutoff', 'dinnerCutoff'] as const;
  function prepare(form: FormData) {
    const number = (k: string) => (form.get(k) ? Number(form.get(k)) : null);
    function minute(k: string) {
      if (!form.get(k)) return null;
      const [hours, mins] = String(form.get(k)).split(':').map(Number);
      return hours * 60 + mins;
    }
    return {
      timezone: String(form.get('timezone')).trim(),
      expiryNoticeDays: number('expiryNoticeDays'),
      skipMode: skip,
      clockMinute: minute('clockMinute'),
      leadMinutes: number('leadMinutes'),
      daysBefore: number('daysBefore'),
      ...Object.fromEntries(slots.map((k) => [k, minute(k)])),
      leavePolicy: leave,
      leaveNoticeHours: number('leaveNoticeHours'),
      maxLeaveDays: number('maxLeaveDays'),
      extensionRule: extend,
      extensionLimitDays: number('extensionLimitDays'),
    };
  }
  return (
    <>
    <Editor data={data} route="settings" prepare={prepare}>
      <Group label="Workspace preferences" icon={Clock3}>
        <Field
          label="Business time zone"
          name="timezone"
          defaultValue={data.tenant.timezone}
          placeholder="Asia/Kolkata"
          maxLength={80}
        />
        <Field
          type="number"
          label="Expiry reminder window (days)"
          name="expiryNoticeDays"
          min={1}
          max={90}
          defaultValue={p.expiryNoticeDays}
        />
      </Group>
      <Group label="Meal skip cutoffs" icon={Utensils}>
        <label>
          Skip policy
          <select
            value={skip}
            onChange={(e) => {
              setSkip(e.target.value);
              if (
                e.target.value === 'DISABLED' &&
                extend === 'PER_SKIPPED_SLOT'
              )
                setExtend('NONE');
            }}
          >
            <option value="DISABLED">No meal skips</option>
            <option value="BEFORE_SLOT">Before each meal</option>
            <option value="LOCAL_CLOCK">Fixed local time</option>
          </select>
        </label>
        {skip === 'BEFORE_SLOT' && (
          <Field
            type="number"
            label="Minutes before meal"
            name="leadMinutes"
            min={0}
            max={10080}
            defaultValue={p.leadMinutes ?? 60}
          />
        )}
        {skip === 'LOCAL_CLOCK' && (
          <>
            <Field
              label="Default cutoff"
              type="time"
              name="clockMinute"
              defaultValue={time(p.clockMinute ?? 480)}
            />
            <Field
              label="Days before delivery"
              type="number"
              name="daysBefore"
              min={0}
              max={7}
              defaultValue={p.daysBefore ?? 0}
            />
          </>
        )}
        {skip !== 'DISABLED' && (
          <div className="v-full">
            <p>
              Optional meal deadlines override the default. Times use the
              business time zone
              {skip === 'BEFORE_SLOT' ? ' on the delivery day.' : '.'}
            </p>
            <div className="grid gap-3 mt-3 sm:grid-cols-3">
              {slots.map((key, i) => (
                <Field
                  key={key}
                  name={key}
                  label={['Breakfast', 'Lunch', 'Dinner'][i]}
                  type="time"
                  required={false}
                  defaultValue={time(p[key])}
                />
              ))}
            </div>
          </div>
        )}
      </Group>
      <Group label="Leave and extensions" icon={CalendarRange}>
        <label>
          Leave policy
          <select
            value={leave}
            onChange={(e) => {
              setLeave(e.target.value);
              if (e.target.value === 'DISABLED' && extend === 'PER_LEAVE_DAY')
                setExtend('NONE');
            }}
          >
            <option value="DISABLED">No leave</option>
            <option value="APPROVAL_REQUIRED">Approval required</option>
            <option value="AUTOMATIC">Automatic approval</option>
          </select>
        </label>
        <label>
          Subscription extension
          <select value={extend} onChange={(e) => setExtend(e.target.value)}>
            <option value="NONE">No extension</option>
            {leave !== 'DISABLED' && (
              <option value="PER_LEAVE_DAY">One day per leave day</option>
            )}
            {skip !== 'DISABLED' && (
              <option value="PER_SKIPPED_SLOT">One day per skipped meal</option>
            )}
          </select>
        </label>
        {leave !== 'DISABLED' && (
          <>
            <Field
              name="leaveNoticeHours"
              type="number"
              min={0}
              max={720}
              label="Minimum notice (hours)"
              defaultValue={p.leaveNoticeHours ?? ''}
              required={false}
              placeholder="No minimum"
            />
            <Field
              name="maxLeaveDays"
              type="number"
              min={1}
              max={365}
              label="Maximum leave (days)"
              defaultValue={p.maxLeaveDays ?? ''}
              required={false}
              placeholder="No limit"
            />
          </>
        )}
        {extend !== 'NONE' && (
          <Field
            name="extensionLimitDays"
            type="number"
            min={0}
            max={365}
            label="Extension limit (days)"
            required={false}
            placeholder="No limit"
            defaultValue={p.extensionLimitDays ?? ''}
          />
        )}
      </Group>
    </Editor>
    <SlotTimingsEditor data={data} />
  </>
  );
}

function SlotTimingsEditor({ data }: { data: Dashboard }) {
  return (
    <div className="v-editor mt-6">
      <Resource<CatalogData> path={vendorApi(data) + 'catalog'}>
        {(catalog) => <SlotTimingsForm data={data} catalog={catalog} />}
      </Resource>
    </div>
  );
}

function SlotTimingsForm({
  data,
  catalog,
}: {
  data: Dashboard;
  catalog: CatalogData;
}) {
  const defaults = catalog.slots.length
    ? catalog.slots
    : catalog.recommendedSlots;
  const [times, setTimes] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      defaults.map((s) => [s.name, time(s.startMinute)]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setDone(false);
    setError('');
    try {
      const slots = defaults.map((s) => {
        const [h, m] = (times[s.name] || '12:00').split(':').map(Number);
        return { name: s.name, startMinute: h * 60 + m };
      });
      await send(vendorApi(data) + 'catalog/slots', { slots }, 'PUT');
      setDone(true);
    } catch (err) {
      setError(feedback(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="v-card v-group" onSubmit={save}>
      <h2>
        <Clock3 size={19} />
        Meal slot delivery times
      </h2>
      <div>
        {defaults.map((s) => (
          <Field
            key={s.name}
            label={s.name + ' start time'}
            name={'slot_' + s.name}
            type="time"
            value={times[s.name] ?? time(s.startMinute)}
            onChange={(e) =>
              setTimes((prev) => ({ ...prev, [s.name]: e.target.value }))
            }
          />
        ))}
      </div>
      <div className="v-save mt-4">
        <div aria-live="polite">
          {done && (
            <span className="v-link">
              <CheckCircle2 size={17} />
              Slot timings saved
            </span>
          )}
          <Notice error={error} />
        </div>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save slot times'}
        </Button>
      </div>
    </form>
  );
}
