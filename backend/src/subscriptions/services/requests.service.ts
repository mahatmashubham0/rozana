import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { TenantAccess } from '../../db';
import { CatalogService } from '../../plans';
import type {
  CreateExtraMealDto,
  CreateHolidayDto,
  CreateLeaveRequestDto,
  ListRequestsDto,
} from '../dto';
import { dateIso, diffDays, localTimeToUtcMs, maxDate } from './cutoff.helper';
import { OccurrencesService } from './occurrences.service';

type Tx = Prisma.TransactionClient;

@Injectable()
export class RequestsService {
  constructor(
    private access: TenantAccess,
    private catalog: CatalogService,
    private occurrences: OccurrencesService,
  ) {}

  async submitLeaveCore(
    tx: Tx,
    tenant: { id: string; timezone: string },
    subscriptionId: string,
    dto: CreateLeaveRequestDto,
    isCustomer: boolean,
    actorId: string,
    today: string,
  ) {
    if (dto.startsOn > dto.endsOn) {
      throw new BadRequestException(
        'Leave end date cannot precede start date.',
      );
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
    const cust = isCustomer
      ? null
      : await tx.customer.findFirst({
          where: { tenantId: tenant.id, id: sub.customerId },
          select: { liveFrom: true, archivedAt: true },
        });
    if (cust?.archivedAt)
      throw new NotFoundException('Subscription not found.');
    if (!['ACTIVE', 'SCHEDULED'].includes(sub.status)) {
      throw new BadRequestException(
        'Leave can only be requested on active or scheduled subscriptions.',
      );
    }
    const minStart = maxDate(
      today,
      cust
        ? maxDate(dateIso(cust.liveFrom), dateIso(sub.originalStart))
        : dateIso(sub.originalStart),
    );
    if (dto.startsOn < minStart) {
      throw new BadRequestException(
        `Leave start date must be on or after ${minStart}.`,
      );
    }
    const endBound = sub.effectiveEnd
      ? dateIso(sub.effectiveEnd)
      : sub.originalEnd
        ? dateIso(sub.originalEnd)
        : null;
    if (endBound && dto.endsOn > endBound) {
      throw new BadRequestException(
        'Leave dates cannot extend past subscription expiry.',
      );
    }
    if (dto.slotId) {
      const hasSlot = sub.subscriptionItems.some(
        (i) => i.slotId === dto.slotId,
      );
      if (!hasSlot && sub.subscriptionItems.length > 0) {
        throw new BadRequestException(
          'Selected meal slot is not part of this subscription.',
        );
      }
    }

    const policy = await this.occurrences.loadPolicy(tx, tenant.id);
    if (policy.leavePolicy === 'DISABLED') {
      throw new BadRequestException(
        'Leave requests are disabled by vendor policy.',
      );
    }
    const requestedDays = diffDays(dto.endsOn, dto.startsOn) + 1;
    if (
      isCustomer &&
      policy.maxLeaveDays !== null &&
      policy.maxLeaveDays !== undefined &&
      requestedDays > policy.maxLeaveDays
    ) {
      throw new BadRequestException(
        `Leave duration exceeds the maximum allowed ${policy.maxLeaveDays} day(s).`,
      );
    }
    if (
      isCustomer &&
      policy.leaveNoticeHours !== null &&
      policy.leaveNoticeHours !== undefined
    ) {
      const targetSlot = dto.slotId
        ? sub.subscriptionItems.find((i) => i.slotId === dto.slotId)?.slot
        : sub.subscriptionItems[0]?.slot;
      const startMin = targetSlot?.startMinute ?? 480;
      const firstMealMs = localTimeToUtcMs(
        dto.startsOn,
        startMin,
        tenant.timezone,
      );
      if (Date.now() + policy.leaveNoticeHours * 3600_000 > firstMealMs) {
        throw new BadRequestException(
          `Leave requests require at least ${policy.leaveNoticeHours} hour(s) notice.`,
        );
      }
    }

    const overlapping = await tx.leaveRequest.findFirst({
      where: {
        tenantId: tenant.id,
        subscriptionId,
        status: { in: ['PENDING', 'APPROVED'] },
        startsOn: { lte: new Date(dto.endsOn) },
        endsOn: { gte: new Date(dto.startsOn) },
        ...(dto.slotId
          ? { OR: [{ slotId: null }, { slotId: dto.slotId }] }
          : {}),
      },
    });
    if (overlapping) {
      throw new ConflictException(
        'An overlapping pending or approved leave request already exists.',
      );
    }

    const autoApprove = policy.leavePolicy === 'AUTOMATIC';
    const created = await tx.leaveRequest.create({
      data: {
        tenantId: tenant.id,
        subscriptionId,
        slotId: dto.slotId ?? null,
        startsOn: new Date(dto.startsOn),
        endsOn: new Date(dto.endsOn),
        reason: dto.reason?.trim() || null,
        status: autoApprove ? 'APPROVED' : 'PENDING',
        respondedAt: autoApprove ? new Date() : null,
      },
    });

    let extensionDays = 0;
    if (autoApprove) {
      extensionDays = await this.applyLeaveApprovalEffects(
        tx,
        tenant.id,
        created.id,
        subscriptionId,
        dto.startsOn,
        dto.endsOn,
        dto.slotId ?? null,
        today,
        isCustomer,
      );
    }

    await tx.auditLog.create({
      data: {
        tenantId: tenant.id,
        actorId,
        entityType: 'LeaveRequest',
        entityId: created.id,
        action: autoApprove ? 'LEAVE_APPROVED' : 'LEAVE_REQUESTED',
      },
    });

    return {
      ...created,
      startsOn: dateIso(created.startsOn),
      endsOn: dateIso(created.endsOn),
      extensionDays,
    };
  }

  private async applyLeaveApprovalEffects(
    tx: Tx,
    tenantId: string,
    leaveId: string,
    subscriptionId: string,
    startsOn: string,
    endsOn: string,
    slotId: string | null,
    today: string,
    customerScoped = false,
  ): Promise<number> {
    await this.occurrences.ensureDateOccurrences(
      tx,
      tenantId,
      subscriptionId,
      endsOn,
      today,
      customerScoped,
    );

    const eligible = await tx.occurrence.findMany({
      where: {
        revision: 0,
        tenantId,
        subscriptionId,
        serviceDate: { gte: new Date(startsOn), lte: new Date(endsOn) },
        status: 'SCHEDULED',
        delivery: null,
        item: slotId ? { slotId } : undefined,
      },
      select: { id: true, serviceDate: true },
    });

    if (eligible.length) {
      await tx.occurrence.updateMany({
        where: { tenantId, id: { in: eligible.map((o) => o.id) } },
        data: { status: 'ON_LEAVE' },
      });
    }

    const policy = await this.occurrences.loadPolicy(tx, tenantId);
    const affectedDates = new Set(eligible.map((o) => dateIso(o.serviceDate)));
    let extensionDays = 0;

    if (policy.extensionRule === 'PER_LEAVE_DAY' && affectedDates.size > 0) {
      const ext = await this.occurrences.applyExpiryExtension(
        tx,
        tenantId,
        subscriptionId,
        affectedDates.size,
        `leave:${leaveId}`,
        `Leave approved (${startsOn} to ${endsOn})`,
        today,
        true,
        customerScoped,
      );
      extensionDays = ext.awardedDays;
      if (extensionDays > 0) {
        await tx.leaveRequest.update({
          where: { id: leaveId },
          data: { extensionDays },
        });
      }
    }
    await this.occurrences.reservations.sync(
      tx,
      tenantId,
      subscriptionId,
      today,
    );
    return extensionDays;
  }

  async submitExtraMealCore(
    tx: Tx,
    tenant: { id: string; primaryTypeId?: string },
    subscriptionId: string,
    dto: CreateExtraMealDto,
    actorId: string,
    today: string,
    isCustomer = false,
  ) {
    const sub = await tx.subscription.findFirst({
      where: { tenantId: tenant.id, id: subscriptionId },
      include: {
        subscriptionItems: {
          include: {
            slot: { select: { id: true, name: true } },
            service: {
              select: { businessType: { select: { code: true } } },
            },
          },
        },
      },
    });
    if (!sub) throw new NotFoundException('Subscription not found.');
    const cust = isCustomer
      ? null
      : await tx.customer.findFirst({
          where: { tenantId: tenant.id, id: sub.customerId },
          select: { liveFrom: true, archivedAt: true },
        });
    if (cust?.archivedAt)
      throw new NotFoundException('Subscription not found.');
    if (!['ACTIVE', 'SCHEDULED'].includes(sub.status)) {
      throw new BadRequestException(
        'Extra meals can only be requested on active or scheduled subscriptions.',
      );
    }
    if (!sub.subscriptionItems.length) {
      throw new BadRequestException(
        'Configure a meal delivery schedule before requesting extra meals.',
      );
    }
    const minDateAllowed = maxDate(
      today,
      cust
        ? maxDate(dateIso(cust.liveFrom), dateIso(sub.originalStart))
        : dateIso(sub.originalStart),
    );
    if (dto.serviceDate < minDateAllowed) {
      throw new BadRequestException(
        `Extra meal date must be on or after ${minDateAllowed}.`,
      );
    }
    const endBound = sub.effectiveEnd
      ? dateIso(sub.effectiveEnd)
      : sub.originalEnd
        ? dateIso(sub.originalEnd)
        : null;
    if (endBound && dto.serviceDate > endBound) {
      throw new BadRequestException(
        'Extra meal date cannot exceed subscription expiry.',
      );
    }

    let item = dto.slotId
      ? sub.subscriptionItems.find((i) => i.slotId === dto.slotId)
      : dto.slotName
        ? sub.subscriptionItems.find(
            (i) =>
              i.slot.name.trim().toLowerCase() ===
              dto.slotName!.trim().toLowerCase(),
          )
        : sub.subscriptionItems.length === 1
          ? sub.subscriptionItems[0]
          : undefined;

    if (!item) {
      throw new BadRequestException(
        'Specify a valid meal slot included in this subscription.',
      );
    }
    const whole = item.service.businessType.code === 'TIFFIN';
    if ((dto.extraQuantity == null) === (dto.requestedQuantity == null))
      throw new BadRequestException(
        'Choose extra meals or a replacement quantity.',
      );
    if (
      whole &&
      !Number.isInteger(dto.extraQuantity ?? dto.requestedQuantity)
    ) {
      throw new BadRequestException(
        'Extra meal quantity must be a whole number for Tiffin.',
      );
    }

    await this.occurrences.ensureDateOccurrences(
      tx,
      tenant.id,
      subscriptionId,
      dto.serviceDate,
      today,
      isCustomer,
    );

    const occ = await tx.occurrence.findFirst({
      where: {
        revision: 0,
        tenantId: tenant.id,
        itemId: item.id,
        serviceDate: new Date(dto.serviceDate),
      },
      include: { delivery: { select: { id: true } } },
    });
    if (!occ || occ.status !== 'SCHEDULED' || occ.delivery) {
      throw new BadRequestException(
        'Extra meals can only be requested on a scheduled delivery day.',
      );
    }

    const pending = await tx.quantityRequest.findFirst({
      where: { tenantId: tenant.id, occurrenceId: occ.id, status: 'PENDING' },
    });
    if (pending) {
      throw new ConflictException(
        'A pending extra meal request already exists for this meal.',
      );
    }

    const originalQty = Number(occ.plannedQuantity);
    const requestedQty =
      dto.requestedQuantity ?? originalQty + dto.extraQuantity!;
    if (requestedQty === originalQty)
      throw new BadRequestException('Enter a different meal quantity.');
    const created = await tx.quantityRequest.create({
      data: {
        tenantId: tenant.id,
        occurrenceId: occ.id,
        originalQuantity: originalQty,
        requestedQuantity: requestedQty,
        note: dto.note?.trim() || null,
        status: 'PENDING',
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: tenant.id,
        actorId,
        entityType: 'QuantityRequest',
        entityId: created.id,
        action: 'EXTRA_MEAL_REQUESTED',
      },
    });

    return {
      ...created,
      serviceDate: dto.serviceDate,
      slot: item.slot,
    };
  }

  listLeaveRequests(actor: string, tenantId: string, query: ListRequestsDto) {
    return this.access.scoped(actor, tenantId, false, async ({ tx }) => {
      const where: Prisma.LeaveRequestWhereInput = {
        tenantId,
        subscriptionId: query.subscriptionId,
        status: query.status === 'ALL' ? undefined : query.status,
      };
      const total = await tx.leaveRequest.count({ where });
      const items = await tx.leaveRequest.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          slot: { select: { id: true, name: true } },
          subscription: {
            select: {
              id: true,
              effectiveEnd: true,
              customer: { select: { id: true, name: true, phone: true } },
              plan: { select: { id: true, name: true } },
            },
          },
        },
      });
      return {
        items: items.map((l) => ({
          ...l,
          startsOn: dateIso(l.startsOn),
          endsOn: dateIso(l.endsOn),
        })),
        total,
        page: query.page,
        limit: query.limit,
      };
    });
  }

  createLeave(
    actor: string,
    tenantId: string,
    subscriptionId: string,
    dto: CreateLeaveRequestDto,
  ) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      ({ tx, tenant, today }) =>
        this.submitLeaveCore(
          tx,
          tenant,
          subscriptionId,
          dto,
          false,
          actor,
          today,
        ),
    );
  }

  approveLeave(actor: string, tenantId: string, id: string) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx, today }) => {
        const leave = await tx.leaveRequest.findFirst({
          where: { tenantId, id, status: 'PENDING' },
        });
        if (!leave)
          throw new NotFoundException('Leave request is no longer pending.');
        await tx.leaveRequest.update({
          where: { id },
          data: { status: 'APPROVED', respondedAt: new Date() },
        });
        const extensionDays = await this.applyLeaveApprovalEffects(
          tx,
          tenantId,
          id,
          leave.subscriptionId,
          dateIso(leave.startsOn),
          dateIso(leave.endsOn),
          leave.slotId,
          today,
        );
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'LeaveRequest',
            entityId: id,
            action: 'LEAVE_APPROVED',
          },
        });
        return { id, status: 'APPROVED', extensionDays };
      },
    );
  }

  rejectLeave(actor: string, tenantId: string, id: string) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx }) => {
        const res = await tx.leaveRequest.updateMany({
          where: { tenantId, id, status: 'PENDING' },
          data: { status: 'REJECTED', respondedAt: new Date() },
        });
        if (!res.count)
          throw new NotFoundException('Leave request is no longer pending.');
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'LeaveRequest',
            entityId: id,
            action: 'LEAVE_REJECTED',
          },
        });
        return { id, status: 'REJECTED' };
      },
    );
  }

  listExtraMeals(actor: string, tenantId: string, query: ListRequestsDto) {
    return this.access.scoped(actor, tenantId, false, async ({ tx }) => {
      const where: Prisma.QuantityRequestWhereInput = {
        tenantId,
        status: query.status === 'ALL' ? undefined : query.status,
        occurrence: query.subscriptionId
          ? { subscriptionId: query.subscriptionId }
          : undefined,
      };
      const total = await tx.quantityRequest.count({ where });
      const items = await tx.quantityRequest.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          occurrence: {
            select: {
              id: true,
              serviceDate: true,
              status: true,
              item: {
                select: {
                  slot: { select: { id: true, name: true, startMinute: true } },
                  subscription: {
                    select: {
                      id: true,
                      customer: {
                        select: { id: true, name: true, phone: true },
                      },
                      plan: { select: { id: true, name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });
      return {
        items: items.map((r) => ({
          ...r,
          serviceDate: dateIso(r.occurrence.serviceDate),
          slot: r.occurrence.item.slot,
          subscription: r.occurrence.item.subscription,
        })),
        total,
        page: query.page,
        limit: query.limit,
      };
    });
  }

  createExtraMeal(
    actor: string,
    tenantId: string,
    subscriptionId: string,
    dto: CreateExtraMealDto,
  ) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      ({ tx, tenant, today }) =>
        this.submitExtraMealCore(tx, tenant, subscriptionId, dto, actor, today),
    );
  }

  approveExtraMeal(actor: string, tenantId: string, id: string) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx, today }) => {
        const req = await tx.quantityRequest.findFirst({
          where: { tenantId, id, status: 'PENDING' },
          include: {
            occurrence: {
              include: { delivery: { select: { id: true } } },
            },
          },
        });
        if (!req)
          throw new NotFoundException(
            'Extra meal request is no longer pending.',
          );
        if (
          req.occurrence.revision !== 0 ||
          dateIso(req.occurrence.serviceDate) < today ||
          req.occurrence.status !== 'SCHEDULED' ||
          req.occurrence.delivery
        ) {
          throw new BadRequestException(
            'This scheduled meal was already delivered or cancelled.',
          );
        }
        await tx.quantityRequest.update({
          where: { id },
          data: { status: 'APPROVED', respondedAt: new Date() },
        });
        // Updates planned preparation quantity only; no Charge or Delivery debit is created.
        await tx.occurrence.update({
          where: { tenantId_id: { tenantId, id: req.occurrenceId } },
          data: { plannedQuantity: req.requestedQuantity },
        });
        await this.occurrences.reservations.sync(
          tx,
          tenantId,
          req.occurrence.subscriptionId,
          today,
          actor,
        );
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'QuantityRequest',
            entityId: id,
            action: 'EXTRA_MEAL_APPROVED',
          },
        });
        return {
          id,
          status: 'APPROVED',
          plannedQuantity: req.requestedQuantity,
        };
      },
    );
  }

  rejectExtraMeal(actor: string, tenantId: string, id: string) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx }) => {
        const res = await tx.quantityRequest.updateMany({
          where: { tenantId, id, status: 'PENDING' },
          data: { status: 'REJECTED', respondedAt: new Date() },
        });
        if (!res.count)
          throw new NotFoundException(
            'Extra meal request is no longer pending.',
          );
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'QuantityRequest',
            entityId: id,
            action: 'EXTRA_MEAL_REJECTED',
          },
        });
        return { id, status: 'REJECTED' };
      },
    );
  }

  listHolidays(actor: string, tenantId: string) {
    return this.access.scoped(actor, tenantId, false, async ({ tx }) => {
      const items = await tx.vendorHoliday.findMany({
        where: { tenantId },
        orderBy: [{ holidayDate: 'asc' }, { createdAt: 'asc' }],
        include: { slot: { select: { id: true, name: true } } },
      });
      return {
        items: items.map((h) => ({
          ...h,
          holidayDate: dateIso(h.holidayDate),
        })),
      };
    });
  }

  createHoliday(actor: string, tenantId: string, dto: CreateHolidayDto) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx, today }) => {
        if (dto.holidayDate < today) {
          throw new BadRequestException(
            'Holiday date must be today or in the future.',
          );
        }
        if (dto.slotId) {
          await this.catalog.resolveSlot(tx, tenantId, dto.slotId);
        }
        const holiday = await tx.vendorHoliday.create({
          data: {
            tenantId,
            holidayDate: new Date(dto.holidayDate),
            slotId: dto.slotId ?? null,
            name: dto.name,
            extendExpiry: dto.extendExpiry ?? true,
          },
          include: { slot: { select: { id: true, name: true } } },
        });

        const activeSubs = await tx.subscription.findMany({
          where: {
            tenantId,
            status: { in: ['ACTIVE', 'SCHEDULED'] },
            originalStart: { lte: new Date(dto.holidayDate) },
            OR: [
              { effectiveEnd: { gte: new Date(dto.holidayDate) } },
              {
                effectiveEnd: null,
                originalEnd: { gte: new Date(dto.holidayDate) },
              },
              { effectiveEnd: null, originalEnd: null },
            ],
          },
          select: {
            id: true,
            pricing: true,
            effectiveEnd: true,
            originalEnd: true,
          },
        });

        let affectedSubscriptions = 0;
        for (const sub of activeSubs) {
          await this.occurrences.ensureDateOccurrences(
            tx,
            tenantId,
            sub.id,
            dto.holidayDate,
            today,
          );
          const cancelled = await tx.occurrence.updateMany({
            where: {
              tenantId,
              subscriptionId: sub.id,
              serviceDate: new Date(dto.holidayDate),
              status: 'SCHEDULED',
              delivery: null,
              item: dto.slotId ? { slotId: dto.slotId } : undefined,
            },
            data: { status: 'CANCELLED' },
          });
          if (cancelled.count > 0) {
            affectedSubscriptions++;
            await this.occurrences.reservations.sync(
              tx,
              tenantId,
              sub.id,
              today,
              actor,
            );
            if (
              holiday.extendExpiry &&
              sub.pricing !== 'PER_DELIVERY' &&
              (sub.effectiveEnd || sub.originalEnd)
            ) {
              await this.occurrences.applyExpiryExtension(
                tx,
                tenantId,
                sub.id,
                1,
                `holiday:${holiday.id}:${sub.id}`,
                `Kitchen holiday: ${dto.name}`,
                today,
                false,
              );
            }
          }
        }

        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'VendorHoliday',
            entityId: holiday.id,
            action: 'HOLIDAY_ADDED',
          },
        });

        return {
          ...holiday,
          holidayDate: dateIso(holiday.holidayDate),
          affectedSubscriptions,
        };
      },
      'A holiday for this date and slot already exists.',
    );
  }

  deleteHoliday(actor: string, tenantId: string, id: string) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx, today }) => {
        const holiday = await tx.vendorHoliday.findFirst({
          where: { tenantId, id },
        });
        if (!holiday) throw new NotFoundException('Holiday not found.');
        const hDate = dateIso(holiday.holidayDate);
        if (hDate < today) {
          throw new BadRequestException('Past holidays cannot be removed.');
        }
        await tx.vendorHoliday.delete({ where: { id } });
        const affected = await tx.occurrence.findMany({
          where: {
            revision: 0,
            tenantId,
            serviceDate: holiday.holidayDate,
            status: 'CANCELLED',
          },
          distinct: ['subscriptionId'],
          select: { subscriptionId: true },
        });
        await tx.occurrence.updateMany({
          where: {
            tenantId,
            serviceDate: holiday.holidayDate,
            status: 'CANCELLED',
            revision: 0,
            cancellationReason: null,
            item: {
              subscription: { status: { in: ['ACTIVE', 'SCHEDULED'] } },
              ...(holiday.slotId ? { slotId: holiday.slotId } : {}),
            },
          },
          data: { status: 'SCHEDULED' },
        });
        for (const o of affected)
          await this.occurrences.reservations.sync(
            tx,
            tenantId,
            o.subscriptionId,
            today,
            actor,
          );
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'VendorHoliday',
            entityId: id,
            action: 'HOLIDAY_REMOVED',
          },
        });
        return { id, deleted: true };
      },
    );
  }
}
