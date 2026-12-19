import type { Dashboard } from '../types';

export type MealPreference = 'VEG' | 'NON_VEG' | 'CUSTOM';
export type PlanCadence = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM';
export type PricingModel = 'PREPAID_UNITS' | 'FIXED_PERIOD' | 'PER_DELIVERY';
export type BillingFreq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'ONE_TIME';
export type SubscriptionState =
  'SCHEDULED' | 'ACTIVE' | 'PAUSED' | 'CANCELLED' | 'EXPIRED';

export type BusinessType = {
  id: string;
  code: string;
  name: string;
  enabled: boolean;
};

export type CatalogService = {
  id: string;
  name: string;
  unit: string;
  quantityStep: string;
  baseRate: string;
  businessType: BusinessType;
};

export type ServiceSlot = {
  id: string;
  name: string;
  startMinute: number;
};

export type CatalogData = {
  businessTypes: BusinessType[];
  services: CatalogService[];
  slots: ServiceSlot[];
  recommendedSlots: { name: string; startMinute: number }[];
};

export type PlanItem = {
  credits?: string;
  id: string;
  quantity: string;
  unitRate: string;
  serviceId: string;
  slotId: string;
  service: { id: string; name: string; unit: string };
  slot: { id: string; name: string; startMinute: number };
};

export type Plan = {
  automaticUnits?: boolean;
  creditPolicy?: import('../../accounts/types').Rules;
  id: string;
  name: string;
  description: string | null;
  cadence: PlanCadence;
  pricing: PricingModel;
  billingFrequency: BillingFreq;
  price: string;
  includedUnits: string | null;
  validityDays: number | null;
  deliveryDays: number[];
  mealPreference: MealPreference;
  customPreference: string | null;
  archivedAt: string | null;
  businessType: BusinessType | null;
  planItems: PlanItem[];
  _count: { subscriptions: number };
};

export type SubscriptionItem = {
  id: string;
  quantity: string;
  unitRate: string;
  serviceId: string;
  slotId: string;
  service: {
    id: string;
    name: string;
    unit: string;
    businessType: { code: string; name: string };
  };
  slot: ServiceSlot;
  schedules: { weekday: number }[];
};

export type MealBalance = {
  totalMeals: number | null;
  openingConsumed: number;
  liveDebited: number;
  consumedMeals: number;
  remainingMeals: number | null;
  scheduledCount: number;
  skippedCount: number;
  onLeaveCount: number;
  deliveredCount: number;
};

export type Subscription = {
  creditTerms?: import('../../accounts/types').Rules;
  id: string;
  customerId: string;
  planId: string | null;
  originalStart: string;
  originalEnd: string | null;
  effectiveEnd: string | null;
  pausedOn: string | null;
  billedThroughAtOpening: string | null;
  status: SubscriptionState;
  pricing: PricingModel;
  billingFrequency: BillingFreq;
  agreedPrice: string;
  includedUnits: string | null;
  mealPreference: MealPreference;
  customPreference: string | null;
  notes: string | null;
  isMigrated: boolean;
  hasSchedule: boolean;
  daysRemaining: number | null;
  isExpiring: boolean;
  isExpired: boolean;
  canRenew: boolean;
  customer: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    area: string | null;
    liveFrom: string;
  };
  plan: {
    id: string;
    name: string;
    cadence: PlanCadence;
    price: string;
    archivedAt: string | null;
  } | null;
  openingUsage: { totalUnits: string; consumedUnits: string } | null;
  renewal: { id: string; status: string; originalStart: string } | null;
  renewedFrom: {
    id: string;
    status: string;
    originalStart: string;
    effectiveEnd: string | null;
  } | null;
  subscriptionItems: SubscriptionItem[];
  mealBalance: MealBalance;
};

export type OccurrenceItem = {
  id: string;
  serviceDate: string;
  plannedQuantity: string;
  status: string;
  item: {
    slot: ServiceSlot;
    service: { id: string; name: string; unit: string };
  };
  delivery: { id: string; unitsDebited: string } | null;
  quantityRequests: { id: string; status: string; requestedQuantity: string }[];
};

export type SubscriptionEventItem = {
  id: string;
  action: string;
  effectiveOn: string;
  reason: string | null;
  createdAt: string;
};

