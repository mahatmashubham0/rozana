import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { type Context, type CustomerContext, localToday } from '../../db';
import { dateIso } from '../../subscriptions/services/cutoff.helper';
import { paise, money } from '../../subscriptions/services/account.helper';
import type { RangeDto } from '../dto';
export const fmt = (n: bigint) => money(n).toFixed(2);
export const cents = (n: string) => paise(new Prisma.Decimal(n));
export const positive = (n: bigint) => (n > 0n ? n : 0n);
export const sum = <T>(rows: T[], fn: (x: T) => bigint) =>
  rows.reduce((s, x) => s + fn(x), 0n);
type Entry = {
  date: string;
  at: number;
  label: string;
  value: bigint;
  kind: string;
  id: string;
};
export function interval(r: RangeDto) {
  const from = r.from ?? '0001-01-01',
    to = r.to ?? '9999-12-31';
  if (from > to) throw new BadRequestException('Invalid date range.');
  return { from, to };
}
@Injectable()
export class LedgerService {
  async statement(
    { tenant, tx, today }: Context | CustomerContext,
    customerId: string,
    r: RangeDto,
    name?: string,
  ) {
    const { from, to } = interval(r),
      where = { tenantId: tenant.id, customerId };
    const [opening, charges, paid, invoices] = await Promise.all([
      tx.openingBalance.findFirst({
        where,
        include: { historicalPayments: true },
      }),
      tx.charge.findMany({ where, orderBy: { serviceDate: 'asc' } }),
      tx.payment.findMany({
        where,
        include: { refunds: true, paymentAllocations: true },
        orderBy: { paidOn: 'desc' },
      }),
      tx.invoice.findMany({
        where: { ...where, status: { notIn: ['VOID', 'DRAFT'] } },
        orderBy: { periodEnd: 'desc' },
      }),
    ]);
    const rows: Entry[] = [];
    if (opening)
      rows.push({
        date: dateIso(opening.liveFrom),
        at: 0,
        label: 'Imported opening balance',
        value: paise(opening.netAmount),
        kind: 'OPENING',
        id: opening.id,
      });
    for (const x of charges)
      rows.push({
        date: dateIso(x.serviceDate),
        at: x.createdAt.getTime(),
        label: x.description,
        value: paise(x.amount),
        kind: 'CHARGE',
        id: x.id,
      });
    for (const x of paid) {
      rows.push({
        date: dateIso(x.paidOn),
        at: x.createdAt.getTime(),
        label: x.method + ' receipt ' + (x.reference || x.id.slice(0, 8)),
        value: -paise(x.amount),
        kind: 'PAYMENT',
        id: x.id,
      });
      for (const y of x.refunds)
        rows.push({
          date: localToday(tenant.timezone, y.createdAt),
          at: y.createdAt.getTime(),
          label: 'Refund · ' + y.reason,
          value: paise(y.amount),
          kind: 'REFUND',
          id: y.id,
        });
    }
    let running = 0n,
      carry = 0n,
      billed = 0n,
      received = 0n,
      refunded = 0n;
    const entries = rows
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.at - b.at ||
          a.id.localeCompare(b.id),
      )
      .flatMap((x) => {
        if (x.date > to) return [];
        running += x.value;
        if (x.date < from) {
          carry = running;
          return [];
        }
        if (x.kind === 'CHARGE') billed += x.value;
        if (x.kind === 'PAYMENT') received -= x.value;
        if (x.kind === 'REFUND') refunded += x.value;
        return [
          {
            id: x.id,
            date: x.date,
            label: x.label,
            kind: x.kind,
            amount: fmt(x.value),
            balance: fmt(running),
          },
        ];
      });
    const payments = paid
      .filter((x) => dateIso(x.paidOn) >= from && dateIso(x.paidOn) <= to)
      .map((x) => ({
        id: x.id,
        method: x.method,
        reference: x.reference,
        notes: x.notes,
        date: dateIso(x.paidOn),
        amount: x.amount.toFixed(2),
        refundable: fmt(
          paise(x.amount) - sum(x.refunds, (y) => paise(y.amount)),
        ),
        allocations: x.paymentAllocations.map((a) => ({
          invoice: a.invoiceId,
          amount: fmt(paise(a.amount) - paise(a.released)),
        })),
      }));
    const allocations = paid.flatMap((x) => x.paymentAllocations);
    const bills = invoices
      .filter(
        (x) => dateIso(x.periodEnd) >= from && dateIso(x.periodStart) <= to,
      )
      .map((i) => {
        const lines = charges.filter((x) => x.invoiceId === i.id),
          total = sum(lines, (x) => paise(x.amount)),
          applied =
            sum(
              allocations.filter((x) => x.invoiceId === i.id),
              (x) => paise(x.amount) - paise(x.released),
            ) + paise(i.appliedCredit);
        const due = positive(total - applied);
        return {
          id: i.id,
          number: i.number,
          start: dateIso(i.periodStart),
          end: dateIso(i.periodEnd),
          dueDate: dateIso(i.dueDate),
          overdue: due > 0n && dateIso(i.dueDate) < today,
          status:
            total < 0n
              ? 'CREDIT'
              : !due
                ? 'PAID'
                : applied
                  ? 'PARTIAL'
                  : 'UNPAID',
          amount: fmt(total),
          applied: fmt(applied),
          due: fmt(due),
          lines: lines.map((x) => ({
            date: dateIso(x.serviceDate),
            description: x.description,
            quantity: x.quantity.toString(),
            rate: x.unitRate.toFixed(2),
            amount: x.amount.toFixed(2),
          })),
        };
      });
    return {
      businessName: tenant.businessName,
      currency: tenant.currency,
      customerId,
      name,
      today,
      from: r.from,
      to: r.to,
      carry: fmt(carry),
      opening: opening?.netAmount.toFixed(2) ?? '0.00',
      historical:
        opening?.historicalPayments.map((x) => ({
          date: x.paidOn && dateIso(x.paidOn),
          amount: x.amount.toFixed(2),
          reference: x.reference,
        })) ?? [],
      entries,
      invoices: bills,
      payments,
      billed: fmt(billed),
      received: fmt(received),
      refunded: fmt(refunded),
      balance: fmt(running),
      outstanding: fmt(positive(running)),
      advance: fmt(positive(-running)),
    };
  }
}
export type Statement = Awaited<ReturnType<LedgerService['statement']>>;
