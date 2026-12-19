import { ReservationsService } from './reservations.service';
import { terms } from './account.helper';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { CustomerSkipDto } from '../dto';
import {
  addDays,
  dateIso,
  DEFAULT_POLICY,
  diffDays,
  evaluateSlotCutoff,
  isoWeekday,
  maxDate,
  minDate,
  type PolicyShape,
} from './cutoff.helper';

type Tx = Prisma.TransactionClient;

@Injectable()
export class OccurrencesService {
  constructor(readonly reservations: ReservationsService) {}
  async loadPolicy(tx: Tx, tenantId: string): Promise<PolicyShape> {
    return (
      (await tx.tenantPolicy.findUnique({ where: { tenantId } })) ??
      DEFAULT_POLICY
    );
  }

  async syncExpiredStatuses(tx: Tx, tenantId: string, today: string) {
    const todayDate = new Date(today);
    await tx.subscription.updateMany({
      where: {
        tenantId,
        creditTerms: { equals: Prisma.DbNull },
        status: { in: ['ACTIVE', 'PAUSED'] },
        OR: [
          { effectiveEnd: { lt: todayDate } },
          { effectiveEnd: null, originalEnd: { lt: todayDate } },
        ],
      },
      data: { status: 'EXPIRED' },
    });
  }

  async syncSubscriptionWindow(
    tx: Tx,
    tenantId: string,
    subscriptionId: string,
    today: string,
    horizonDays = 35,
    customerScoped = false,
    holdDate = today,
  ) {
    const sub = await tx.subscription.findFirst({
      where: { tenantId, id: subscriptionId },
      include: {
        subscriptionItems: {
          include: { schedules: { select: { weekday: true } } },
        },
      },
    });
    if (!sub) return;
    const rules = terms(sub);
    if (
      rules &&
      !(await tx.unitEntry.findFirst({
        where: { tenantId, subscriptionId, kind: 'GRANT' },
      }))
    )
      return;
    const cust = customerScoped
      ? null
      : await tx.customer.findFirst({
          where: { tenantId, id: sub.customerId },
          select: { liveFrom: true, archivedAt: true },
        });
    if (cust?.archivedAt) return;
    if (!['ACTIVE', 'SCHEDULED'].includes(sub.status)) return;
    if (!sub.subscriptionItems.length) return;

    const startFloor = cust
      ? maxDate(dateIso(cust.liveFrom), dateIso(sub.originalStart))
      : dateIso(sub.originalStart);
    const boundStart = maxDate(today, startFloor);
    const termEnd = sub.effectiveEnd
      ? dateIso(sub.effectiveEnd)
      : sub.originalEnd
        ? dateIso(sub.originalEnd)
        : null;
    const endCap = termEnd ? addDays(termEnd, rules?.graceDays ?? 0) : null;
    const horizonEnd = addDays(today, horizonDays);
    const boundEnd = endCap ? minDate(endCap, horizonEnd) : horizonEnd;
    if (boundStart > boundEnd) return;

    const range = { gte: new Date(boundStart), lte: new Date(boundEnd) };
    const [existing, leaves, holidays] = await Promise.all([
      tx.occurrence.findMany({
        where: { tenantId, subscriptionId, serviceDate: range },
        select: { itemId: true, serviceDate: true },
      }),
      tx.leaveRequest.findMany({
        where: {
          tenantId,
          subscriptionId,
          status: 'APPROVED',
          startsOn: { lte: new Date(boundEnd) },
          endsOn: { gte: new Date(boundStart) },
        },
        select: { startsOn: true, endsOn: true, slotId: true },
      }),
      tx.vendorHoliday.findMany({
        where: { tenantId, holidayDate: range },
        select: { holidayDate: true, slotId: true },
      }),
    ]);

    const existingSet = new Set(
      existing.map((o) => o.itemId + ':' + dateIso(o.serviceDate)),
    );
    const remaining = rules
      ? await tx.unitEntry.aggregate({
          where: {
            tenantId,
            subscriptionId,
            kind: { notIn: ['RESERVE', 'RELEASE'] },
          },
          _sum: { units: true },
        })
      : null;
    let grace = remaining ? Number(remaining._sum.units ?? 0) * 1000 : 0;
    const toCreate: Prisma.OccurrenceCreateManyInput[] = [];

    for (let d = boundStart; d <= boundEnd; d = addDays(d, 1)) {
      const wd = isoWeekday(d);
      for (const item of sub.subscriptionItems) {
        if (!item.schedules.some((s) => s.weekday === wd)) continue;
        if (existingSet.has(item.id + ':' + d)) continue;

        const isHoliday = holidays.some(
          (h) =>
            dateIso(h.holidayDate) === d &&
            (h.slotId === null || h.slotId === item.slotId),
        );
        const isLeave = leaves.some(
          (l) =>
            dateIso(l.startsOn) <= d &&
            dateIso(l.endsOn) >= d &&
            (l.slotId === null || l.slotId === item.slotId),
        );

        if (termEnd && d > termEnd) {
          const cost = (item.credits ?? item.quantity).mul(1000).toNumber();
          if (grace < cost) continue;
          if (!isHoliday && !isLeave) grace -= cost;
        }
        toCreate.push({
          tenantId,
          subscriptionId,
          itemId: item.id,
          serviceDate: new Date(d),
          plannedQuantity: item.quantity,
          rateSnapshot: item.unitRate,
          status: isHoliday ? 'CANCELLED' : isLeave ? 'ON_LEAVE' : 'SCHEDULED',
        });
      }
    }

    if (toCreate.length) {
      await tx.occurrence.createMany({ data: toCreate, skipDuplicates: true });
    }
    if (rules)
      await this.reservations.sync(tx, tenantId, subscriptionId, holdDate);
  }

