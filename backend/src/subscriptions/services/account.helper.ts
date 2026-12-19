import { balance } from '../../db/unit-totals';

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma, type Subscription } from '@prisma/client';
import type { CreditPolicyDto } from '../../plans';
import { addDays, dateIso } from './cutoff.helper';

export type Tx = Prisma.TransactionClient;
export type Terms = CreditPolicyDto & {
  serviceId: string;
  product: string;
  unit: string;
  whole: boolean;
  name: string;
};
export type Account = Subscription & { creditTerms: Terms };
export const terms = (s: Subscription) =>
  s.creditTerms as unknown as Terms | null;
export const millis = (n: Prisma.Decimal | number) =>
  new Prisma.Decimal(n).mul(1000).toNumber();
export const units = (n: number) => new Prisma.Decimal(n).div(1000);
export const paise = (n: Prisma.Decimal) => BigInt(n.mul(100).toFixed(0));
export const money = (n: bigint) => new Prisma.Decimal(n.toString()).div(100);
export const priced = (milli: number, rate: bigint) =>
  (BigInt(milli) * rate + 500n) / 1000n;
export const end = (s: Account) => dateIso(s.effectiveEnd ?? s.originalEnd!);
export const deadline = (s: Account) =>
  addDays(end(s), s.creditTerms.graceDays);
export const identity = (s: Account) => ({
  tenantId: s.tenantId,
  customerId: s.customerId,
  subscriptionId: s.id,
});
export const base = (s: Account) => ({
  ...identity(s),
  serviceId: s.creditTerms.serviceId,
  unit: s.creditTerms.unit,
});
export async function account(
  tx: Tx,
  tenantId: string,
  id: string,
  customerId?: string,
) {
  const s = await tx.subscription.findFirst({
    where: { tenantId, id, customerId },
  });
  if (!s?.creditTerms)
    throw new NotFoundException('Subscription account not found.');
  return s as Account;
}
export async function audit(
  tx: Tx,
  actorId: string,
  s: Account,
  action: string,
  details: Prisma.InputJsonObject,
) {
  await tx.auditLog.create({
    data: {
      tenantId: s.tenantId,
      actorId,
      action,
      entityId: s.id,
      entityType: 'SubscriptionAccount',
      details,
    },
  });
}

export { balance };
export const movements = (tx: Tx, s: Account) =>
  tx.unitEntry.findMany({
    where: identity(s),
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
  });
export function renewal(
  s: Account,
  b: ReturnType<typeof balance>,
  today: string,
) {
  const p = s.creditTerms,
    validUntil = addDays(deadline(s), p.adjustmentDays);
  const unused = Math.max(0, b.remaining + b.expired);
  const eligible = s.status !== 'CANCELLED' && today <= validUntil ? unused : 0;
  // Promotional credits and carry are used first. Only purchased units can fund a discount.
  const paidUnits = Math.min(eligible, b.granted);
  const discount =
    p.unused === 'MONEY' && b.granted
      ? (BigInt(paidUnits) * paise(s.agreedPrice) + BigInt(b.granted) / 2n) /
        BigInt(b.granted)
      : 0n;
  const carry =
    p.unused === 'FULL'
      ? eligible
      : p.unused === 'LIMITED'
        ? Math.min(eligible, millis(p.carryLimit))
        : 0;
  return { validUntil, unused, discount, carry };
}

export async function charge(
  tx: Tx,
  s: Account,
  key: string,
  description: string,
  value: bigint,
  date: string,
  deliveryId?: string,
) {
  if (!value) return;
  const { liveFrom } = await tx.customer.findUniqueOrThrow({
    where: { tenantId_id: { tenantId: s.tenantId, id: s.customerId } },
    select: { liveFrom: true },
  });
  if (new Date(date) < liveFrom || new Date(date) < s.originalStart)
    throw new BadRequestException('Charge precedes the active subscription.');
  const plan = key === 'plan';
  await tx.charge.create({
    data: {
      ...identity(s),
      liveFrom,
      description,
      sourceKey: key + ':' + s.id,
      kind: plan ? 'PLAN_PERIOD' : value < 0n ? 'DISCOUNT' : 'EXTRA',
      serviceDate: new Date(date),
      periodEnd: plan ? s.originalEnd : null,
      quantity: 1,
      unitRate: money(value).abs(),
      amount: money(value),
      deliveryId,
    },
  });
}
export function debitSize(
  item: { quantity: Prisma.Decimal; credits: Prisma.Decimal | null },
  quantity: Prisma.Decimal,
) {
  const value = (item.credits ?? item.quantity)
    .mul(quantity)
    .mul(1000)
    .div(item.quantity);
  if (!value.isInteger() || !value.isPositive())
    throw new BadRequestException(
      'Consumption must resolve to positive thousandths of a unit.',
    );
  return value.toNumber();
}
