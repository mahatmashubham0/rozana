export type Policy = {
  autoBilling?: string | null;
  expiryNoticeDays: number;
  skipMode: 'DISABLED' | 'BEFORE_SLOT' | 'LOCAL_CLOCK';
  clockMinute: number | null;
  leadMinutes: number | null;
  daysBefore: number | null;
  breakfastCutoff: number | null;
  lunchCutoff: number | null;
  dinnerCutoff: number | null;
  leavePolicy: 'APPROVAL_REQUIRED' | 'AUTOMATIC' | 'DISABLED';
  leaveNoticeHours: number | null;
  maxLeaveDays: number | null;
  extensionRule: 'NONE' | 'PER_LEAVE_DAY' | 'PER_SKIPPED_SLOT';
  extensionLimitDays: number | null;
};
export type Chart = {
  from: string;
  to: string;
  series: { day: string; revenue: string; payments: string }[];
};
export type Dashboard = {
  tenant: {
    id: string;
    businessName: string;
    ownerName: string;
    logo: string | null;
    address: string;
    city: string | null;
    area: string | null;
    phone: string;
    email: string | null;
    gstNumber: string | null;
    upiId: string | null;
    notes: string | null;
    joinCode: string;
    timezone: string;
    currency: string;
  };
  role: 'OWNER' | 'MANAGER';
  today: string;
  policy: Policy;
  notifications: {
    id: string;
    title: string;
    message: string;
    readAt: string | null;
    createdAt: string;
  }[];
  unread: number;
  inviteUrl: string;
  finance: { revenue: string; received: string; outstanding: string };
  customers: {
    total: number;
    active: number;
    inactive: number;
    vacation: number;
  };
  todayStats: {
    scheduled: number;
    completed: number;
    pending: number;
    breakfast: number;
    lunch: number;
    dinner: number;
  };
  requests: {
    joins: number;
    leave: number;
    quantity: number;
    expiring: number;
  };
  subscriptions?: {
    active: number;
    paused: number;
    scheduled: number;
    expiring: number;
    expired: number;
    skippedToday: number;
    onLeaveToday: number;
    upcomingRenewals: {
      id: string;
      customerId: string;
      customerName: string;
      planName: string | null;
      effectiveEnd: string | null;
      remainingMeals: number | null;
    }[];
  };
  activity: { label: string; at: string }[];
  chart: Chart;
};
export const vendorApi = (d: Dashboard) => 'vendors/' + d.tenant.id + '/';
export const dateLabel = (day: string, long = false) =>
  new Date(day).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: long ? 'long' : 'short',
    ...(long ? { weekday: 'long', year: 'numeric' } : {}),
  });
export function timestamp(date: string, timeZone: string) {
  return new Date(date).toLocaleString('en-IN', {
    timeZone,
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}
