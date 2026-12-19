import { reservationTargets } from './reservations.service';

import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantAccess, totals } from '../../db';
import {
  account,
  balance,
  deadline,
  end,
  identity,
  movements,
  paise,
  renewal,
  terms,
  type Account,
  type Tx,
} from './account.helper';
import { dateIso } from './cutoff.helper';
import { deliveryCode } from './deliveries.service';

@Injectable()
export class AccountsService {
  constructor(private access: TenantAccess) {}
  summary(actor: string, tenantId: string) {
    return this.access.scoped(actor, tenantId, false, async ({ tx, today }) => {
      const list = await tx.subscription.findMany({
        where: { tenantId, creditTerms: { not: Prisma.DbNull } },
      });
      const byId = await totals(
        tx,
        tenantId,
        list.map((x) => x.id),
      );
      const grouped = new Map<
        string,
        {
          product: string;
          unit: string;
          sold: number;
          consumed: number;
          remaining: number;
          reserved: number;
          negative: number;
          expired: number;
          carried: number;
          active: number;
          renewals: number;
        }
      >();
      for (const s of list) {
        const p = terms(s)!,
          b = byId.get(s.id);
        if (!b?.granted) continue;
        const row = grouped.get(p.serviceId) ?? {
          unit: p.unit,
          product: p.product,
          sold: 0,
          consumed: 0,
          remaining: 0,
          reserved: 0,
          negative: 0,
          expired: 0,
          carried: 0,
          active: 0,
          renewals: 0,
        };
        const open =
          today <= deadline(s as Account) &&
          !['CANCELLED', 'EXPIRED'].includes(s.status);
        if (open && s.status === 'ACTIVE') row.active++;
        if (s.renewedFromId) row.renewals++;
        row.sold += b.granted;
        row.consumed += b.consumed;
        row.remaining += open ? Math.max(0, b.remaining) : 0;
        row.negative += Math.max(0, -b.remaining);
        row.reserved += open ? b.reserved : 0;
        row.expired += b.expired + (open ? 0 : Math.max(0, b.remaining));
        row.carried += b.carried;
        grouped.set(p.serviceId, row);
      }
      return [...grouped].map(([serviceId, r]) => ({
        ...r,
        serviceId,
        sold: r.sold / 1000,
        consumed: r.consumed / 1000,
        remaining: r.remaining / 1000,
        negative: r.negative / 1000,
        reserved: r.reserved / 1000,
        expired: r.expired / 1000,
        carried: r.carried / 1000,
      }));
    });
  }
  read(actor: string, tenantId: string, id: string, customer = false) {
    const run = async ({
      tx,
      today,
      customerId,
    }: {
      tx: Tx;
      today: string;
      customerId?: string;
    }) => {
      const s = await account(tx, tenantId, id, customerId);
      const where = identity(s);
      const [entries, attempts, charges, upcoming, plan, next] =
        await Promise.all([
          movements(tx, s),
          tx.installment.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            include: { payment: { include: { refunds: true } } },
          }),
          tx.charge.findMany({ where, orderBy: { createdAt: 'desc' } }),
          tx.occurrence.findMany({
            where: {
              tenantId,
              subscriptionId: id,
              status: 'SCHEDULED',
              serviceDate: { gte: new Date(today) },
            },
            include: { item: { include: { slot: true } } },
            orderBy: [
              { serviceDate: 'asc' },
              { item: { slot: { startMinute: 'asc' } } },
            ],
          }),
          s.planId
            ? tx.plan.findFirst({
                where: { tenantId, id: s.planId, archivedAt: null },
              })
            : null,
          tx.subscription.findFirst({
            where: { tenantId, renewedFromId: id },
            select: { id: true },
          }),
        ]);
      const b = balance(entries),
        quote = renewal(s, b, today);
      const price = paise(plan?.price ?? s.agreedPrice);
      const discount = quote.discount > price ? price : quote.discount;
      const applied = charges.some((c) => c.sourceKey === 'arrears:' + id);
      const deferred = s.creditTerms.billAtRenewal && !applied ? b.extra : 0n;
      let paid = 0n;
      const payments = attempts.map((a) => {
        const refunds = (a.payment?.refunds ?? []).map((r) => ({
          id: r.id,
          amountPaise: String(paise(r.amount)),
          reason: r.reason,
          createdAt: r.createdAt,
        }));
        const refunded = refunds.reduce(
          (n, r) => n + BigInt(r.amountPaise),
          0n,
        );
        if (a.payment) paid += paise(a.payment.amount) - refunded;
        return {
          id: a.id,
          method: a.method,
          reference: a.reference,
          status: refunded
            ? refunded === a.amountPaise
              ? 'REFUNDED'
              : 'PARTIALLY_REFUNDED'
            : a.status,
          amountPaise: String(a.amountPaise),
          refundablePaise: a.payment ? String(a.amountPaise - refunded) : '0',
          paymentId: a.paymentId,
          createdAt: a.createdAt,
          decidedAt: a.decidedAt,
          refunds,
        };
      });
      const due = charges.reduce((n, c) => n + paise(c.amount), 0n) - paid;
      const closed =
        s.status === 'CANCELLED' ||
        s.status === 'EXPIRED' ||
        today > deadline(s);
      const remaining = closed ? Math.min(0, b.remaining) : b.remaining;
      const holds = reservationTargets(
        upcoming,
        b.granted && !closed ? remaining : 0,
      );
      const reserved = [...holds.values()].reduce((a, b) => a + b, 0);
      return {
        id,
        today,
        status: closed && s.status !== 'CANCELLED' ? 'EXPIRED' : s.status,
        terms: s.creditTerms,
        approved: !!b.granted,
        pricePaise: String(paise(s.agreedPrice)),
        starts: dateIso(s.originalStart),
        expires: end(s),
        consumeThrough: deadline(s),
        purchased: s.includedUnits,
        units: {
          granted: b.granted / 1000,
          consumed: b.consumed / 1000,
          remaining: remaining / 1000,
          reserved: reserved / 1000,
          available: (remaining - reserved) / 1000,
          expired: (b.expired + (closed ? Math.max(0, b.remaining) : 0)) / 1000,
          carried: b.carried / 1000,
          adjusted: b.adjusted / 1000,
        },
        money: {
          paidPaise: String(paid),
          outstandingPaise: String(due),
          deferredPaise: String(deferred),
        },
        renewal: {
          nextId: next?.id,
          validUntil: quote.validUntil,
          unused: quote.unused / 1000,
          carry: quote.carry / 1000,
          discountPaise: String(discount),
          payablePaise: String(price - discount + deferred),
        },
        payments,
        charges: charges.map((c) => ({
          id: c.id,
          kind: c.kind,
          description: c.description,
          amountPaise: String(paise(c.amount)),
          createdAt: c.createdAt,
        })),
        ledger: entries.map((e) => ({
          id: e.id,
          kind: e.kind,
          units: e.units,
          quantity: e.quantity,
          serviceDate: dateIso(e.serviceDate),
          deliveryId: e.deliveryId,
          occurrenceId: e.occurrenceId,
          reason: e.reason,
          extraPaise: String(e.extraPaise),
          createdAt: e.createdAt,
        })),
        upcoming: closed
          ? []
          : upcoming
              .filter(
                (o) =>
                  dateIso(o.serviceDate) <= end(s) ||
                  (holds.get(o.id) ?? 0) > 0,
              )
              .map((o) => ({
                id: o.id,
                slot: o.item.slot.name,
                date: dateIso(o.serviceDate),
                quantity: o.plannedQuantity,
                reserved: (holds.get(o.id) ?? 0) / 1000,
                otp:
                  customer &&
                  s.creditTerms.requireOtp &&
                  dateIso(o.serviceDate) === today
                    ? deliveryCode(o.id)
                    : undefined,
              })),
      };
    };
    return customer
      ? this.access.customerScoped(actor, tenantId, run)
      : this.access.scoped(actor, tenantId, false, run);
  }
}
