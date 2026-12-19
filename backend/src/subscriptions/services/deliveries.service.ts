import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { deliveryOtpSecret } from '../../config';
import { TenantAccess, type Context } from '../../db';
import type { DeliveryDto } from '../dto';
import {
  type Account,
  audit,
  balance,
  base,
  charge,
  deadline,
  debitSize,
  end,
  millis,
  movements,
  paise,
  priced,
  units,
} from './account.helper';
import { dateIso } from './cutoff.helper';
import { ReservationsService } from './reservations.service';

const secret = deliveryOtpSecret || randomBytes(32);
export function deliveryCode(
  id: string,
  period = Math.floor(Date.now() / 300000),
) {
  return String(
    createHmac('sha256', secret)
      .update(id + ':' + period)
      .digest()
      .readUInt32BE() % 1000000,
  ).padStart(6, '0');
}

@Injectable()
export class DeliveriesService {
  constructor(
    private access: TenantAccess,
    private reservations: ReservationsService,
  ) {}
  confirm(actor: string, tenantId: string, id: string, dto: DeliveryDto) {
    return this.access.scopedMutation(actor, tenantId, false, (ctx) =>
      this.post(ctx, actor, id, dto, false),
    );
  }

  async post(
    { tx, today, tenant, role }: Context,
    actor: string,
    id: string,
    dto: DeliveryDto,
    strict = true,
  ) {
    const tenantId = tenant.id;
    const o = await tx.occurrence.findFirst({
      where: { tenantId, id },
      include: { item: { include: { service: true } }, delivery: true },
    });
    if (!o) throw new NotFoundException('Delivery not found.');
    const contract = await tx.subscription.findFirstOrThrow({
      where: { tenantId, id: o.subscriptionId },
      include: { openingUsage: true },
    });
    const s = contract as unknown as Account;
    const rate = o.rateSnapshot ?? o.item.unitRate;
    if (o.revision !== 0)
      throw new ConflictException(
        'This delivery was corrected. Refresh the schedule.',
      );
    const quantity = new Prisma.Decimal(dto.quantity ?? o.plannedQuantity);
    if (o.delivery) {
      if (
        o.delivery.operationKey === dto.operationKey &&
        dto.status === 'DELIVERED' &&
        quantity.eq(o.delivery.actualQuantity)
      )
        return { id: o.delivery.id, status: o.status };
      throw new ConflictException('Delivery already confirmed.');
    }
    if (o.status === 'FAILED' && dto.status === 'FAILED')
      return { id, status: o.status };
    const day = dateIso(o.serviceDate);
    const last = s.creditTerms
      ? deadline(s)
      : s.effectiveEnd || s.originalEnd
        ? dateIso((s.effectiveEnd ?? s.originalEnd)!)
        : '9999-12-31';
    if (
      s.status !== 'ACTIVE' ||
      o.status !== 'SCHEDULED' ||
      day > today ||
      today > last ||
      day > last ||
      day < dateIso(s.originalStart)
    )
      throw new ConflictException(
        'Choose a due delivery in the active consumption period.',
      );
    if (day < today && !dto.confirmPast)
      throw new BadRequestException('Confirm entry for the previous date.');
    const customer = await tx.customer.findFirst({
      where: {
        tenantId,
        id: s.customerId,
        archivedAt: null,
        isActive: true,
        onVacation: false,
      },
    });
    if (!customer) throw new ConflictException('The customer is unavailable.');
    const blocked =
      (await tx.vendorHoliday.findFirst({
        where: {
          tenantId,
          holidayDate: o.serviceDate,
          OR: [{ slotId: null }, { slotId: o.item.slotId }],
        },
      })) ||
      (await tx.leaveRequest.findFirst({
        where: {
          tenantId,
          subscriptionId: s.id,
          status: 'APPROVED',
          startsOn: { lte: o.serviceDate },
          endsOn: { gte: o.serviceDate },
          OR: [{ slotId: null }, { slotId: o.item.slotId }],
        },
      }));
    if (blocked)
      throw new ConflictException('This date is on leave or a vendor holiday.');
    const stop = await tx.routeStop.findFirst({
      where: {
        tenantId,
        customerId: s.customerId,
        removedAt: null,
        route: { archivedAt: null },
      },
    });
    // Capture today's holds while this occurrence is still scheduled. Otherwise a later slot
    // could take its reservation before the debit when the remaining balance is low.
    await this.reservations.sync(tx, tenantId, s.id, today, actor);
    const claimed = await tx.occurrence.updateMany({
      where: { tenantId, id, status: 'SCHEDULED' },
      data: { status: dto.status },
    });
    if (!claimed.count) throw new ConflictException('Already processed.');
    if (dto.status === 'FAILED') {
      await this.reservations.sync(tx, tenantId, s.id, today, actor);
      await audit(tx, actor, s, 'DELIVERY_FAILED', {
        occurrenceId: id,
        operationKey: dto.operationKey,
        reason: dto.reason ?? 'Delivery failed',
      });
      return { id, status: dto.status };
    }
    if (!s.creditTerms) {
      if (!quantity.mod(o.item.service.quantityStep).eq(0))
        throw new BadRequestException('Invalid product quantity.');
      const prepaid = s.pricing === 'PREPAID_UNITS';
      if (prepaid) {
        const used = await tx.delivery.aggregate({
          where: {
            tenantId,
            subscriptionId: s.id,
            occurrence: { revision: 0 },
          },
          _sum: { unitsDebited: true },
        });
        if (
          !s.includedUnits ||
          quantity
            .add(used._sum.unitsDebited ?? 0)
            .add(contract.openingUsage?.consumedUnits ?? 0)
            .gt(s.includedUnits)
        )
          throw new ConflictException('Insufficient prepaid balance.');
      }
      const d = await tx.delivery.create({
        data: {
          tenantId,
          subscriptionId: s.id,
          serviceDate: o.serviceDate,
          occurrenceId: id,
          operationKey: dto.operationKey,
          actualQuantity: quantity,
          unitsDebited: prepaid ? quantity : 0,
          unitRate: rate,
          notes: dto.reason,
          proofUrl: dto.proofUrl,
          stopId: stop?.id,
          deliveredAt: new Date(),
        },
      });
      if (s.pricing === 'PER_DELIVERY')
        await tx.charge.create({
          data: {
            tenantId,
            customerId: s.customerId,
            liveFrom: customer.liveFrom,
            kind: 'DELIVERY',
            description: o.item.service.name,
            serviceDate: o.serviceDate,
            deliveryId: d.id,
            subscriptionId: s.id,
            quantity,
            unitRate: rate,
            amount: quantity
              .mul(rate)
              .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
            sourceKey: 'delivery:' + d.id,
          },
        });
      await audit(tx, actor, s, 'DELIVERY_CONFIRMED', {
        id: d.id,
        occurrenceId: id,
      });
      return { id: d.id, status: dto.status };
    }
    const p = s.creditTerms;
    if (p.requireOtp) {
      const now = Math.floor(Date.now() / 300000);
      if (
        !dto.otp ||
        ![now, now - 1].some((t) =>
          timingSafeEqual(
            Buffer.from(deliveryCode(id, t)),
            Buffer.from(dto.otp!),
          ),
        )
      )
        throw new ForbiddenException(
          'Ask the customer for a current delivery code.',
        );
    }
    if (
      o.item.serviceId !== p.serviceId ||
      !quantity.mod(o.item.service.quantityStep).eq(0)
    )
      throw new BadRequestException('Invalid product or delivery quantity.');
    const cost = debitSize(o.item, quantity);
    if (p.whole && cost % 1000)
      throw new BadRequestException('Enter a whole number of meals.');
    const entries = await movements(tx, s),
      b = balance(entries);
    const own = entries
      .filter((x) => x.occurrenceId === id)
      .reduce((sum, x) => sum + millis(x.units), 0);
    const extra = Math.max(0, cost - Math.max(0, b.remaining));
    if (
      !b.granted ||
      Math.min(cost, Math.max(0, b.remaining)) >
        Math.max(0, b.remaining - b.reserved + own)
    )
      throw new ConflictException(
        'Units reserved for another delivery are unavailable.',
      );
    if (strict && extra)
      throw new ConflictException(
        'Insufficient credits. Review approved extras on the subscription account.',
      );
    if (extra) {
      if (today > end(s) || !p.extraLimit)
        throw new ConflictException('Extra deliveries are unavailable.');
      const limitExceeded = cost - b.remaining > millis(p.extraLimit);
      if (
        limitExceeded &&
        !(
          role === 'OWNER' &&
          dto.approveExtra &&
          dto.overrideLimit &&
          dto.reason
        )
      )
        throw new ConflictException(
          'Overdraft limit reached. An owner exception needs approval and a reason.',
        );
      if (p.approveExtra && !dto.approveExtra)
        throw new ConflictException('Approve extra consumption first.');
    }
    const extraPaise = priced(
      extra,
      p.extraPricePaise ? BigInt(p.extraPricePaise) : paise(rate),
    );
    if (extra && extraPaise <= 0n)
      throw new BadRequestException('Set a positive extra price.');
    // The legacy field counts included physical units only. The signed ledger also captures carry and extras.
    const covered = Math.max(
      0,
      Math.min(millis(quantity), cost - extra, b.granted - b.consumed),
    );
    const delivery = await tx.delivery.create({
      data: {
        tenantId,
        subscriptionId: s.id,
        occurrenceId: id,
        unitRate: rate,
        proofUrl: dto.proofUrl,
        stopId: stop?.id,
        actualQuantity: quantity,
        unitsDebited: units(covered),
        operationKey: dto.operationKey,
        serviceDate: o.serviceDate,
        deliveredAt: new Date(),
        notes: dto.reason,
      },
    });
    await tx.unitEntry.create({
      data: {
        ...base(s),
        kind: 'CONSUME',
        operationKey: 'debit:' + dto.operationKey,
        reason: dto.reason || 'Delivery confirmed',
        actorId: actor,
        units: units(-cost),
        serviceDate: o.serviceDate,
        quantity,
        occurrenceId: id,
        deliveryId: delivery.id,
        extraPaise,
      },
    });
    if (extra && !p.billAtRenewal)
      await charge(
        tx,
        s,
        'extra:' + delivery.id,
        'Extra ' + p.unit + ' delivery',
        extraPaise,
        day,
        delivery.id,
      );
    await this.reservations.sync(tx, tenantId, s.id, today, actor);
    await audit(tx, actor, s, 'DELIVERY_CONFIRMED', {
      id: delivery.id,
      occurrenceId: id,
      extraPaise: String(extraPaise),
      approved: !!dto.approveExtra,
      reason: dto.reason ?? null,
    });
    return { id: delivery.id, status: dto.status };
  }
}
