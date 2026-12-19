import { Injectable, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { OpeningDto } from '../dto';
import type { Context } from '../../db';

@Injectable()
export class OpeningService {
  async import(
    { tx, tenant, today }: Context,
    customerId: string,
    input: OpeningDto,
    wholeUnits: boolean,
  ) {
    const {
      start,
      expiry,
      joinedOn,
      totalUnits,
      consumedUnits,
      planAmount,
      previousPayments = [],
      advance = 0,
      priorBalance = 0,
    } = input;
    if (
      joinedOn < '1900-01-01' ||
      joinedOn > start ||
      start > today ||
      expiry < start
    )
      throw new BadRequestException(
        'Check the joining date, subscription start and expiry. The plan must have started by today.',
      );
    if (
      consumedUnits > totalUnits ||
      (wholeUnits &&
        (!Number.isInteger(totalUnits) || !Number.isInteger(consumedUnits)))
    )
      throw new BadRequestException(
        'Meal counts must be whole numbers and consumed meals cannot exceed the plan.',
      );
    const refs = new Set<string>();
    let paid = new Prisma.Decimal(advance);
    for (const row of previousPayments) {
      if (row.paidOn && (row.paidOn >= today || row.paidOn < joinedOn))
        throw new BadRequestException(
          'Historical payments must be on or after joining and before today.',
        );
      if (row.reference) {
        const ref = row.reference.toLowerCase();
        if (refs.has(ref))
          throw new BadRequestException('A payment reference appears twice.');
        refs.add(ref);
      }
      paid = paid.plus(row.amount);
    }
    const netAmount = new Prisma.Decimal(planAmount)
      .plus(priorBalance)
      .minus(paid);
    const tenantId = tenant.id,
      liveFrom = new Date(today);
    // Only the signed net position affects the live ledger. All imported receipts stay historical.
    const opening = await tx.openingBalance.create({
      data: {
        tenantId,
        customerId,
        liveFrom,
        sourceKey: 'crm:' + customerId,
        netAmount,
        priorBalance,
      },
    });
    const records: Prisma.HistoricalPaymentCreateManyInput[] =
      previousPayments.map((p, i) => ({
        tenantId,
        liveFrom,
        openingId: opening.id,
        sourceKey: 'receipt-' + i,
        amount: p.amount,
        paidOn: p.paidOn ? new Date(p.paidOn) : null,
        reference: p.reference,
      }));
    if (advance)
      records.push({
        tenantId,
        liveFrom,
        openingId: opening.id,
        sourceKey: 'advance',
        amount: advance,
      });
    if (records.length)
      await tx.historicalPayment.createMany({ data: records });
    const end = new Date(expiry);
    const plan = await tx.subscription.create({
      data: {
        tenantId,
        customerId,
        sourceKey: 'crm-opening',
        originalStart: new Date(start),
        originalEnd: end,
        effectiveEnd: end,
        billedThroughAtOpening: end,
        status: expiry < today ? 'EXPIRED' : 'ACTIVE',
        pricing: 'PREPAID_UNITS',
        billingFrequency: 'ONE_TIME',
        agreedPrice: planAmount,
        includedUnits: totalUnits,
      },
    });
    await tx.openingUsage.create({
      data: { tenantId, subscriptionId: plan.id, totalUnits, consumedUnits },
    });
    return {
      remainingUnits: new Prisma.Decimal(totalUnits)
        .minus(consumedUnits)
        .toString(),
      openingBalance: netAmount.toFixed(2),
      pendingDues: Prisma.Decimal.max(netAmount, 0).toFixed(2),
      advanceCredit: Prisma.Decimal.max(netAmount.negated(), 0).toFixed(2),
    };
  }
}