  async ensureDateOccurrences(
    tx: Tx,
    tenantId: string,
    subscriptionId: string,
    toDate: string,
    today: string,
    customerScoped = false,
  ) {
    const daysAhead = Math.max(35, diffDays(toDate, today) + 2);
    await this.syncSubscriptionWindow(
      tx,
      tenantId,
      subscriptionId,
      today,
      Math.min(daysAhead, 366),
      customerScoped,
    );
  }

  async applyExpiryExtension(
    tx: Tx,
    tenantId: string,
    subscriptionId: string,
    requestedDays: number,
    operationKey: string,
    reason: string,
    today: string,
    respectPolicyLimit = true,
    customerScoped = false,
  ): Promise<{ awardedDays: number; effectiveEnd: string | null }> {
    const sub = await tx.subscription.findFirst({
      where: { tenantId, id: subscriptionId },
      select: { id: true, originalEnd: true, effectiveEnd: true },
    });
    if (!sub || (!sub.effectiveEnd && !sub.originalEnd) || requestedDays <= 0) {
      return {
        awardedDays: 0,
        effectiveEnd: sub?.effectiveEnd ? dateIso(sub.effectiveEnd) : null,
      };
    }

    const baseOriginal = dateIso(sub.originalEnd ?? sub.effectiveEnd!);
    const currentEffective = dateIso(sub.effectiveEnd ?? sub.originalEnd!);
    const policy = await this.loadPolicy(tx, tenantId);

    let awarded = requestedDays;
    if (
      respectPolicyLimit &&
      policy.extensionLimitDays !== null &&
      policy.extensionLimitDays !== undefined
    ) {
      const alreadyExtended = Math.max(
        0,
        diffDays(currentEffective, baseOriginal),
      );
      const remainingAllowance = Math.max(
        0,
        policy.extensionLimitDays - alreadyExtended,
      );
      awarded = Math.min(requestedDays, remainingAllowance);
    }

    if (awarded <= 0) {
      return { awardedDays: 0, effectiveEnd: currentEffective };
    }

    const nextEffective = addDays(currentEffective, awarded);
    const contract = await tx.subscription.findFirstOrThrow({
      where: { tenantId, id: subscriptionId },
      include: { renewal: true },
    });
    if (
      contract.creditTerms &&
      (contract.status === 'EXPIRED' || contract.status === 'CANCELLED')
    )
      throw new BadRequestException(
        'Cannot extend a closed or renewed contract.',
      );
    if (
      contract.renewal &&
      contract.renewal.status !== 'CANCELLED' &&
      addDays(nextEffective, terms(contract)?.graceDays ?? 0) >=
        dateIso(contract.renewal.originalStart)
    )
      return { awardedDays: 0, effectiveEnd: currentEffective };
    await tx.subscription.update({
      where: { tenantId_id: { tenantId, id: subscriptionId } },
      data: { effectiveEnd: new Date(nextEffective) },
    });
    await tx.subscriptionEvent.create({
      data: {
        tenantId,
        subscriptionId,
        action: 'EXTEND',
        effectiveOn: new Date(nextEffective),
        operationKey,
        reason,
      },
    });
    await this.syncSubscriptionWindow(
      tx,
      tenantId,
      subscriptionId,
      today,
      Math.max(35, diffDays(nextEffective, today) + 1),
      customerScoped,
    );
    return { awardedDays: awarded, effectiveEnd: nextEffective };
  }

