import { Injectable, NotFoundException } from '@nestjs/common';
import { TenantAccess, totals } from '../../db';
import type { HistoryDto } from '../dto';
import { pageArgs } from './customer.service';

@Injectable()
export class HistoryService {
  constructor(private access: TenantAccess) {}
  read(actor: string, tenantId: string, customerId: string, query: HistoryDto) {
    return this.access.scoped(actor, tenantId, false, async ({ tx }) => {
      const exists = await tx.customer.findFirst({
        where: { tenantId, id: customerId },
        select: { id: true },
      });
      if (!exists) throw new NotFoundException('Customer not found.');
      const { page, limit, type } = query;
      const args = pageArgs(query);
      const where = { tenantId, customerId };
      const past = { tenantId, opening: { customerId } };
      // Live records follow the cutover. Page through them first, then the earlier imported history.
      function earlier(count: number) {
        return {
          skip: Math.max(0, args.skip - count),
          take: Math.min(limit, Math.max(0, args.skip + limit - count)),
        };
      }
      if (type === 'subscriptions') {
        const total = await tx.subscription.count({ where });
        const rows = await tx.subscription.findMany({
          where,
          ...args,
          orderBy: [{ originalStart: 'desc' }, { id: 'asc' }],
          select: {
            id: true,
            originalStart: true,
            originalEnd: true,
            effectiveEnd: true,
            status: true,
            agreedPrice: true,
            pricing: true,
            billingFrequency: true,
            includedUnits: true,
            creditTerms: true,
            mealPreference: true,
            customPreference: true,
            plan: { select: { id: true, name: true } },
            openingUsage: { select: { consumedUnits: true, totalUnits: true } },
          },
        });
        const subIds = rows.map((r) => r.id);
        const debits = subIds.length
          ? await tx.delivery.groupBy({
              by: ['subscriptionId'],
              where: {
                occurrence: { revision: 0 },
                tenantId,
                subscriptionId: { in: subIds },
              },
              _sum: { unitsDebited: true },
            })
          : [];
        const byId = await totals(tx, tenantId, subIds);
        const debitMap = new Map(
          debits.map((d) => [
            d.subscriptionId,
            Number(d._sum.unitsDebited ?? 0),
          ]),
        );
        const items = rows.map((row) => {
          const ledger = byId.get(row.id);
          if (row.creditTerms)
            return {
              ...row,
              consumedUnits: String((ledger?.consumed ?? 0) / 1000),
              remainingUnits: String(
                (ledger?.granted ? ledger.remaining : 0) / 1000,
              ),
            };
          const consumed =
            (row.openingUsage ? Number(row.openingUsage.consumedUnits) : 0) +
            (debitMap.get(row.id) ?? 0);
          const remainingUnits =
            row.includedUnits !== null
              ? Math.max(0, Number(row.includedUnits) - consumed).toString()
              : null;
          return { ...row, consumedUnits: consumed.toString(), remainingUnits };
        });
        return { type, total, page, limit, items };
      }
      if (type === 'payments') {
        const count = await tx.payment.count({ where });
        const total =
          count + (await tx.historicalPayment.count({ where: past }));
        const live = await tx.payment.findMany({
          where,
          ...args,
          orderBy: [{ paidOn: 'desc' }, { id: 'asc' }],
          select: {
            id: true,
            paidOn: true,
            method: true,
            reference: true,
            amount: true,
            refunds: { select: { amount: true, reason: true } },
          },
        });
        const history = earlier(count);
        const imported = history.take
          ? await tx.historicalPayment.findMany({
              where: past,
              ...history,
              orderBy: [
                { paidOn: { sort: 'desc', nulls: 'last' } },
                { id: 'asc' },
              ],
              select: {
                id: true,
                paidOn: true,
                method: true,
                reference: true,
                amount: true,
                sourceKey: true,
              },
            })
          : [];
        return {
          type,
          total,
          page,
          limit,
          items: [
            ...live.map((row) => ({ ...row, source: 'LIVE' })),
            ...imported.map(({ sourceKey, ...row }) => ({
              ...row,
              source: sourceKey === 'advance' ? 'ADVANCE' : 'HISTORICAL',
            })),
          ],
        };
      }
      const delivered = {
        tenantId,
        occurrence: { revision: 0, item: { subscription: { customerId } } },
      };
      const count = await tx.delivery.count({ where: delivered });
      const total =
        count + (await tx.historicalDelivery.count({ where: past }));
      const live = await tx.delivery.findMany({
        where: delivered,
        ...args,
        orderBy: [{ serviceDate: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          serviceDate: true,
          actualQuantity: true,
          unitRate: true,
          occurrence: {
            select: { item: { select: { slot: { select: { name: true } } } } },
          },
        },
      });
      const history = earlier(count);
      const imported = history.take
        ? await tx.historicalDelivery.findMany({
            where: past,
            ...history,
            orderBy: [{ serviceDate: 'desc' }, { id: 'asc' }],
            select: {
              id: true,
              serviceDate: true,
              description: true,
              quantity: true,
              unitRate: true,
              delivered: true,
            },
          })
        : [];
      return {
        type,
        total,
        page,
        limit,
        items: [
          ...live.map(({ actualQuantity, occurrence, ...row }) => ({
            ...row,
            description: occurrence.item.slot.name,
            quantity: actualQuantity,
            source: 'LIVE',
            delivered: true,
          })),
          ...imported.map((row) => ({ ...row, source: 'HISTORICAL' })),
        ],
      };
    });
  }
}
