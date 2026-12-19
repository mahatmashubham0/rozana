import {
  BadRequestException,
  Injectable,
  ConflictException,
} from '@nestjs/common';
import type { Context } from '../../db';
import { money, paise } from '../../subscriptions/services/account.helper';
import { positive, sum, cents } from './ledger.service';
import type { RefundDto } from '../dto';
const min = (a: bigint, b: bigint) => (a < b ? a : b);
@Injectable()
export class SettlementService {
  async apply(
    { tx, tenant: { id: tenantId } }: Context,
    customerId: string,
    priority?: string,
  ) {
    const where = { tenantId, customerId };
    const bills = await tx.invoice.findMany({
      where: { ...where, status: { in: ['ISSUED', 'PARTIAL', 'PAID'] } },
      include: { charges: true, paymentAllocations: true },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
    });
    if (priority) {
      const i = bills.findIndex(
        (x) => x.id === priority && x.status !== 'PAID',
      );
      if (i < 0)
        throw new BadRequestException(
          'Choose an unpaid invoice for this customer.',
        );
      bills.unshift(...bills.splice(i, 1));
    }
    const opening = await tx.openingBalance.findFirst({ where });
    let net = opening ? paise(opening.netAmount) : 0n;
    const invoices = bills.map((bill) => {
      const total = sum(bill.charges, (x) => paise(x.amount)),
        paid = sum(
          bill.paymentAllocations,
          (x) => paise(x.amount) - paise(x.released),
        );
      net += paise(bill.appliedCredit) - positive(-total);
      return {
        bill,
        total,
        due: positive(total - paid - paise(bill.appliedCredit)),
      };
    });
    let credit = positive(-net),
      reserve = positive(net);
    const payments = (
      await tx.payment.findMany({
        where,
        include: { refunds: true, paymentAllocations: true },
        orderBy: [{ paidOn: 'asc' }, { createdAt: 'asc' }],
      })
    ).map((p) => {
      let available =
        paise(p.amount) -
        sum(p.refunds, (x) => paise(x.amount)) -
        sum(p.paymentAllocations, (x) => paise(x.amount) - paise(x.released));
      const held = min(available, reserve);
      reserve -= held;
      available -= held;
      return { p, available };
    });
    for (const row of invoices) {
      const { bill, total } = row;
      let due = row.due;
      const applied = min(credit, due);
      due -= applied;
      credit -= applied;
      for (const entry of payments) {
        if (!due) break;
        const { p } = entry;
        if (
          !entry.available ||
          p.paymentAllocations.some((a) => a.invoiceId === bill.id)
        )
          continue;
        const use = min(entry.available, due);
        await tx.paymentAllocation.create({
          data: {
            ...where,
            paymentId: p.id,
            invoiceId: bill.id,
            amount: money(use),
          },
        });
        entry.available -= use;
        due -= use;
      }
      const status = !due ? 'PAID' : due < total ? 'PARTIAL' : 'ISSUED';
      if (applied || bill.status !== status)
        await tx.invoice.update({
          where: { id: bill.id },
          data: { status, appliedCredit: { increment: money(applied) } },
        });
    }
  }
  async refund(
    { tx, tenant: { id: tenantId } }: Context,
    customerId: string,
    dto: RefundDto,
  ) {
    const p = await tx.payment.findFirst({
      where: { tenantId, customerId, id: dto.paymentId },
      include: {
        refunds: true,
        paymentAllocations: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!p) throw new BadRequestException('Receipt unavailable.');
    const amount = money(cents(dto.amount));
    const remaining =
      paise(p.amount) - sum(p.refunds, (x) => paise(x.amount)) - paise(amount);
    if (remaining < 0n)
      throw new ConflictException('Refund exceeds this receipt.');
    let release = positive(
      sum(p.paymentAllocations, (x) => paise(x.amount) - paise(x.released)) -
        remaining,
    );
    const releases = [];
    for (const a of p.paymentAllocations) {
      const use = min(release, paise(a.amount) - paise(a.released));
      if (!use) continue;
      await tx.paymentAllocation.update({
        where: { id: a.id },
        data: { released: { increment: money(use) } },
      });
      await tx.invoice.update({
        where: { id: a.invoiceId },
        data: { status: 'ISSUED' },
      });
      releases.push({ allocation: a.id, amount: money(use).toFixed(2) });
      release -= use;
    }
    const refund = await tx.refund.create({
      data: {
        tenantId,
        paymentId: p.id,
        operationKey: dto.operationKey,
        amount,
        reason: dto.reason,
      },
    });
    return { id: refund.id, releases };
  }
}
