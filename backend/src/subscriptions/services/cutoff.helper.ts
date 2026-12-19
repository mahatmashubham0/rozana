import type { CutoffMode, ExtensionRule, LeavePolicy } from '@prisma/client';

export const DAY_MS = 86400000;

export type PolicyShape = {
  expiryNoticeDays: number;
  skipMode: CutoffMode;
  leadMinutes: number | null;
  clockMinute: number | null;
  daysBefore: number | null;
  breakfastCutoff: number | null;
  lunchCutoff: number | null;
  dinnerCutoff: number | null;
  leavePolicy: LeavePolicy;
  leaveNoticeHours: number | null;
  maxLeaveDays: number | null;
  extensionRule: ExtensionRule;
  extensionLimitDays: number | null;
};

export const DEFAULT_POLICY: PolicyShape = {
  expiryNoticeDays: 7,
  skipMode: 'DISABLED',
  leadMinutes: null,
  clockMinute: null,
  daysBefore: null,
  breakfastCutoff: null,
  lunchCutoff: null,
  dinnerCutoff: null,
  leavePolicy: 'APPROVAL_REQUIRED',
  leaveNoticeHours: null,
  maxLeaveDays: null,
  extensionRule: 'NONE',
  extensionLimitDays: null,
};

export function dateIso(d: Date | string): string {
  return typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  return new Date(Date.parse(dateStr + 'T00:00:00Z') + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

export function diffDays(later: string, earlier: string): number {
  return Math.round(
    (Date.parse(later + 'T00:00:00Z') - Date.parse(earlier + 'T00:00:00Z')) /
      DAY_MS,
  );
}

export function maxDate(a: string, b: string): string {
  return a >= b ? a : b;
}

export function minDate(a: string, b: string): string {
  return a <= b ? a : b;
}

export function isoWeekday(dateStr: string): number {
  const day = new Date(dateStr + 'T00:00:00Z').getUTCDay();
  return day === 0 ? 7 : day;
}

function zonedWallClockAsUtcMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(utcMs));

  const val = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return Date.UTC(
    val('year'),
    val('month') - 1,
    val('day'),
    val('hour'),
    val('minute'),
    val('second'),
  );
}

export function localTimeToUtcMs(
  dateStr: string,
  minuteOfDay: number,
  timeZone: string,
): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const hour = Math.floor(minuteOfDay / 60);
  const min = minuteOfDay % 60;
  const target = Date.UTC(y, m - 1, d, hour, min, 0);
  let guess = target;
  for (let i = 0; i < 2; i++) {
    const shown = zonedWallClockAsUtcMs(guess, timeZone);
    guess += target - shown;
  }
  return guess;
}

export function evaluateSlotCutoff(
  policy: PolicyShape,
  slotName: string,
  slotStartMinute: number,
  serviceDate: string,
  timeZone: string,
  now = new Date(),
): {
  allowed: boolean;
  deadlineAt: string | null;
  reason: string | null;
} {
  if (policy.skipMode === 'DISABLED') {
    return {
      allowed: false,
      deadlineAt: null,
      reason: 'Meal skipping is disabled by vendor policy.',
    };
  }

  const lower = slotName.trim().toLowerCase();
  const mealOverride =
    lower === 'breakfast'
      ? policy.breakfastCutoff
      : lower === 'lunch'
        ? policy.lunchCutoff
        : lower === 'dinner'
          ? policy.dinnerCutoff
          : null;

  let deadlineMs: number;
  if (policy.skipMode === 'BEFORE_SLOT') {
    if (mealOverride !== null && mealOverride !== undefined) {
      deadlineMs = localTimeToUtcMs(serviceDate, mealOverride, timeZone);
    } else {
      const slotMs = localTimeToUtcMs(serviceDate, slotStartMinute, timeZone);
      deadlineMs = slotMs - (policy.leadMinutes ?? 0) * 60_000;
    }
  } else {
    const cutoffDate = addDays(serviceDate, -(policy.daysBefore ?? 0));
    const cutoffMinute =
      mealOverride !== null && mealOverride !== undefined
        ? mealOverride
        : (policy.clockMinute ?? 0);
    deadlineMs = localTimeToUtcMs(cutoffDate, cutoffMinute, timeZone);
  }

  const allowed = now.getTime() <= deadlineMs;
  return {
    allowed,
    deadlineAt: new Date(deadlineMs).toISOString(),
    reason: allowed
      ? null
      : `Cutoff time for ${slotName} on ${serviceDate} has passed.`,
  };
}

