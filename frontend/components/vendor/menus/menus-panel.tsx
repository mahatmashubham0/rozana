import { useState, type FormEvent } from 'react';
import { CalendarDays, Plus, Sparkles, Trash2, UtensilsCrossed } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Notice } from '@/components/forms';
import { feedback, send } from '@/lib/request';
import { vendorApi, type Dashboard } from '../types';
import { Resource } from '../customers/shared';
import {
  WEEKDAYS,
  minuteLabel,
  preferenceLabel,
  type DailyMenuResponse,
  type MealPreference,
  type MenuItemRow,
  type WeeklyMenuResponse,
} from '../subscriptions/types';

type EditableDish = {
  key: number;
  name: string;
  description: string;
  preference: MealPreference;
  customLabel: string;
};

function blankDish(key: number): EditableDish {
  return {
    key,
    name: '',
    description: '',
    preference: 'VEG',
    customLabel: '',
  };
}

function prefChipClass(pref: MealPreference) {
  if (pref === 'VEG') return 'sub-chip';
  if (pref === 'NON_VEG') return 'sub-chip amber';
  return 'sub-chip violet';
}

function SlotMenuEditor({
  title,
  initialName,
  initialItems,
  onSave,
  onCancel,
}: {
  title: string;
  initialName: string;
  initialItems: MenuItemRow[];
  onSave: (name: string, items: MenuItemRow[]) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initialName || title);
  const [dishes, setDishes] = useState<EditableDish[]>(() =>
    initialItems.length
      ? initialItems.map((item, idx) => ({
          key: idx + 1,
          name: item.name,
          description: item.description ?? '',
          preference: item.preference,
          customLabel: item.customLabel ?? '',
        }))
      : [blankDish(1)],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    const cleaned = dishes.filter((d) => d.name.trim());
    if (!cleaned.length) {
      setError('Add at least one dish.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSave(
        name.trim(),
        cleaned.map((d) => ({
          name: d.name.trim(),
          description: d.description.trim() || null,
          preference: d.preference,
          customLabel: d.preference === 'CUSTOM' ? d.customLabel.trim() : null,
        })),
      );
    } catch (err) {
      setError(feedback(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="sub-panel-box mt-3" onSubmit={submit}>
      <Field
        label="Menu title"
        name="menuTitle"
        value={name}
        onChange={(e) => setName(e.target.value)}
        minLength={2}
        maxLength={100}
      />
      <div className="space-y-3">
        {dishes.map((dish, i) => (
          <div
            key={dish.key}
            className="rounded-xl border border-[#dce6e3] bg-white p-3 space-y-2.5"
          >
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                aria-label={'Dish ' + (i + 1) + ' name'}
                placeholder="Dish name (e.g. Dal Tadka & Roti)"
                className="sub-input"
                required
                value={dish.name}
                onChange={(e) =>
                  setDishes((rows) =>
                    rows.map((r) =>
                      r.key === dish.key ? { ...r, name: e.target.value } : r,
                    ),
                  )
                }
              />
              <select
                aria-label={'Dish ' + (i + 1) + ' preference'}
                className="sub-input"
                value={dish.preference}
                onChange={(e) =>
                  setDishes((rows) =>
                    rows.map((r) =>
                      r.key === dish.key
                        ? { ...r, preference: e.target.value as MealPreference }
                        : r,
                    ),
                  )
                }
              >
                <option value="VEG">Vegetarian</option>
                <option value="NON_VEG">Non-Vegetarian</option>
                <option value="CUSTOM">Custom preference</option>
              </select>
            </div>
            {dish.preference === 'CUSTOM' && (
              <input
                aria-label={'Dish ' + (i + 1) + ' custom label'}
                placeholder="Custom dietary label (e.g. Jain, Vegan)"
                className="sub-input"
                required
                value={dish.customLabel}
                onChange={(e) =>
                  setDishes((rows) =>
                    rows.map((r) =>
                      r.key === dish.key
                        ? { ...r, customLabel: e.target.value }
                        : r,
                    ),
                  )
                }
              />
            )}
            <div className="flex gap-2 items-center">
              <input
                aria-label={'Dish ' + (i + 1) + ' description'}
                placeholder="Optional description or sides"
                className="sub-input"
                value={dish.description}
                onChange={(e) =>
                  setDishes((rows) =>
                    rows.map((r) =>
                      r.key === dish.key
                        ? { ...r, description: e.target.value }
                        : r,
                    ),
                  )
                }
              />
              {dishes.length > 1 && (
                <button
                  type="button"
                  aria-label="Remove dish"
                  className="text-red-700 p-2"
                  onClick={() =>
                    setDishes((rows) => rows.filter((r) => r.key !== dish.key))
                  }
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className="v-link"
          onClick={() =>
            setDishes((rows) => [
              ...rows,
              blankDish((rows.at(-1)?.key ?? 0) + 1),
            ])
          }
        >
          <Plus size={15} />
          Add dish
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            className="sub-btn-outline"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save menu'}
          </Button>
        </div>
      </div>
      <Notice error={error} />
    </form>
  );
}

export function MenusPanel({ data }: { data: Dashboard }) {
  const [tab, setTab] = useState<'daily' | 'weekly'>('daily');
  const [date, setDate] = useState(data.today);
  const [prefFilter, setPrefFilter] = useState<string>('');
  const [weekday, setWeekday] = useState(1);
  const [editingSlot, setEditingSlot] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const dailyPath =
    vendorApi(data) +
    'menus/daily?' +
    new URLSearchParams({
      date,
      ...(prefFilter ? { preference: prefFilter } : {}),
    });

  async function applyWeek() {
    setError('');
    setStatusMsg('');
    try {
      const toDate = new Date(Date.parse(date) + 6 * 86400000)
        .toISOString()
        .slice(0, 10);
      const res = await send(vendorApi(data) + 'menus/apply-weekly', {
        fromDate: date,
        toDate,
        overwrite: false,
      });
      setStatusMsg(
        `Applied weekly templates to ${res.applied} slot(s) for the next 7 days.`,
      );
      setVersion((v) => v + 1);
    } catch (e) {
      setError(feedback(e));
    }
  }

  return (
    <div className="crm">
      <div className="v-card flex flex-wrap items-center justify-between gap-3">
        <div className="sub-filter-bar">
          <button
            className="sub-pill"
            aria-pressed={tab === 'daily'}
            onClick={() => {
              setTab('daily');
              setEditingSlot(null);
            }}
          >
            <CalendarDays size={14} className="inline mr-1" />
            Daily menus
          </button>
          <button
            className="sub-pill"
            aria-pressed={tab === 'weekly'}
            onClick={() => {
              setTab('weekly');
              setEditingSlot(null);
            }}
          >
            <UtensilsCrossed size={14} className="inline mr-1" />
            Weekly templates
          </button>
        </div>

        {tab === 'daily' && (
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              aria-label="Menu date"
              className="sub-input w-auto"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <select
              aria-label="Filter by preference"
              value={prefFilter}
              onChange={(e) => setPrefFilter(e.target.value)}
            >
              <option value="">All preferences</option>
              <option value="VEG">Vegetarian</option>
              <option value="NON_VEG">Non-Vegetarian</option>
              <option value="CUSTOM">Custom</option>
            </select>
            <button type="button" className="sub-btn-outline" onClick={applyWeek}>
              <Sparkles size={14} />
              Apply weekly to 7 days
            </button>
          </div>
        )}
      </div>

      {statusMsg && (
        <div role="status" className="v-note">
          {statusMsg}
        </div>
      )}
      <Notice error={error} />

      {tab === 'daily' ? (
        <Resource<DailyMenuResponse>
          key={version + ':' + dailyPath}
          path={dailyPath}
        >
          {(daily) => (
            <div className="sub-grid">
              {daily.slots.map((entry) => (
                <section className="v-card sub-card" key={entry.slot.name}>
                  <div className="v-row">
                    <div>
                      <h2>{entry.slot.name}</h2>
                      <small>{minuteLabel(entry.slot.startMinute)}</small>
                    </div>
                    <span
                      className={
                        'sub-chip ' +
                        (entry.source === 'DAILY'
                          ? ''
                          : entry.source === 'WEEKLY_TEMPLATE'
                            ? 'violet'
                            : 'muted')
                      }
                    >
                      {entry.source === 'DAILY'
                        ? 'Daily menu'
                        : entry.source === 'WEEKLY_TEMPLATE'
                          ? 'From weekly template'
                          : 'Not set'}
                    </span>
                  </div>

                  {entry.name && (
                    <strong className="text-sm text-[#143f39]">
                      {entry.name}
                    </strong>
                  )}

                  <div>
                    {!entry.items.length ? (
                      <p>No dishes added for this meal slot yet.</p>
                    ) : (
                      entry.items.map((item, idx) => (
                        <div className="sub-dish" key={idx}>
                          <div>
                            <strong>{item.name}</strong>
                            {item.description && <small>{item.description}</small>}
                          </div>
                          <span className={prefChipClass(item.preference)}>
                            {preferenceLabel(item.preference, item.customLabel)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  {editingSlot === entry.slot.name ? (
                    <SlotMenuEditor
                      title={entry.slot.name + ' Special'}
                      initialName={entry.name ?? entry.slot.name + ' Menu'}
                      initialItems={entry.items}
                      onCancel={() => setEditingSlot(null)}
                      onSave={async (name, items) => {
                        await send(
                          vendorApi(data) + 'menus/daily',
                          {
                            slotId: entry.slot.id ?? undefined,
                            slotName: entry.slot.name,
                            serviceDate: daily.serviceDate,
                            name,
                            items,
                          },
                          'PUT',
                        );
                        setEditingSlot(null);
                        setVersion((v) => v + 1);
                      }}
                    />
                  ) : (
                    <div className="flex gap-2 mt-auto">
                      <button
                        type="button"
                        className="sub-btn-outline"
                        onClick={() => setEditingSlot(entry.slot.name)}
                      >
                        {entry.items.length ? 'Edit daily menu' : 'Set daily menu'}
                      </button>
                      {entry.source === 'DAILY' && entry.menuId && (
                        <button
                          type="button"
                          className="sub-btn-danger"
                          onClick={async () => {
                            await send(
                              vendorApi(data) + 'menus/daily/' + entry.menuId,
                              {},
                              'DELETE',
                            );
                            setVersion((v) => v + 1);
                          }}
                        >
                          Revert
                        </button>
                      )}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </Resource>
      ) : (
        <Resource<WeeklyMenuResponse>
          key={'w:' + version}
          path={vendorApi(data) + 'menus/weekly'}
        >
          {(weekly) => (
            <div className="space-y-4">
              <div className="sub-days">
                {WEEKDAYS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="sub-day"
                    aria-pressed={weekday === d.id}
                    onClick={() => {
                      setWeekday(d.id);
                      setEditingSlot(null);
                    }}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <div className="sub-grid">
                {weekly.slots.map((slot) => {
                  const tmpl = weekly.templates.find(
                    (t) =>
                      t.weekday === weekday &&
                      ((slot.id && t.slotId === slot.id) ||
                        t.slot.name.toLowerCase() === slot.name.toLowerCase()),
                  );
                  return (
                    <section className="v-card sub-card" key={slot.name}>
                      <div className="v-row">
                        <div>
                          <h2>{slot.name}</h2>
                          <small>
                            {WEEKDAYS.find((d) => d.id === weekday)?.label} ·{' '}
                            {minuteLabel(slot.startMinute)}
                          </small>
                        </div>
                        <span
                          className={
                            'sub-chip ' + (tmpl ? '' : 'muted')
                          }
                        >
                          {tmpl ? 'Saved' : 'Empty'}
                        </span>
                      </div>
                      {tmpl && <strong>{tmpl.name}</strong>}
                      <div>
                        {!tmpl?.items.length ? (
                          <p>No weekly template configured yet.</p>
                        ) : (
                          tmpl.items.map((item, idx) => (
                            <div className="sub-dish" key={idx}>
                              <div>
                                <strong>{item.name}</strong>
                                {item.description && (
                                  <small>{item.description}</small>
                                )}
                              </div>
                              <span className={prefChipClass(item.preference)}>
                                {preferenceLabel(
                                  item.preference,
                                  item.customLabel,
                                )}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                      {editingSlot === slot.name ? (
                        <SlotMenuEditor
                          title={slot.name + ' Template'}
                          initialName={
                            tmpl?.name ??
                            `${WEEKDAYS.find((d) => d.id === weekday)?.label} ${slot.name}`
                          }
                          initialItems={tmpl?.items ?? []}
                          onCancel={() => setEditingSlot(null)}
                          onSave={async (name, items) => {
                            await send(
                              vendorApi(data) + 'menus/weekly',
                              {
                                slotId: slot.id ?? undefined,
                                slotName: slot.name,
                                weekday,
                                name,
                                items,
                              },
                              'PUT',
                            );
                            setEditingSlot(null);
                            setVersion((v) => v + 1);
                          }}
                        />
                      ) : (
                        <button
                          type="button"
                          className="sub-btn-outline mt-auto self-start"
                          onClick={() => setEditingSlot(slot.name)}
                        >
                          {tmpl ? 'Edit template' : 'Set weekly template'}
                        </button>
                      )}
                    </section>
                  );
                })}
              </div>
            </div>
          )}
        </Resource>
      )}
    </div>
  );
}

