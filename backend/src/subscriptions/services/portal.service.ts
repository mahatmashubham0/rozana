import { terms } from './account.helper';

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TenantAccess, totals } from '../../db';
import { MenusService } from '../../menus';
import type {
  CreateExtraMealDto,
  CreateLeaveRequestDto,
  CustomerSkipDto,
} from '../dto';
import { addDays, dateIso, diffDays } from './cutoff.helper';
import { OccurrencesService } from './occurrences.service';
import { RequestsService } from './requests.service';

@Injectable()
export class PortalService {
  constructor(
    private access: TenantAccess,
    private menus: MenusService,
    private occurrences: OccurrencesService,
    private requests: RequestsService,
  ) {}

  overview(actor: string, tenantId: string) {
    return this.access.customerScoped(
      actor,
      tenantId,
      async ({ tx, tenant, customerId, today }) => {
        const policy = await this.occurrences.loadPolicy(tx, tenantId);
        const subscriptions = await tx.subscription.findMany({
          where: { tenantId, customerId },
          orderBy: [{ originalStart: 'desc' }, { createdAt: 'desc' }],
          include: {
            plan: { select: { id: true, name: true, cadence: true } },
            openingUsage: {
              select: { totalUnits: true, consumedUnits: true },
            },
            subscriptionItems: {
              orderBy: { slot: { startMinute: 'asc' } },
              include: {
                service: { select: { id: true, name: true, unit: true } },
                slot: { select: { id: true, name: true, startMinute: true } },
                schedules: {
                  orderBy: { weekday: 'asc' },
                  select: { weekday: true },
                },
              },
            },
          },
        });

        const subIds = subscriptions.map((s) => s.id);
        const debits = subIds.length
          ? await tx.delivery.groupBy({
              by: ['subscriptionId'],
              where: {
                occurrence: { revision: 0 },
                tenantId,
                subscriptionId: { in: subIds },
              },
              _sum: { unitsDebited: true, actualQuantity: true },
            })
          : [];
        const creditTotals = await totals(tx, tenantId, subIds);
        const debitMap = new Map(debits.map((d) => [d.subscriptionId, d]));

        const horizon = addDays(today, 14);
        const [
          occurrences,
          leaves,
          extraRequests,
          holidays,
          dailyMenu,
          weeklyMenus,
        ] = await Promise.all([
          subIds.length
            ? tx.occurrence.findMany({
                where: {
                  revision: 0,
                  tenantId,
                  subscriptionId: { in: subIds },
                  serviceDate: {
                    gte: new Date(today),
                    lte: new Date(horizon),
                  },
                },
                orderBy: [
                  { serviceDate: 'asc' },
                  { item: { slot: { startMinute: 'asc' } } },
                ],
                include: {
                  item: {
                    select: {
                      slot: {
                        select: { id: true, name: true, startMinute: true },
                      },
                    },
                  },
                },
              })
            : [],
          subIds.length
            ? tx.leaveRequest.findMany({
                where: { tenantId, subscriptionId: { in: subIds } },
                orderBy: { createdAt: 'desc' },
                take: 20,
                include: { slot: { select: { id: true, name: true } } },
              })
            : [],
          subIds.length
            ? tx.quantityRequest.findMany({
                where: {
                  tenantId,
                  occurrence: { subscriptionId: { in: subIds } },
                },
                orderBy: { createdAt: 'desc' },
                take: 20,
                include: {
                  occurrence: {
                    select: {
                      serviceDate: true,
                      subscriptionId: true,
                      item: {
                        select: {
                          slot: { select: { id: true, name: true } },
                        },
                      },
                    },
                  },
                },
              })
            : [],
          tx.vendorHoliday.findMany({
            where: { tenantId, holidayDate: { gte: new Date(today) } },
            orderBy: { holidayDate: 'asc' },
            include: { slot: { select: { id: true, name: true } } },
          }),
          this.menus.readDailyMenu(tx, tenantId, today),
          this.menus.readWeeklyMenus(tx, tenantId),
        ]);

        return {
          tenant,
          today,
          policy,
          subscriptions: subscriptions.map((sub) => {
            const d = debitMap.get(sub.id);
            const ledger = creditTotals.get(sub.id);
            const openingConsumed = sub.openingUsage
              ? Number(sub.openingUsage.consumedUnits)
              : 0;
            const liveDebited = Number(d?._sum.unitsDebited ?? 0);
            const liveDelivered = Number(d?._sum.actualQuantity ?? 0);
            const totalMeals =
              sub.includedUnits !== null ? Number(sub.includedUnits) : null;
            let consumedMeals =
              sub.pricing === 'PREPAID_UNITS'
                ? openingConsumed + liveDebited
                : liveDelivered;
            if (ledger?.consumed) consumedMeals = ledger.consumed / 1000;
            let remainingMeals =
              totalMeals !== null
                ? Math.max(0, totalMeals - consumedMeals)
                : null;
            if (sub.creditTerms) {
              if (!ledger?.granted) remainingMeals = 0;
              else if (
                ledger.consumed ||
                ledger.adjusted ||
                ledger.carried ||
                ledger.expired
              )
                remainingMeals = ledger.remaining / 1000;
            }
            const endStr = sub.effectiveEnd
              ? dateIso(sub.effectiveEnd)
              : sub.originalEnd
                ? dateIso(sub.originalEnd)
                : null;
            const closed =
              sub.status === 'CANCELLED' ||
              sub.status === 'EXPIRED' ||
              (endStr && addDays(endStr, terms(sub)?.graceDays ?? 0) < today);
            if (sub.creditTerms && closed)
              remainingMeals = Math.min(0, remainingMeals ?? 0);
            const daysRemaining = endStr ? diffDays(endStr, today) : null;
            return {
              ...sub,
              status:
                closed && sub.status !== 'CANCELLED' ? 'EXPIRED' : sub.status,
              originalStart: dateIso(sub.originalStart),
              originalEnd: sub.originalEnd ? dateIso(sub.originalEnd) : null,
              effectiveEnd: endStr,
              mealBalance: {
                totalMeals,
                consumedMeals,
                remainingMeals,
              },
              daysRemaining,
            };
          }),
          upcomingOccurrences: occurrences.map((o) => ({
            id: o.id,
            subscriptionId: o.subscriptionId,
            serviceDate: dateIso(o.serviceDate),
            plannedQuantity: o.plannedQuantity,
            status: o.status,
            slot: o.item.slot,
          })),
          leaveRequests: leaves.map((l) => ({
            ...l,
            startsOn: dateIso(l.startsOn),
            endsOn: dateIso(l.endsOn),
          })),
          extraMealRequests: extraRequests.map((q) => ({
            id: q.id,
            subscriptionId: q.occurrence.subscriptionId,
            serviceDate: dateIso(q.occurrence.serviceDate),
            slot: q.occurrence.item.slot,
            originalQuantity: q.originalQuantity,
            requestedQuantity: q.requestedQuantity,
            status: q.status,
            note: q.note,
            createdAt: q.createdAt,
          })),
          holidays: holidays.map((h) => ({
            ...h,
            holidayDate: dateIso(h.holidayDate),
          })),
          dailyMenu,
          weeklyMenus,
        };
      },
    );
  }

