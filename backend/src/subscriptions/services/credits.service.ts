import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantAccess } from '../../db';
import {
  account,
  audit,
  balance,
  base,
  charge,
  deadline,
  identity,
  millis,
  money,
  movements,
  paise,
  renewal,
  units,
  type Account,
  type Tx,
} from './account.helper';
import { dateIso } from './cutoff.helper';
import { OccurrencesService } from './occurrences.service';
import { ReservationsService } from './reservations.service';
import type { AdjustmentDto } from '../dto';

@Injectable()
export class CreditsService {
  constructor(
    private access: TenantAccess,
    private occurrences: OccurrencesService,
    private reservations: ReservationsService,
  ) {}
  async open(
    tx: Tx,
    tenantId: string,
    id: string,
    today: string,
    actor: string,
    old?: Account,
  ) {
    const s = await account(tx, tenantId, id);
    await charge(
      tx,
      s,
      'plan',
      s.creditTerms.name,
      paise(s.agreedPrice),
      dateIso(s.originalStart),
    );
    if (old && deadline(old) < today)
      await this.settle(tx, old, s, today, actor);
    await this.grant(tx, s, today, actor, false);
  }
  async grant(
    tx: Tx,
    s: Account,
    today: string,
    actor: string,
    explicit: boolean,
  ) {
    if (
      s.status === 'CANCELLED' ||
      s.status === 'EXPIRED' ||
      today > deadline(s)
    ) {
      if (explicit) throw new BadRequestException('This term is closed.');
      return false;
    }
    if (
      await tx.unitEntry.findFirst({ where: { ...identity(s), kind: 'GRANT' } })
    )
      return true;
    const payments = await tx.payment.findMany({
      where: { tenantId: s.tenantId, installment: { subscriptionId: s.id } },
      include: { refunds: true },
    });
    const paid = payments.reduce(
      (n, p) =>
        n +
        paise(p.amount) -
        p.refunds.reduce((r, x) => r + paise(x.amount), 0n),
      0n,
    );
    const lines = await tx.charge.aggregate({
      where: identity(s),
      _sum: { amount: true },
    });
    const due = paise(lines._sum.amount ?? money(0n));
    if (
      paid < due &&
      (paid < BigInt(s.creditTerms.minimumPaise) ||
        (!explicit && s.creditTerms.approvePartial))
    ) {
      if (explicit)
        throw new BadRequestException(
          'Verify the required advance before approval.',
        );
      return false;
    }
    await tx.unitEntry.create({
      data: {
        ...base(s),
        kind: 'GRANT',
        units: s.includedUnits!,
        serviceDate: s.originalStart,
        operationKey: 'grant:' + s.id,
        reason: explicit ? 'Vendor approved' : 'Purchase terms satisfied',
        actorId: actor,
      },
    });
    if (
      dateIso(s.originalStart) <= today &&
      s.status === 'SCHEDULED' &&
      (explicit || s.creditTerms.minimumPaise || s.creditTerms.approvePartial)
    ) {
      await tx.subscription.update({
        where: { id: s.id },
        data: { status: 'ACTIVE' },
      });
    }
    await this.occurrences.syncSubscriptionWindow(tx, s.tenantId, s.id, today);
    await audit(tx, actor, s, 'ENTITLEMENT_GRANTED', { explicit });
    return true;
  }
  approve(actor: string, tenant: string, id: string) {
    return this.access.scopedMutation(
      actor,
      tenant,
      false,
      async ({ tx, today }) => ({
        approved: await this.grant(
          tx,
          await account(tx, tenant, id),
          today,
          actor,
          true,
        ),
      }),
    );
  }
  async close(
    tx: Tx,
    s: Account,
    today: string,
    actor: string,
    cancel = false,
  ) {
    const b = balance(await movements(tx, s));
    if (b.remaining > 0)
      await tx.unitEntry.create({
        data: {
          ...base(s),
          kind: 'EXPIRE',
          units: units(-b.remaining),
          actorId: actor,
          serviceDate: new Date(today),
          reason: cancel
            ? 'Subscription cancelled'
            : 'Consumption window closed',
          operationKey: 'expire:' + s.id,
        },
      });
    if (!cancel)
      await tx.subscription.update({
        where: { id: s.id },
        data: { status: 'EXPIRED' },
      });
    await tx.occurrence.updateMany({
      where: {
        tenantId: s.tenantId,
        subscriptionId: s.id,
        status: 'SCHEDULED',
      },
      data: { status: 'CANCELLED' },
    });
    await this.reservations.sync(tx, s.tenantId, s.id, today, actor);
    if (cancel) await this.billDeferred(tx, s, b.extra, today);
  }
  private async billDeferred(tx: Tx, s: Account, value: bigint, today: string) {
    if (s.creditTerms.billAtRenewal && value)
      await charge(tx, s, 'arrears', 'Deferred extra deliveries', value, today);
  }
  private async settle(
    tx: Tx,
    s: Account,
    next: Account,
    today: string,
    actor: string,
  ) {
    if (s.status !== 'EXPIRED') await this.close(tx, s, today, actor);
    const b = balance(await movements(tx, s)),
      quote = renewal(s, b, today);
    const same =
      s.creditTerms.serviceId === next.creditTerms.serviceId &&
      s.creditTerms.unit === next.creditTerms.unit;
    const discount = same
      ? quote.discount > paise(next.agreedPrice)
        ? paise(next.agreedPrice)
        : quote.discount
      : 0n;
    await this.billDeferred(tx, s, b.extra, today);
    await charge(
      tx,
      next,
      'renewal',
      'Unused units from ' + s.id,
      -discount,
      dateIso(next.originalStart),
    );
    if (same && quote.carry)
      await tx.unitEntry.create({
        data: {
          ...base(next),
          kind: 'CARRY',
          units: units(quote.carry),
          actorId: actor,
          serviceDate: next.originalStart,
          operationKey: 'carry:' + s.id,
          reason: 'Transferred from ' + s.id,
        },
      });
    await this.reservations.sync(tx, next.tenantId, next.id, today, actor);
    await audit(tx, actor, s, 'RENEWAL_SETTLED', {
      next: next.id,
      discountPaise: String(discount),
      carry: same ? quote.carry / 1000 : 0,
    });
  }
  async sync(
    tx: Tx,
    tenantId: string,
    today: string,
    actor: string,
    ids: string[],
  ) {
    const subs = await tx.subscription.findMany({
      where: {
        tenantId,
        id: { in: ids },
        creditTerms: { not: Prisma.DbNull },
        status: { in: ['ACTIVE', 'PAUSED', 'SCHEDULED'] },
      },
      include: { renewal: true },
      orderBy: { originalStart: 'asc' },
    });
    for (const sub of subs) {
      const s = sub as unknown as Account;
      if (today > deadline(s)) {
        if (sub.renewal?.creditTerms && sub.renewal.status !== 'CANCELLED')
          await this.settle(tx, s, sub.renewal as Account, today, actor);
        else await this.close(tx, s, today, actor);
      } else if (
        await tx.unitEntry.findFirst({
          where: { ...identity(s), kind: 'GRANT' },
        })
      ) {
        if (sub.status === 'SCHEDULED' && dateIso(s.originalStart) <= today)
          await tx.subscription.update({
            where: { id: s.id },
            data: { status: 'ACTIVE' },
          });
        await this.occurrences.syncSubscriptionWindow(
          tx,
          tenantId,
          s.id,
          today,
        );
      }
    }
  }
  adjust(actor: string, tenant: string, id: string, dto: AdjustmentDto) {
    return this.access.scopedMutation(
      actor,
      tenant,
      false,
      async ({ tx, today }) => {
        const s = await account(tx, tenant, id),
          key = 'adjust:' + dto.operationKey;
        if (!dto.amount)
          throw new BadRequestException('Use a nonzero adjustment.');
        if (dto.kind === 'MONEY') {
          if (!Number.isSafeInteger(dto.amount))
            throw new BadRequestException('Enter whole paise.');
          const existing = await tx.charge.findFirst({
            where: { tenantId: tenant, sourceKey: key + ':' + id },
          });
          if (existing) {
            if (
              paise(existing.amount) !== BigInt(dto.amount) ||
              existing.description !== dto.reason
            )
              throw new ConflictException('Adjustment key reused.');
            return { id };
          }
          await charge(tx, s, key, dto.reason, BigInt(dto.amount), today);
        } else {
          const b = balance(await movements(tx, s));
          const existing = await tx.unitEntry.findFirst({
            where: { tenantId: tenant, operationKey: key },
          });
          if (existing) {
            if (
              existing.subscriptionId !== id ||
              !existing.units.eq(dto.amount) ||
              existing.reason !== dto.reason
            )
              throw new ConflictException('Adjustment key reused.');
            return { id };
          }
          if (
            !b.granted ||
            s.status === 'CANCELLED' ||
            today > deadline(s) ||
            b.remaining + millis(dto.amount) < Math.min(b.remaining, 0) ||
            (s.creditTerms.whole && !Number.isInteger(dto.amount))
          )
            throw new BadRequestException(
              'Check the active account, unit precision and available balance.',
            );
          await tx.unitEntry.create({
            data: {
              ...base(s),
              kind: 'ADJUST',
              actorId: actor,
              operationKey: key,
              units: dto.amount,
              reason: dto.reason,
              serviceDate: new Date(today),
            },
          });
          await this.reservations.sync(tx, tenant, id, today, actor);
        }
        await audit(tx, actor, s, 'MANUAL_ADJUSTMENT', { ...dto });
        return { id };
      },
    );
  }
}
