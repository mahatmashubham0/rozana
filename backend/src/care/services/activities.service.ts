import { Injectable } from '@nestjs/common';
import { type CustomerContext, financialSummary } from '../../db';
import { dateIso } from '../../subscriptions';
import { shownStatus } from '../../dispatch/dispatch.service';
@Injectable()
export class ActivitiesService {
  async meals(
    { tx, today, tenant, customerId }: CustomerContext,
    month = today.slice(0, 7),
  ) {
    const start = new Date(month + '-01'),
      end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    const rows = await tx.occurrence.findMany({
      where: {
        tenantId: tenant.id,
        revision: 0,
        item: { subscription: { customerId } },
        serviceDate: { gte: start, lt: end },
      },
      orderBy: [
        { serviceDate: 'asc' },
        { item: { slot: { startMinute: 'asc' } } },
      ],
      select: {
        id: true,
        plannedQuantity: true,
        serviceDate: true,
        status: true,
        item: { select: { slot: { select: { name: true } } } },
        delivery: { select: { actualQuantity: true, proofUrl: true } },
      },
    });
    const items = rows.map((o) => ({
      id: o.id,
      date: dateIso(o.serviceDate),
      slot: o.item.slot.name,
      quantity: (o.delivery?.actualQuantity ?? o.plannedQuantity).toString(),
      proof: o.delivery?.proofUrl,
      status: shownStatus(o.status, dateIso(o.serviceDate), today),
    }));
    return {
      month,
      items,
      consumed: items.reduce(
        (v, o) => v + (o.status === 'DELIVERED' ? Number(o.quantity) : 0),
        0,
      ),
    };
  }
  async summary(ctx: CustomerContext, userId: string) {
    const { tx, customerId, tenant, today } = ctx,
      tenantId = tenant.id;
    const plans = await tx.plan.findMany({
      where: { tenantId, archivedAt: null },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        deliveryDays: true,
        validityDays: true,
        cadence: true,
        pricing: true,
        includedUnits: true,
        mealPreference: true,
        planItems: {
          select: { quantity: true, slot: { select: { name: true } } },
        },
      },
    });
    const recent = await tx.delivery.findMany({
      where: {
        tenantId,
        occurrence: { revision: 0, item: { subscription: { customerId } } },
      },
      orderBy: { serviceDate: 'desc' },
      take: 5,
      select: {
        id: true,
        serviceDate: true,
        actualQuantity: true,
        occurrence: {
          select: { item: { select: { slot: { select: { name: true } } } } },
        },
      },
    });
    const preferences = (
      await tx.user.findUnique({
        where: { id: userId },
        select: { customerPreferences: true },
      })
    )?.customerPreferences as { billing: boolean; service: boolean } | null;
    const alerts = await tx.notification.findMany({
      where: {
        tenantId,
        userId,
        ...(preferences?.service === false
          ? { type: preferences.billing ? 'PAYMENT_DUE' : 'DISABLED' }
          : preferences?.billing === false
            ? { type: { not: 'PAYMENT_DUE' } }
            : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        title: true,
        message: true,
        readAt: true,
        createdAt: true,
      },
    });
    return {
      today,
      upiId: tenant.upiId,
      currency: tenant.currency,
      plans,
      alerts,
      recent: recent.map((x) => ({
        id: x.id,
        date: dateIso(x.serviceDate),
        quantity: x.actualQuantity,
        slot: x.occurrence.item.slot.name,
      })),
      finance: await financialSummary(tx, tenantId, customerId),
    };
  }
}
