import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  balance,
  base,
  deadline,
  debitSize,
  millis,
  movements,
  units,
  type Account,
  type Tx,
} from './account.helper';

// Scheduled rows are already sorted by tenant-local date and slot. Recompute on reads too,
// so expired holds cannot obscure grace-day availability before the next sync.
export function reservationTargets(
  rows: {
    id: string;
    plannedQuantity: Prisma.Decimal;
    item: { quantity: Prisma.Decimal; credits: Prisma.Decimal | null };
  }[],
  available: number,
) {
  let free = Math.max(0, available);
  const targets = new Map<string, number>();
  for (const o of rows) {
    if (free === 0) break;
    const amount = Math.min(free, debitSize(o.item, o.plannedQuantity));
    targets.set(o.id, amount);
    free -= amount;
  }
  return targets;
}
@Injectable()
export class ReservationsService {
  // Each hold belongs to one occurrence. Store only changes so resync, skip and resume are idempotent.
  async sync(
    tx: Tx,
    tenantId: string,
    id: string,
    today: string,
    actorId?: string,
  ) {
    const sub = await tx.subscription.findFirst({ where: { tenantId, id } });
    if (!sub?.creditTerms) return;
    const s = sub as Account;
    const entries = await movements(tx, s);
    const b = balance(entries);
    const held = new Map<string, { amount: number; date: Date }>();
    for (const e of entries) {
      if (e.kind !== 'RESERVE' && e.kind !== 'RELEASE') continue;
      const key = e.occurrenceId!;
      held.set(key, {
        date: e.serviceDate,
        amount: (held.get(key)?.amount ?? 0) + millis(e.units),
      });
    }
    const free = Math.max(0, b.remaining);
    const updates: Prisma.UnitEntryCreateManyInput[] = [];
    function reconcile(
      occurrenceId: string,
      serviceDate: Date,
      target: number,
    ) {
      const delta = target - (held.get(occurrenceId)?.amount ?? 0);
      held.delete(occurrenceId);
      if (delta)
        updates.push({
          ...base(s),
          occurrenceId,
          serviceDate,
          actorId,
          operationKey: randomUUID(),
          kind: delta > 0 ? 'RESERVE' : 'RELEASE',
          reason:
            delta > 0 ? 'Scheduled delivery' : 'Schedule or balance changed',
          units: units(delta),
        });
    }
    if (b.granted && free && ['ACTIVE', 'SCHEDULED'].includes(s.status)) {
      const upcoming = await tx.occurrence.findMany({
        where: {
          tenantId,
          subscriptionId: id,
          status: 'SCHEDULED',
          serviceDate: { gte: new Date(today), lte: new Date(deadline(s)) },
        },
        include: { item: true },
        orderBy: [
          { serviceDate: 'asc' },
          { item: { slot: { startMinute: 'asc' } } },
          { id: 'asc' },
        ],
      });
      const targets = reservationTargets(upcoming, free);
      for (const o of upcoming) {
        reconcile(o.id, o.serviceDate, targets.get(o.id) ?? 0);
      }
    }
    for (const [oid, h] of held) reconcile(oid, h.date, 0);
    if (updates.length) await tx.unitEntry.createMany({ data: updates });
  }
}