  skip(
    actor: string,
    tenantId: string,
    subscriptionId: string,
    dto: CustomerSkipDto,
  ) {
    return this.access.customerScoped(
      actor,
      tenantId,
      async ({ tx, tenant, customerId, today }) => {
        const sub = await tx.subscription.findFirst({
          where: { tenantId, id: subscriptionId, customerId },
          select: { id: true },
        });
        if (!sub) throw new NotFoundException('Subscription not found.');
        return this.occurrences.skipOccurrences(
          tx,
          tenant,
          subscriptionId,
          dto,
          false,
          actor,
          today,
          true,
        );
      },
      true,
    );
  }

  requestLeave(
    actor: string,
    tenantId: string,
    subscriptionId: string,
    dto: CreateLeaveRequestDto,
  ) {
    return this.access.customerScoped(
      actor,
      tenantId,
      async ({ tx, tenant, customerId, today }) => {
        const sub = await tx.subscription.findFirst({
          where: { tenantId, id: subscriptionId, customerId },
          select: { id: true },
        });
        if (!sub) throw new NotFoundException('Subscription not found.');
        return this.requests.submitLeaveCore(
          tx,
          tenant,
          subscriptionId,
          dto,
          true,
          actor,
          today,
        );
      },
      true,
    );
  }

  cancelLeave(actor: string, tenantId: string, leaveId: string) {
    return this.access.customerScoped(
      actor,
      tenantId,
      async ({ tx, customerId }) => {
        const leave = await tx.leaveRequest.findFirst({
          where: {
            tenantId,
            id: leaveId,
            status: 'PENDING',
            subscription: { customerId },
          },
        });
        if (!leave) {
          throw new BadRequestException(
            'Only pending leave requests can be cancelled.',
          );
        }
        await tx.leaveRequest.update({
          where: { id: leaveId },
          data: { status: 'CANCELLED', respondedAt: new Date() },
        });
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'LeaveRequest',
            entityId: leaveId,
            action: 'LEAVE_CANCELLED',
          },
        });
        return { id: leaveId, status: 'CANCELLED' };
      },
      true,
    );
  }

  requestExtraMeal(
    actor: string,
    tenantId: string,
    subscriptionId: string,
    dto: CreateExtraMealDto,
  ) {
    return this.access.customerScoped(
      actor,
      tenantId,
      async ({ tx, tenant, customerId, today }) => {
        const sub = await tx.subscription.findFirst({
          where: { tenantId, id: subscriptionId, customerId },
          select: { id: true },
        });
        if (!sub) throw new NotFoundException('Subscription not found.');
        return this.requests.submitExtraMealCore(
          tx,
          tenant,
          subscriptionId,
          dto,
          actor,
          today,
          true,
        );
      },
      true,
    );
  }
}