export type LeaveRequestItem = {
  id: string;
  subscriptionId: string;
  startsOn: string;
  endsOn: string;
  reason: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  extensionDays: number;
  createdAt: string;
  slot: { id: string; name: string } | null;
  subscription?: {
    id: string;
    effectiveEnd: string | null;
    customer: { id: string; name: string; phone: string | null };
    plan: { id: string; name: string } | null;
  };
};

export type ExtraMealRequestItem = {
  id: string;
  occurrenceId: string;
  originalQuantity: string;
  requestedQuantity: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  note: string | null;
  serviceDate: string;
  createdAt: string;
  slot: ServiceSlot;
  subscription?: {
    id: string;
    customer: { id: string; name: string; phone: string | null };
    plan: { id: string; name: string } | null;
  };
};

export type SubscriptionDetail = Subscription & {
  policy: Dashboard['policy'];
  occurrences: OccurrenceItem[];
  events: SubscriptionEventItem[];
  leaveRequests: LeaveRequestItem[];
  quantityRequests: ExtraMealRequestItem[];
};

export type HolidayItem = {
  id: string;
  holidayDate: string;
  slotId: string | null;
  name: string;
  extendExpiry: boolean;
  slot: { id: string; name: string } | null;
};

export type MenuItemRow = {
  id?: string;
  name: string;
  description: string | null;
  preference: MealPreference;
  customLabel: string | null;
};

export type DailyMenuSlot = {
  slot: { id: string | null; name: string; startMinute: number };
  source: 'DAILY' | 'WEEKLY_TEMPLATE' | 'NONE';
  menuId?: string;
  templateId?: string;
  name: string | null;
  items: MenuItemRow[];
};

export type DailyMenuResponse = {
  serviceDate: string;
  weekday: number;
  slots: DailyMenuSlot[];
};

export type WeeklyMenuResponse = {
  slots: { id: string | null; name: string; startMinute: number }[];
  templates: {
    id: string;
    weekday: number;
    name: string;
    slotId: string;
    slot: ServiceSlot;
    items: MenuItemRow[];
  }[];
};

export const WEEKDAYS = [
  { id: 1, short: 'Mon', label: 'Monday' },
  { id: 2, short: 'Tue', label: 'Tuesday' },
  { id: 3, short: 'Wed', label: 'Wednesday' },
  { id: 4, short: 'Thu', label: 'Thursday' },
  { id: 5, short: 'Fri', label: 'Friday' },
  { id: 6, short: 'Sat', label: 'Saturday' },
  { id: 7, short: 'Sun', label: 'Sunday' },
] as const;

export function formatWeekdays(days: number[]) {
  if (days.length === 7) return 'Daily (Mon–Sun)';
  if (days.length === 6 && !days.includes(7)) return 'Mon–Sat';
  if (days.length === 5 && !days.includes(6) && !days.includes(7))
    return 'Mon–Fri';
  return days
    .slice()
    .sort((a, b) => a - b)
    .map((d) => WEEKDAYS.find((w) => w.id === d)?.short ?? String(d))
    .join(', ');
}

export function minuteLabel(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function preferenceLabel(pref: MealPreference, custom?: string | null) {
  if (pref === 'VEG') return 'Veg';
  if (pref === 'NON_VEG') return 'Non-Veg';
  return custom?.trim() || 'Custom';
}

export function pricingLabel(pricing: PricingModel) {
  if (pricing === 'PREPAID_UNITS') return 'Prepaid meals';
  if (pricing === 'FIXED_PERIOD') return 'Fixed price';
  return 'Pay per delivery';
}

export function subUrl(data: Dashboard, id?: string, mode?: 'new') {
  return (
    '/vendor?tenant=' +
    data.tenant.id +
    '&view=subscriptions' +
    (id ? '&subscription=' + id : '') +
    (mode ? '&mode=' + mode : '')
  );
}

export function planUrl(data: Dashboard, id?: string, mode?: 'new' | 'edit') {
  return (
    '/vendor?tenant=' +
    data.tenant.id +
    '&view=plans' +
    (id ? '&plan=' + id : '') +
    (mode ? '&mode=' + mode : '')
  );
}
