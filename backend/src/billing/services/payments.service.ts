import { BadRequestException, Injectable } from '@nestjs/common';
import type { Customer } from '@prisma/client';
import type { Context } from '../../db';
import type { PaymentDto } from '../dto';
import { CreditsService } from '../../subscriptions/services/credits.service';
import { account, money } from '../../subscriptions/services/account.helper';
import { cents } from './ledger.service';
// A gateway adapter must verify its signature before producing a confirmed receipt.
export abstract class PaymentSource<T> {
  abstract confirm(input: T): Promise<PaymentDto>;
}
@Injectable()
export class ManualSource extends PaymentSource<PaymentDto> {
  async confirm(x: PaymentDto) {
    return x;
  }
}
@Injectable()
export class PaymentsService {
  constructor(
    private manual: ManualSource,
    private credits: CreditsService,
  ) {}
  record(ctx: Context, c: Customer, dto: PaymentDto, actorId: string) {
    return this.capture(ctx, c, this.manual, dto, actorId);
  }
  async capture<T>(
    { tx, today }: Context,
    c: Customer,
    source: PaymentSource<T>,
    input: T,
    actorId: string,
  ) {
    const d = await source.confirm(input);
    if (
      new Date(d.date) < c.liveFrom ||
      d.date > today ||
      cents(d.amount) <= 0n
    )
      throw new BadRequestException(
        'Use a positive receipt within live service dates.',
      );
    const reference = d.reference?.trim().toUpperCase() || null;
    const row = await tx.payment.create({
      data: {
        tenantId: c.tenantId,
        customerId: c.id,
        liveFrom: c.liveFrom,
        operationKey: d.operationKey,
        paidOn: new Date(d.date),
        method: d.method,
        notes: d.notes,
        reference,
        externalTransactionId: reference,
        amount: money(cents(d.amount)),
      },
    });
    if (d.subscriptionId) {
      const s = await account(tx, c.tenantId, d.subscriptionId, c.id);
      if (!['SCHEDULED', 'ACTIVE', 'PAUSED'].includes(s.status))
        throw new BadRequestException('Choose an open subscription.');
      await tx.installment.create({
        data: {
          tenantId: c.tenantId,
          customerId: c.id,
          subscriptionId: s.id,
          actorId,
          operationKey: 'manual:' + row.id,
          amountPaise: cents(d.amount),
          method: d.method,
          reference: reference || row.id,
          paymentId: row.id,
          status: 'SUCCESSFUL',
          decidedAt: new Date(),
        },
      });
      await this.credits.grant(tx, s, today, actorId, false);
    }
    return { id: row.id };
  }
}
