import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CreditPolicyDto } from '../dto';

type Line = {
  serviceId: string;
  quantity: number;
  credits?: number | null;
  weekdays?: number[];
};
export function entitlement(
  items: Line[],
  days: number,
  weekdays: number[],
  start = '2024-01-01',
) {
  const first = (new Date(start).getUTCDay() + 6) % 7;
  const total = items.reduce((sum, item) => {
    const count = (item.weekdays ?? weekdays).reduce(
      (n, w) =>
        n + Math.floor(days / 7) + Number((w - 1 - first + 7) % 7 < days % 7),
      0,
    );
    return sum.add(
      new Prisma.Decimal(item.credits ?? item.quantity).mul(count),
    );
  }, new Prisma.Decimal(0));
  if (!total.isPositive() || total.isZero() || total.gt(999999))
    throw new BadRequestException(
      'Choose a schedule with 0.001 to 999999 units.',
    );
  return total.toNumber();
}
export function policy(
  input: unknown,
  items: Line[],
  whole: boolean,
  price: number,
) {
  const rules = {
    ...new CreditPolicyDto(),
    ...(input as Partial<CreditPolicyDto>),
  };
  if (new Set(items.map((i) => i.serviceId)).size !== 1)
    throw new BadRequestException(
      'Use one product per credit account. Combine slots of the same product or create separate subscriptions.',
    );
  if (
    whole &&
    [
      rules.carryLimit,
      rules.extraLimit,
      ...items.map((i) => i.credits ?? i.quantity),
    ].some((x) => !Number.isInteger(x))
  )
    throw new BadRequestException('Use whole units for meals.');
  if (rules.unused === 'LIMITED' && !rules.carryLimit)
    throw new BadRequestException('Set a positive carry limit.');
  if (new Prisma.Decimal(price).mul(100).lt(rules.minimumPaise))
    throw new BadRequestException(
      'Minimum advance exceeds the subscription price.',
    );
  return rules;
}