  async skipOccurrences(
    tx: Tx,
    tenant: { id: string; timezone: string },
    subscriptionId: string,
    dto: CustomerSkipDto,
    bypassCutoff: boolean,
    actorId: string,
    today: string,
    isCustomer = false,
  ) {
    const fromDate = dto.date ?? dto.fromDate;
    const toDate = dto.date ?? dto.toDate ?? fromDate;
    if (!fromDate || !toDate || (dto.date && (dto.fromDate || dto.toDate))) {
      throw new BadRequestException(
        'Provide either date or both fromDate and toDate.',
      );
    }
    if (fromDate > toDate || diffDays(toDate, fromDate) > 62) {
      throw new BadRequestException(
        'Choose a skip range of at most 63 days with fromDate <= toDate.',
      );
    }

    const baseKey = dto.operationKey?.trim() || randomUUID();
    const existingEvent = await tx.subscriptionEvent.findFirst({
      where: {
        tenantId: tenant.id,
        operationKey: { startsWith: baseKey + ':' },
        action: 'SKIP',
      },
    });
    if (existingEvent) {
      if (existingEvent.subscriptionId !== subscriptionId) {
        throw new ConflictException(
          'Operation key belongs to another subscription.',
        );
      }
      const subNow = await tx.subscription.findUniqueOrThrow({
        where: { tenantId_id: { tenantId: tenant.id, id: subscriptionId } },
        select: { effectiveEnd: true },
      });
      return {
        skippedCount: 0,
        extendedDays: 0,
        effectiveEnd: subNow.effectiveEnd ? dateIso(subNow.effectiveEnd) : null,
        idempotent: true,
      };
    }

    const sub = await tx.subscription.findFirst({
      where: { tenantId: tenant.id, id: subscriptionId },
      include: {
        subscriptionItems: {
          include: {
            slot: { select: { id: true, name: true, startMinute: true } },
          },
        },
      },
    });
    if (!sub) throw new NotFoundException('Subscription not found.');
    if (!['ACTIVE', 'SCHEDULED'].includes(sub.status)) {
      throw new BadRequestException(
        'Only active or scheduled subscriptions can be skipped.',
      );
    }
    if (!sub.subscriptionItems.length) {
      throw new BadRequestException(
        'Configure a meal delivery schedule on this subscription before skipping meals.',
      );
    }
    if (fromDate < today) {
      throw new BadRequestException('Cannot skip dates in the past.');
    }
    const endBound = sub.effectiveEnd
      ? dateIso(sub.effectiveEnd)
      : sub.originalEnd
        ? dateIso(sub.originalEnd)
        : null;
    if (endBound && toDate > endBound) {
      throw new BadRequestException(
        'Skip date range cannot extend past the subscription expiry date.',
      );
    }

    const policy = await this.loadPolicy(tx, tenant.id);
    if (!bypassCutoff && policy.skipMode === 'DISABLED') {
      throw new BadRequestException(
        'Meal skipping is disabled by vendor policy.',
      );
    }

    let filterSlotId = dto.slotId;
    if (!filterSlotId && dto.slotName) {
      const matchedItem = sub.subscriptionItems.find(
        (i) =>
          i.slot.name.trim().toLowerCase() ===
          dto.slotName!.trim().toLowerCase(),
      );
      if (!matchedItem) {
        throw new BadRequestException(
          `This subscription does not include ${dto.slotName}.`,
        );
      }
      filterSlotId = matchedItem.slotId;
    }

    await this.ensureDateOccurrences(
      tx,
      tenant.id,
      subscriptionId,
      toDate,
      today,
      isCustomer,
    );

    const occurrences = await tx.occurrence.findMany({
      where: {
        tenantId: tenant.id,
        subscriptionId,
        serviceDate: { gte: new Date(fromDate), lte: new Date(toDate) },
        item: filterSlotId ? { slotId: filterSlotId } : undefined,
      },
      orderBy: [{ serviceDate: 'asc' }, { itemId: 'asc' }],
      include: {
        delivery: { select: { id: true } },
        item: {
          include: {
            slot: { select: { id: true, name: true, startMinute: true } },
          },
        },
      },
    });

    const eligible = occurrences.filter(
      (occ) => occ.status === 'SCHEDULED' && !occ.delivery,
    );
    if (!eligible.length) {
      throw new BadRequestException(
        'No eligible scheduled meals found in the selected date range.',
      );
    }

    const now = new Date();
    if (!bypassCutoff) {
      for (const occ of eligible) {
        const check = evaluateSlotCutoff(
          policy,
          occ.item.slot.name,
          occ.item.slot.startMinute,
          dateIso(occ.serviceDate),
          tenant.timezone,
          now,
        );
        if (!check.allowed) {
          throw new BadRequestException(check.reason);
        }
      }
    }

    await tx.occurrence.updateMany({
      where: {
        tenantId: tenant.id,
        id: { in: eligible.map((o) => o.id) },
      },
      data: { status: 'SKIPPED' },
    });

    await tx.subscriptionEvent.createMany({
      data: eligible.map((occ) => ({
        tenantId: tenant.id,
        subscriptionId,
        occurrenceId: occ.id,
        action: 'SKIP' as const,
        effectiveOn: occ.serviceDate,
        operationKey: `${baseKey}:${occ.id}`,
        reason: dto.reason?.trim() || null,
      })),
    });

    let extendedDays = 0;
    let effectiveEnd = endBound;
    if (policy.extensionRule === 'PER_SKIPPED_SLOT' && endBound) {
      const ext = await this.applyExpiryExtension(
        tx,
        tenant.id,
        subscriptionId,
        eligible.length,
        `${baseKey}:ext`,
        `Extended for ${eligible.length} skipped meal(s)`,
        today,
        true,
        isCustomer,
      );
      extendedDays = ext.awardedDays;
      effectiveEnd = ext.effectiveEnd;
    }

    await this.reservations.sync(tx, tenant.id, subscriptionId, today, actorId);
    await tx.auditLog.create({
      data: {
        tenantId: tenant.id,
        actorId,
        entityType: 'Subscription',
        entityId: subscriptionId,
        action: 'MEAL_SKIPPED',
      },
    });

    return {
      skippedCount: eligible.length,
      extendedDays,
      effectiveEnd,
      skippedDates: eligible.map((o) => ({
        occurrenceId: o.id,
        serviceDate: dateIso(o.serviceDate),
        slot: o.item.slot.name,
      })),
    };
  }
}
