import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Customer, Frequency } from '@prisma/client';
import { type Context } from '../../db';
import { dateIso, addDays, diffDays, isoWeekday } from '../../subscriptions';
import { SettlementService } from './settlement.service';
import type { InvoiceDto } from '../dto';

export function windowFor(day: string, cycle: Frequency) {
  if (cycle === 'DAILY') return [day, day];
  if (cycle === 'WEEKLY') {
    const start = addDays(day, 1 - isoWeekday(day));
    return [start, addDays(start, 6)];
  }
  const d = new Date(day);
  return [
    day.slice(0, 7) + '-01',
    dateIso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))),
  ];
}
function nextCycle(start: string, cycle: Frequency, index: number) {
  if (cycle !== 'MONTHLY')
    return addDays(start, index * (cycle === 'WEEKLY' ? 7 : 1));
  const d = new Date(start);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + index + 1, 0),
  );
  last.setUTCDate(Math.min(d.getUTCDate(), last.getUTCDate()));
  return dateIso(last);
}
@Injectable()
export class InvoicesService {
  constructor(private settle: SettlementService) {}
  async fixed({ tx, today }: Context, c: Customer) {
    const { tenantId, id: customerId, liveFrom } = c;
    const contracts = await tx.subscription.findMany({
      where: {
        tenantId,
        customerId,
        pricing: 'FIXED_PERIOD',
        originalStart: { lte: new Date(today) },
        status: { in: ['ACTIVE', 'EXPIRED'] },
      },
      include: {
        charges: {
          where: { kind: 'PLAN_PERIOD' },
          select: { serviceDate: true },
        },
      },
    });
    for (const s of contracts) {
      const start = dateIso(s.originalStart),
        end = dateIso(s.originalEnd ?? s.effectiveEnd ?? new Date(today)),
        cycle = s.billingFrequency;
      const exists = new Set(s.charges.map((x) => dateIso(x.serviceDate)));
      const rows = [];
      for (let n = 0, date = start; date <= end && date <= today; n++) {
        const next =
          cycle === 'ONE_TIME'
            ? addDays(end, 1)
            : nextCycle(start, cycle, n + 1);
        const stop = next > end ? end : addDays(next, -1);
        if (
          new Date(date) >= liveFrom &&
          (!s.billedThroughAtOpening ||
            new Date(date) > s.billedThroughAtOpening) &&
          !exists.has(date)
        )
          rows.push({
            tenantId,
            customerId,
            liveFrom,
            subscriptionId: s.id,
            kind: 'PLAN_PERIOD' as const,
            sourceKey: 'period:' + s.id + ':' + date,
            description: 'Fixed subscription · ' + date + ' – ' + stop,
            quantity: 1,
            amount: s.agreedPrice,
            unitRate: s.agreedPrice,
            serviceDate: new Date(date),
            periodEnd: new Date(stop),
          });
        date = next;
      }
      if (rows.length) await tx.charge.createMany({ data: rows });
    }
  }
  async manual(ctx: Context, c: Customer, d: InvoiceDto) {
    if (
      d.start > d.end ||
      d.end > ctx.today ||
      d.due < d.end ||
      diffDays(d.end, d.start) > 366
    )
      throw new BadRequestException(
        'Choose a completed period up to a year and a valid due date.',
      );
    if (d.period !== 'CUSTOM') {
      const [start, end] = windowFor(d.start, d.period);
      if (d.start !== start || d.end !== end)
        throw new BadRequestException('Choose a complete calendar period.');
    }
    await this.fixed(ctx, c);
    return this.issue(ctx, c, d.start, d.end, d.due);
  }
  async issue(
    ctx: Context,
    c: Customer,
    from: string,
    to: string,
    due: string,
  ) {
    const { tenantId, id: customerId, liveFrom } = c,
      { tx } = ctx;
    const periodStart = new Date(from) < liveFrom ? liveFrom : new Date(from),
      periodEnd = new Date(to);
    const where = {
      tenantId,
      customerId,
      invoiceId: null,
      serviceDate: { gte: periodStart, lte: periodEnd },
    };
    const count = await tx.charge.count({ where });
    if (!count)
      throw new ConflictException('No unbilled charges in this period.');
    const bill = await tx.invoice.create({
      data: {
        tenantId,
        customerId,
        liveFrom,
        periodStart,
        periodEnd,
        dueDate: new Date(due),
        number:
          'INV-' +
          to.replaceAll('-', '') +
          '-' +
          randomUUID().slice(0, 8).toUpperCase(),
      },
    });
    const attached = await tx.charge.updateMany({
      where,
      data: { invoiceId: bill.id },
    });
    if (attached.count !== count)
      throw new ConflictException('Charges have changed. Retry.');
    await tx.invoice.update({
      where: { id: bill.id },
      data: { status: 'ISSUED' },
    });
    await this.settle.apply(ctx, customerId);
    return { id: bill.id, number: bill.number };
  }
  async auto(ctx: Context, c: Customer, cycle: Frequency) {
    await this.fixed(ctx, c);
    const charges = await ctx.tx.charge.findMany({
      where: { tenantId: c.tenantId, customerId: c.id, invoiceId: null },
      select: { serviceDate: true },
      distinct: ['serviceDate'],
      orderBy: { serviceDate: 'asc' },
    });
    const dates = new Map(
      charges.map((x) => {
        const [a, b] = windowFor(dateIso(x.serviceDate), cycle);
        return [a, b];
      }),
    );
    const issued = [];
    for (const [start, end] of dates) {
      if (end >= ctx.today || issued.length === 12) break;
      issued.push(await this.issue(ctx, c, start, end, addDays(ctx.today, 7)));
    }
    if (!issued.length) await this.settle.apply(ctx, c.id);
    return issued;
  }
}
