import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { type Customer, type Prisma } from '@prisma/client';
import { type Context, TenantAccess, localToday } from '../db';
import { money, paise } from '../subscriptions/services/account.helper';
import {
  type AdjustmentDto,
  type AutoDto,
  type PaymentDto,
  type InvoiceDto,
  type RefundDto,
  type RangeDto,
  type CommandDto,
  type DocumentDto,
} from './dto';
import {
  interval,
  positive,
  cents,
  fmt,
  LedgerService,
  InvoicesService,
  SettlementService,
  PaymentsService,
  DocumentsService,
} from './services';
@Injectable()
export class BillingService {
  constructor(
    private access: TenantAccess,
    private ledgerService: LedgerService,
    private bills: InvoicesService,
    private settle: SettlementService,
    private receipts: PaymentsService,
    private pdf: DocumentsService,
  ) {}
  async customer({ tx, tenant }: Context, id: string) {
    const c = await tx.customer.findFirst({
      where: { tenantId: tenant.id, id },
    });
    if (!c) throw new NotFoundException('Customer unavailable.');
    return c;
  }
  overview(actor: string, tenantId: string, q: RangeDto) {
    return this.access.scoped(
      actor,
      tenantId,
      false,
      async ({ tx, today, tenant }) => {
        const { from, to } = interval(q),
          where = { tenantId, customerId: q.customerId };
        const customers = await tx.customer.findMany({
          where: { tenantId },
          select: { id: true, name: true, phone: true, liveFrom: true },
          orderBy: { name: 'asc' },
        });
        const accounts = new Map<string, bigint>();
        let billed = 0n,
          collected = 0n,
          refunds = 0n,
          outstanding = 0n,
          advance = 0n;
        function post(id: string, value: bigint) {
          accounts.set(id, (accounts.get(id) ?? 0n) + value);
        }
        for (const c of await tx.openingBalance.findMany({
          where: { ...where, liveFrom: { lte: new Date(to) } },
        }))
          post(c.customerId, paise(c.netAmount));
        const charges = await tx.charge.groupBy({
          by: ['customerId', 'serviceDate'],
          where: { ...where, serviceDate: { lte: new Date(to) } },
          _sum: { amount: true },
        });
        for (const c of charges) {
          const n = paise(c._sum.amount!);
          if (c.serviceDate >= new Date(from)) billed += n;
          post(c.customerId, n);
        }
        for (const p of await tx.payment.findMany({
          where: { ...where, paidOn: { lte: new Date(to) } },
          select: {
            amount: true,
            paidOn: true,
            customerId: true,
            refunds: true,
          },
        })) {
          const n = paise(p.amount);
          if (p.paidOn >= new Date(from)) collected += n;
          post(p.customerId, -n);
          for (const r of p.refunds) {
            const day = localToday(tenant.timezone, r.createdAt);
            if (day <= to) {
              post(p.customerId, paise(r.amount));
              if (day >= from) refunds += paise(r.amount);
            }
          }
        }
        for (const n of accounts.values()) {
          outstanding += positive(n);
          advance += positive(-n);
        }
        const overdue = await tx.invoice.count({
          where: {
            ...where,
            status: { in: ['PARTIAL', 'ISSUED'] },
            dueDate: { lt: new Date(today) },
            periodStart: { lte: new Date(to) },
            periodEnd: { gte: new Date(from) },
          },
        });
        const policy = await tx.tenantPolicy.findFirst({ where: { tenantId } });
        return {
          today,
          customers,
          frequency: policy?.autoBilling ?? 'OFF',
          billed: fmt(billed),
          collected: fmt(collected),
          refunded: fmt(refunds),
          outstanding: fmt(outstanding),
          advance: fmt(advance),
          overdue,
        };
      },
    );
  }
  ledger(actor: string, tenant: string, id: string, q: RangeDto) {
    return this.access.scoped(actor, tenant, false, async (ctx) => {
      const s = await this.ledgerService.statement(
        ctx,
        id,
        q,
        (await this.customer(ctx, id)).name,
      );
      const terms = await ctx.tx.subscription.findMany({
        where: {
          tenantId: tenant,
          customerId: id,
          status: { in: ['SCHEDULED', 'ACTIVE', 'PAUSED'] },
        },
        select: { id: true, creditTerms: true, originalStart: true },
      });
      return {
        ...s,
        terms: terms
          .filter((x) => x.creditTerms)
          .map((x) => ({
            id: x.id,
            label:
              (x.creditTerms as { name: string }).name +
              ' · ' +
              x.originalStart.toISOString().slice(0, 10),
          })),
      };
    });
  }
  own(actor: string, tenant: string, q: RangeDto) {
    return this.access.customerScoped(actor, tenant, async (ctx) =>
      this.ledgerService.statement(ctx, ctx.customerId, q),
    );
  }
  async document(
    actor: string,
    tenant: string,
    id: string | undefined,
    q: DocumentDto,
  ) {
    const s = id
      ? await this.ledger(actor, tenant, id, q)
      : await this.own(actor, tenant, q);
    return this.pdf.build(s, q);
  }
  private command(
    actorId: string,
    tenantId: string,
    id: string,
    d: CommandDto,
    action: string,
    run: (ctx: Context, c: Customer) => Promise<Prisma.InputJsonObject>,
  ) {
    return this.access.scopedMutation(actorId, tenantId, false, async (ctx) => {
      const { tx } = ctx,
        c = await this.customer(ctx, id),
        operationKey = 'billing:' + d.operationKey;
      const hash = createHash('sha256')
        .update(JSON.stringify([action, id, d]))
        .digest('hex');
      const prior = await tx.auditLog.findFirst({
        where: { tenantId, operationKey },
      });
      if (prior) {
        const info = prior.details as {
          hash: string;
          result: Prisma.InputJsonObject;
        };
        if (hash !== info.hash)
          throw new ConflictException('Operation key already used.');
        return info.result;
      }
      if ('amount' in d && cents(String(d.amount)) <= 0n)
        throw new BadRequestException('Enter a positive amount.');
      const result = await run(ctx, c);
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId,
          entityType: 'Billing',
          entityId: id,
          action,
          operationKey,
          details: { hash, result },
        },
      });
      return result;
    });
  }
  invoice(a: string, t: string, id: string, d: InvoiceDto) {
    return this.command(a, t, id, d, 'ISSUE', (ctx, c) =>
      this.bills.manual(ctx, c, d),
    );
  }
  adjust(a: string, t: string, id: string, d: AdjustmentDto) {
    return this.command(a, t, id, d, 'ADJUST', async ({ tx, today }, c) => {
      if (new Date(today) < c.liveFrom)
        throw new BadRequestException('Customer is not live yet.');
      const rate = money(cents(d.amount));
      const x = await tx.charge.create({
        data: {
          tenantId: t,
          customerId: id,
          liveFrom: c.liveFrom,
          kind: d.kind,
          description: d.description,
          amount: d.kind === 'EXTRA' ? rate : rate.negated(),
          serviceDate: new Date(today),
          unitRate: rate,
          quantity: 1,
          sourceKey: 'manual:' + d.operationKey,
        },
      });
      return { id: x.id };
    });
  }
  payment(a: string, t: string, id: string, d: PaymentDto) {
    return this.command(a, t, id, d, 'PAYMENT', async (ctx, c) => {
      const result = await this.receipts.record(ctx, c, d, a);
      await this.settle.apply(ctx, id, d.invoiceId);
      return result;
    });
  }
  refund(a: string, t: string, id: string, d: RefundDto) {
    return this.command(a, t, id, d, 'REFUND', async (ctx) => {
      const result = await this.settle.refund(ctx, id, d);
      await this.settle.apply(ctx, id);
      return result;
    });
  }
  remind(a: string, t: string, id: string, d: CommandDto) {
    return this.command(a, t, id, d, 'REMINDER', async (ctx) => {
      const { tx, today, tenant } = ctx;
      const s = await this.ledgerService.statement(ctx, id, {});
      if (!cents(s.outstanding))
        throw new ConflictException('There is no outstanding balance.');
      const links = await tx.customerLink.findMany({
        where: { tenantId: t, customerId: id, status: 'ACTIVE' },
      });
      if (!links.length)
        throw new ConflictException(
          'Customer has no connected account. Share a statement instead.',
        );
      const result = await tx.notification.createMany({
        data: links.map((x) => ({
          tenantId: t,
          userId: x.userId,
          eventKey: 'due:' + id + ':' + today,
          type: 'PAYMENT_DUE',
          title: 'Payment reminder',
          message:
            tenant.businessName +
            ' · ' +
            tenant.currency +
            ' ' +
            s.outstanding +
            ' outstanding.',
        })),
        skipDuplicates: true,
      });
      if (!result.count) throw new ConflictException('Already reminded today.');
      return { sent: result.count };
    });
  }
  configure(actorId: string, tenantId: string, d: AutoDto) {
    return this.access.scopedMutation(
      actorId,
      tenantId,
      true,
      async ({ tx }) => {
        const autoBilling = d.frequency === 'OFF' ? null : d.frequency;
        await tx.tenantPolicy.upsert({
          where: { tenantId },
          create: {
            tenantId,
            autoBilling,
            skipMode: 'DISABLED',
            leavePolicy: 'APPROVAL_REQUIRED',
            extensionRule: 'NONE',
          },
          update: { autoBilling },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            tenantId,
            entityId: tenantId,
            action: 'AUTO_BILLING',
            entityType: 'Billing',
            details: { autoBilling },
          },
        });
        return { frequency: d.frequency };
      },
    );
  }
  async run(actorId: string, tenantId: string) {
    const ids = await this.access.scoped(
      actorId,
      tenantId,
      false,
      async ({ tx }) => {
        const policy = await tx.tenantPolicy.findFirst({ where: { tenantId } });
        if (!policy?.autoBilling) return [];
        return tx.customer.findMany({
          where: { tenantId, archivedAt: null },
          select: { id: true },
        });
      },
    );
    let count = 0;
    for (const { id } of ids)
      count += await this.access.scopedMutation(
        actorId,
        tenantId,
        false,
        async (ctx) => {
          const policy = await ctx.tx.tenantPolicy.findFirst({
            where: { tenantId },
          });
          if (!policy?.autoBilling) return 0;
          const issued = await this.bills.auto(
            ctx,
            await this.customer(ctx, id),
            policy.autoBilling,
          );
          if (issued.length)
            await ctx.tx.auditLog.create({
              data: {
                actorId,
                tenantId,
                entityId: id,
                action: 'AUTO_ISSUE',
                entityType: 'Billing',
                details: { issued },
              },
            });
          return issued.length;
        },
      );
    return { count };
  }
}
