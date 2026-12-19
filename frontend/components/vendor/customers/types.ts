import type { Dashboard } from '../types';
export type Page<T> = {
  items: T[];
  total: number;
  limit: number;
  page: number;
};
export type Customer = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  area: string | null;
  notes: string | null;
  isActive: boolean;
  onVacation: boolean;
  archivedAt: string | null;
  serviceStart: string | null;
  liveFrom: string;
  unitRate: string | null;
  defaultQuantity: string;
  customerLink: {
    status: string;
    user?: { name: string; email: string };
  } | null;
};
export type Profile = Customer & {
  finance: {
    outstanding: string;
    credit: string;
    revenue: string;
    received: string;
  };
  openingBalance: {
    netAmount: string;
    priorBalance: string;
    liveFrom: string;
  } | null;
  openingPlan: {
    originalStart: string;
    originalEnd: string;
    agreedPrice: string;
    remainingUnits: string;
    openingUsage: { consumedUnits: string; totalUnits: string };
  } | null;
};
export type RequestItem = {
  id: string;
  updatedAt: string;
  user: {
    name: string;
    phone: string | null;
    email: string;
    customerCity: string | null;
    customerAddress: string | null;
  };
  matches: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    linked: boolean;
    archived: boolean;
  }[];
};
export type RecordRow = {
  pricing: string;
  id: string;
  amount: string;
  paidOn: string | null;
  method: string | null;
  source: string;
  reference: string | null;
  refunds?: { amount: string; reason: string }[];
  originalStart: string;
  originalEnd: string | null;
  effectiveEnd: string | null;
  status: string;
  agreedPrice: string;
  includedUnits: string | null;
  openingUsage: { consumedUnits: string; totalUnits: string } | null;
  serviceDate: string;
  description: string;
  quantity: string;
  unitRate: string;
  delivered: boolean;
};
export type WorkspaceProps = { data: Dashboard };
export const url = (data: Dashboard, id?: string, mode?: 'edit' | 'new') =>
  '/vendor?tenant=' +
  data.tenant.id +
  '&view=customers' +
  (id ? '&customer=' + id : '') +
  (mode ? '&mode=' + mode : '');
export const money = (amount: string | number, currency: string) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(Number(amount));
export const day = (date?: string | null) =>
  date
    ? new Date(date).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'Date unavailable';
export const status = (c: Customer) =>
  c.archivedAt
    ? 'Archived'
    : !c.isActive
      ? 'Inactive'
      : c.onVacation
        ? 'On vacation'
        : 'Active';
