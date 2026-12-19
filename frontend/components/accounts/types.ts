export const defaults = {
  unused: 'MONEY',
  graceDays: 0,
  adjustmentDays: 30,
  carryLimit: 0,
  extraLimit: 0,
  extraPricePaise: 0,
  approveExtra: true,
  billAtRenewal: false,
  approvePartial: false,
  minimumPaise: 0,
  requireOtp: false,
  allowPause: true,
  extendPause: false,
};
export type Rules = typeof defaults;
export type Account = {
  id: string;
  today: string;
  status: string;
  terms: Rules & { unit: string; product: string; name: string };
  approved: boolean;
  pricePaise: string;
  starts: string;
  expires: string;
  consumeThrough: string;
  purchased: string;
  units: {
    granted: number;
    consumed: number;
    remaining: number;
    reserved: number;
    available: number;
    expired: number;
    carried: number;
    adjusted: number;
  };
  money: { paidPaise: string; outstandingPaise: string; deferredPaise: string };
  renewal: {
    nextId?: string;
    validUntil: string;
    unused: number;
    carry: number;
    discountPaise: string;
    payablePaise: string;
  };
  payments: {
    id: string;
    method: string;
    reference: string;
    status: string;
    amountPaise: string;
    refundablePaise: string;
    paymentId?: string;
    createdAt: string;
    refunds: {
      id: string;
      amountPaise: string;
      reason: string;
      createdAt: string;
    }[];
  }[];
  charges: {
    id: string;
    description: string;
    amountPaise: string;
    createdAt: string;
  }[];
  ledger: {
    id: string;
    kind: string;
    units: string;
    reason: string;
    serviceDate: string;
    extraPaise: string;
    deliveryId?: string;
  }[];
  upcoming: {
    id: string;
    slot: string;
    date: string;
    quantity: string;
    reserved: number;
    otp?: string;
  }[];
};
export type Summary = {
  serviceId: string;
  product: string;
  unit: string;
  sold: number;
  consumed: number;
  remaining: number;
  reserved: number;
  negative: number;
  expired: number;
  carried: number;
  active: number;
  renewals: number;
};
export function rupees(value: string | number) {
  const n = BigInt(value),
    abs = n < 0n ? -n : n;
  const fraction = abs % 100n;
  return (
    (n < 0n ? '−' : '') +
    '₹' +
    (abs / 100n).toLocaleString('en-IN') +
    (fraction ? '.' + String(fraction).padStart(2, '0') : '')
  );
}
export function toPaise(input: string) {
  if (!/^-?\d+(\.\d{1,2})?$/.test(input))
    throw new Error('Enter a rupee amount with up to two decimal places.');
  const [whole, part = ''] = input.replace('-', '').split('.');
  const n = Number(whole + part.padEnd(2, '0'));
  if (!Number.isSafeInteger(n)) throw new Error('Amount is too large.');
  return input.startsWith('-') ? -n : n;
}
