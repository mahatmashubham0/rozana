import { Prisma } from '@prisma/client';

// Group by customer before netting advances so one account's credit never hides another's dues.
export async function financialSummary(
  tx: Prisma.TransactionClient,
  tenantId: string,
  customerId?: string,
) {
  const where = { tenantId, customerId };
  const charges = await tx.charge.groupBy({
    by: ['customerId'],
    where,
    _sum: { amount: true },
  });
  const payments = await tx.payment.groupBy({
    by: ['customerId'],
    where,
    _sum: { amount: true },
  });
  const opening = await tx.openingBalance.findMany({
    where,
    select: { customerId: true, netAmount: true },
  });
  const refunds = await tx.refund.findMany({
    where: { tenantId, payment: customerId ? { customerId } : undefined },
    select: { amount: true, payment: { select: { customerId: true } } },
  });
  const zero = new Prisma.Decimal(0);
  const balances = new Map<string, Prisma.Decimal>();
  function add(id: string, value: Prisma.Decimal) {
    balances.set(id, (balances.get(id) ?? zero).plus(value));
  }
  let revenue = zero,
    received = zero;
  for (const row of opening) add(row.customerId, row.netAmount);
  for (const { customerId: id, _sum } of charges) {
    const amount = _sum.amount ?? zero;
    revenue = revenue.plus(amount);
    add(id, amount);
  }
  for (const { customerId: id, _sum } of payments) {
    const amount = _sum.amount ?? zero;
    received = received.plus(amount);
    add(id, amount.negated());
  }
  for (const row of refunds) add(row.payment.customerId, row.amount);
  let outstanding = zero,
    credit = zero;
  for (const value of balances.values()) {
    if (value.gt(0)) outstanding = outstanding.plus(value);
    else credit = credit.minus(value);
  }
  return {
    revenue: revenue.toFixed(2),
    received: received.toFixed(2),
    outstanding: outstanding.toFixed(2),
    credit: credit.toFixed(2),
  };
}
