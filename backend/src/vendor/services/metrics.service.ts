import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { financialSummary, totals } from '../../db';
import { revenuePeriod, RevenueRange } from '../dto';

type Tx = Prisma.TransactionClient;
const labels: Record<string, string> = {
  PROFILE_UPDATED: 'Business profile updated',
  POLICY_UPDATED: 'Meal policies updated',
  CUSTOMER_ADDED: 'Customer added',
  CUSTOMER_IMPORTED: 'Existing customer imported',
  CUSTOMER_UPDATED: 'Customer updated',
  CUSTOMER_ARCHIVED: 'Customer archived',
  CUSTOMER_RESTORED: 'Customer restored',
  JOIN_APPROVED: 'Customer connection approved',
  JOIN_REJECTED: 'Connection request rejected',
  PLAN_CREATED: 'Subscription plan created',
  PLAN_UPDATED: 'Subscription plan updated',
  PLAN_ARCHIVED: 'Subscription plan archived',
  PLAN_RESTORED: 'Subscription plan restored',
  SUBSCRIPTION_CREATED: 'Subscription assigned',
  SUBSCRIPTION_ACTIVATED: 'Subscription activated',
  SUBSCRIPTION_PAUSED: 'Subscription paused',
  SUBSCRIPTION_RESUMED: 'Subscription resumed',
  SUBSCRIPTION_CANCELLED: 'Subscription cancelled',
  SUBSCRIPTION_RENEWED: 'Subscription renewed',
  SUBSCRIPTION_EXTENDED: 'Subscription expiry extended',
  MEAL_SKIPPED: 'Meal skipped',
  LEAVE_REQUESTED: 'Vacation / leave requested',
  LEAVE_APPROVED: 'Vacation / leave approved',
  LEAVE_REJECTED: 'Vacation / leave rejected',
  LEAVE_CANCELLED: 'Vacation / leave cancelled',
  EXTRA_MEAL_REQUESTED: 'Extra meal requested',
  EXTRA_MEAL_APPROVED: 'Extra meal approved',
  EXTRA_MEAL_REJECTED: 'Extra meal rejected',
  MENU_SAVED: 'Daily menu saved',
  WEEKLY_MENU_SAVED: 'Weekly menu updated',
  HOLIDAY_ADDED: 'Kitchen holiday added',
  HOLIDAY_REMOVED: 'Kitchen holiday removed',
  CATALOG_UPDATED: 'Meal catalog updated',
};
const day = 86400000;
function isoWeekday(dateStr: string): number {
  const d = new Date(dateStr + 'T00:00:00Z').getUTCDay();
  return d === 0 ? 7 : d;
}
@Injectable()
export class MetricsService {
  async revenue(tx: Tx, tenantId: string, today: string, range: RevenueRange) {
    const { from, to } = revenuePeriod(today, range);
    const dates = { gte: new Date(from), lte: new Date(to) };
    const charges = await tx.charge.groupBy({
      by: ['serviceDate'],
      where: { tenantId, serviceDate: dates },
      _sum: { amount: true },
    });
    const payments = await tx.payment.groupBy({
      by: ['paidOn'],
      where: { tenantId, paidOn: dates },
      _sum: { amount: true },
    });
    const billed = new Map(
      charges.map((r) => [r.serviceDate.getTime(), r._sum.amount]),
    );
    const paid = new Map(
      payments.map((r) => [r.paidOn.getTime(), r._sum.amount]),
    );
    const series = [];
    for (let t = dates.gte.getTime(); t <= dates.lte.getTime(); t += day) {
      series.push({
        day: new Date(t).toISOString().slice(0, 10),
        revenue: billed.get(t)?.toFixed(2) ?? '0',
        payments: paid.get(t)?.toFixed(2) ?? '0',
      });
    }
    return { from, to, series };
  }
  async overview(tx: Tx, tenantId: string, today: string, notice: number) {
    const { revenue, received, outstanding } = await financialSummary(
      tx,
      tenantId,
    );
    const customers = { total: 0, active: 0, inactive: 0, vacation: 0 };
    const groups = await tx.customer.groupBy({
      by: ['isActive', 'onVacation'],
      where: { tenantId, archivedAt: null },
      _count: true,
    });
    for (const g of groups) {
      customers.total += g._count;
      customers[
        !g.isActive ? 'inactive' : g.onVacation ? 'vacation' : 'active'
      ] += g._count;
    }
    const todayDate = new Date(today);
    const weekday = isoWeekday(today);
    const jobs = await tx.occurrence.findMany({
      where: {
        revision: 0,
        tenantId,
        serviceDate: todayDate,
        status: { in: ['DELIVERED', 'SCHEDULED'] },
        item: { subscription: { customer: { archivedAt: null } } },
      },
      select: {
        itemId: true,
        status: true,
        plannedQuantity: true,
        delivery: { select: { id: true } },
        item: { select: { slot: { select: { name: true } } } },
      },
    });
    const allTodayItemIds = new Set(
      (
        await tx.occurrence.findMany({
          where: { revision: 0, tenantId, serviceDate: todayDate },
          select: { itemId: true },
        })
      ).map((o) => o.itemId),
    );
    const unmaterialized = await tx.subscriptionItem.findMany({
      where: {
        tenantId,
        id: { notIn: [...allTodayItemIds] },
        schedules: { some: { weekday } },
        subscription: {
          status: 'ACTIVE',
          originalStart: { lte: todayDate },
          OR: [
            { effectiveEnd: { gte: todayDate } },
            { effectiveEnd: null, originalEnd: { gte: todayDate } },
            { effectiveEnd: null, originalEnd: null },
          ],
          customer: {
            archivedAt: null,
            isActive: true,
            onVacation: false,
            liveFrom: { lte: todayDate },
          },
        },
      },
      select: {
        slotId: true,
        quantity: true,
        subscriptionId: true,
        slot: { select: { name: true } },
      },
    });
    const [todayLeaves, todayHolidays] = unmaterialized.length
      ? await Promise.all([
          tx.leaveRequest.findMany({
            where: {
              tenantId,
              status: 'APPROVED',
              startsOn: { lte: todayDate },
              endsOn: { gte: todayDate },
            },
            select: { subscriptionId: true, slotId: true },
          }),
          tx.vendorHoliday.findMany({
            where: { tenantId, holidayDate: todayDate },
            select: { slotId: true },
          }),
        ])
      : [[], []];

    const todayStats = {
      scheduled: jobs.length,
      completed: 0,
      pending: 0,
      breakfast: 0,
      lunch: 0,
      dinner: 0,
    };
    for (const job of jobs) {
      if (job.status === 'DELIVERED' || job.delivery) todayStats.completed++;
      else todayStats.pending++;
      const slot = job.item.slot.name.trim().toLowerCase();
      if (slot === 'breakfast' || slot === 'lunch' || slot === 'dinner')
        todayStats[slot] += job.plannedQuantity.toNumber();
    }
    for (const item of unmaterialized) {
      const blockedByHoliday = todayHolidays.some(
        (h) => h.slotId === null || h.slotId === item.slotId,
      );
      const blockedByLeave = todayLeaves.some(
        (l) =>
          l.subscriptionId === item.subscriptionId &&
          (l.slotId === null || l.slotId === item.slotId),
      );
      if (blockedByHoliday || blockedByLeave) continue;
      todayStats.scheduled++;
      todayStats.pending++;
      const slot = item.slot.name.trim().toLowerCase();
      if (slot === 'breakfast' || slot === 'lunch' || slot === 'dinner')
        todayStats[slot] += item.quantity.toNumber();
    }
    const expiry = {
      gte: new Date(today),
      lt: new Date(Date.parse(today) + notice * day),
    };
    const pending = { tenantId, status: 'PENDING' as const };
    const expiringCount = await tx.subscription.count({
      where: {
        tenantId,
        status: 'ACTIVE',
        customer: { archivedAt: null },
        OR: [
          { effectiveEnd: expiry },
          { effectiveEnd: null, originalEnd: expiry },
        ],
      },
    });
    const requests = {
      joins: await tx.customerLink.count({
        where: {
          ...pending,
          user: { disabledAt: null, customerReadyAt: { not: null } },
        },
      }),
      leave: await tx.leaveRequest.count({ where: pending }),
      quantity: await tx.quantityRequest.count({ where: pending }),
      expiring: expiringCount,
    };

    const notPastEnd = {
      OR: [
        { effectiveEnd: { gte: todayDate } },
        { effectiveEnd: null, originalEnd: { gte: todayDate } },
        { effectiveEnd: null, originalEnd: null },
      ],
    };
    const [
      activeSubs,
      pausedSubs,
      scheduledSubs,
      expiredSubs,
      skippedToday,
      onLeaveToday,
      renewalCandidates,
    ] = await Promise.all([
      tx.subscription.count({
        where: {
          tenantId,
          status: 'ACTIVE',
          customer: { archivedAt: null },
          ...notPastEnd,
        },
      }),
      tx.subscription.count({
        where: {
          tenantId,
          status: 'PAUSED',
          customer: { archivedAt: null },
          ...notPastEnd,
        },
      }),
      tx.subscription.count({
        where: {
          tenantId,
          status: 'SCHEDULED',
          customer: { archivedAt: null },
        },
      }),
      tx.subscription.count({
        where: {
          tenantId,
          customer: { archivedAt: null },
          OR: [
            { status: 'EXPIRED' },
            {
              status: { in: ['ACTIVE', 'PAUSED', 'SCHEDULED'] },
              OR: [
                { effectiveEnd: { lt: todayDate } },
                { effectiveEnd: null, originalEnd: { lt: todayDate } },
              ],
            },
          ],
        },
      }),
      tx.occurrence.count({
        where: {
          tenantId,
          serviceDate: todayDate,
          status: 'SKIPPED',
          item: { subscription: { customer: { archivedAt: null } } },
        },
      }),
      tx.occurrence.count({
        where: {
          tenantId,
          serviceDate: todayDate,
          status: 'ON_LEAVE',
          item: { subscription: { customer: { archivedAt: null } } },
        },
      }),
      tx.subscription.findMany({
        where: {
          tenantId,
          status: 'ACTIVE',
          renewal: null,
          customer: { archivedAt: null },
          OR: [
            { effectiveEnd: expiry },
            { effectiveEnd: null, originalEnd: expiry },
          ],
        },
        orderBy: [{ effectiveEnd: 'asc' }, { originalEnd: 'asc' }],
        take: 5,
        select: {
          id: true,
          customerId: true,
          effectiveEnd: true,
          originalEnd: true,
          includedUnits: true,
          customer: { select: { name: true } },
          plan: { select: { name: true } },
          openingUsage: { select: { consumedUnits: true } },
        },
      }),
    ]);

    const renewalIds = renewalCandidates.map((r) => r.id);
    const unitTotals = await totals(tx, tenantId, renewalIds);
    const renewalDebits = renewalIds.length
      ? await tx.delivery.groupBy({
          by: ['subscriptionId'],
          where: {
            occurrence: { revision: 0 },
            tenantId,
            subscriptionId: { in: renewalIds },
          },
          _sum: { unitsDebited: true },
        })
      : [];
    const renewalDebitMap = new Map(
      renewalDebits.map((d) => [
        d.subscriptionId,
        Number(d._sum.unitsDebited ?? 0),
      ]),
    );

    const subscriptions = {
      active: activeSubs,
      paused: pausedSubs,
      scheduled: scheduledSubs,
      expiring: expiringCount,
      expired: expiredSubs,
      skippedToday,
      onLeaveToday,
      upcomingRenewals: renewalCandidates.map((r) => {
        const end = r.effectiveEnd ?? r.originalEnd;
        const consumed =
          (r.openingUsage ? Number(r.openingUsage.consumedUnits) : 0) +
          (renewalDebitMap.get(r.id) ?? 0);
        const current = unitTotals.get(r.id);
        const remainingMeals = current
          ? current.remaining / 1000
          : r.includedUnits !== null
            ? Math.max(0, Number(r.includedUnits) - consumed)
            : null;
        return {
          id: r.id,
          customerId: r.customerId,
          customerName: r.customer.name,
          planName: r.plan?.name ?? null,
          effectiveEnd: end ? end.toISOString().slice(0, 10) : null,
          remainingMeals,
        };
      }),
    };

    const latest = {
      where: { tenantId },
      take: 6,
      orderBy: { createdAt: 'desc' as const },
      select: { createdAt: true },
    };
    const audit = await tx.auditLog.findMany({
      ...latest,
      where: { tenantId, action: { in: Object.keys(labels) } },
      select: { createdAt: true, action: true },
    });
    const links = await tx.customerLink.findMany({
      where: pending,
      take: 6,
      orderBy: { updatedAt: 'desc' },
      select: { updatedAt: true },
    });
    const deliveries = await tx.delivery.findMany(latest);
    const receipts = await tx.payment.findMany(latest);
    const tenant = await tx.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { createdAt: true },
    });
    const activity = [
      ...audit.map((r) => ({ label: labels[r.action], at: r.createdAt })),
      ...links.map((r) => ({
        label: 'Customer connection requested',
        at: r.updatedAt,
      })),
      ...deliveries.map((r) => ({
        label: 'Delivery recorded',
        at: r.createdAt,
      })),
      ...receipts.map((r) => ({ label: 'Payment recorded', at: r.createdAt })),
      { label: 'Business registered', at: tenant.createdAt },
    ]
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, 6);
    return {
      customers,
      finance: { revenue, received, outstanding },
      todayStats,
      requests,
      subscriptions,
      activity,
    };
  }
}
