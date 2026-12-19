import { entitlement, policy } from './entitlement';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { TenantAccess } from '../../db';
import type { ListPlansDto, SavePlanDto } from '../dto';
import { CatalogService } from './catalog.service';

type Tx = Prisma.TransactionClient;

const planSelect = {
  id: true,
  name: true,
  description: true,
  cadence: true,
  pricing: true,
  billingFrequency: true,
  price: true,
  automaticUnits: true,
  creditPolicy: true,
  includedUnits: true,
  validityDays: true,
  deliveryDays: true,
  mealPreference: true,
  customPreference: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  businessType: { select: { id: true, code: true, name: true, enabled: true } },
  planItems: {
    orderBy: { slot: { startMinute: 'asc' as const } },
    select: {
      id: true,
      quantity: true,
      credits: true,
      unitRate: true,
      serviceId: true,
      slotId: true,
      service: { select: { id: true, name: true, unit: true } },
      slot: { select: { id: true, name: true, startMinute: true } },
    },
  },
  _count: {
    select: {
      subscriptions: {
        where: { status: { in: ['ACTIVE', 'PAUSED', 'SCHEDULED'] } },
      },
    },
  },
} satisfies Prisma.PlanSelect;

function defaultValidity(cadence: SavePlanDto['cadence']) {
  if (cadence === 'DAILY') return 1;
  if (cadence === 'WEEKLY') return 7;
  if (cadence === 'MONTHLY') return 30;
  return null;
}

@Injectable()
export class PlansService {
  constructor(
    private access: TenantAccess,
    private catalog: CatalogService,
  ) {}

  private async normalizePlan(
    tx: Tx,
    tenantId: string,
    primaryTypeId: string,
    dto: SavePlanDto,
  ) {
    const businessType = await this.catalog.getBusinessType(
      tx,
      dto.businessTypeCode ?? 'TIFFIN',
    );
    const whole = businessType.code === 'TIFFIN';
    let includedUnits =
      dto.pricing === 'PREPAID_UNITS' ? (dto.includedUnits ?? null) : null;
    if (whole && includedUnits !== null && !Number.isInteger(includedUnits)) {
      throw new BadRequestException(
        'Included meal credits must be a whole number for Tiffin plans.',
      );
    }
    const deliveryDays = Array.from(
      new Set(dto.deliveryDays ?? [1, 2, 3, 4, 5, 6, 7]),
    ).sort((a, b) => a - b);
    if (!deliveryDays.length) {
      throw new BadRequestException('Select at least one delivery weekday.');
    }
    let validityDays =
      dto.validityDays !== undefined
        ? dto.validityDays
        : defaultValidity(dto.cadence);
    if (
      dto.cadence === 'CUSTOM' &&
      dto.pricing !== 'PER_DELIVERY' &&
      !validityDays
    ) {
      throw new BadRequestException(
        'Specify validity days for custom fixed or prepaid plans.',
      );
    }
    if (dto.pricing === 'PER_DELIVERY' && dto.validityDays === undefined) {
      validityDays =
        dto.cadence === 'CUSTOM' ? null : defaultValidity(dto.cadence);
    }
    const mealPreference = dto.mealPreference ?? 'VEG';
    const customPreference =
      mealPreference === 'CUSTOM' ? dto.customPreference?.trim() || null : null;
    if (mealPreference === 'CUSTOM' && !customPreference) {
      throw new BadRequestException(
        'Provide a label for the custom meal preference.',
      );
    }

    const items: {
      serviceId: string;
      slotId: string;
      quantity: number;
      credits?: number;
      unitRate: number;
    }[] = [];
    const seen = new Set<string>();
    for (const row of dto.items) {
      const service = await this.catalog.resolveService(
        tx,
        tenantId,
        primaryTypeId,
        row.serviceId,
      );
      if (service.businessType.code !== businessType.code) {
        throw new BadRequestException(
          'Plan items must match the plan service category.',
        );
      }
      if (whole && !Number.isInteger(row.quantity)) {
        throw new BadRequestException(
          'Meal quantities must be whole numbers for Tiffin plans.',
        );
      }
      const slot = await this.catalog.resolveSlot(
        tx,
        tenantId,
        row.slotId,
        row.slotName,
      );
      const key = service.id + ':' + slot.id;
      if (seen.has(key)) {
        throw new BadRequestException(
          `Duplicate slot ${slot.name} in the same plan.`,
        );
      }
      seen.add(key);
      items.push({
        serviceId: service.id,
        slotId: slot.id,
        quantity: row.quantity,
        credits: row.credits,
        unitRate: row.unitRate,
      });
    }

    const prepaid = dto.pricing === 'PREPAID_UNITS';
    const automaticUnits = prepaid && includedUnits === null;
    if (automaticUnits) {
      if (!validityDays) throw new BadRequestException('Select a duration.');
      includedUnits = entitlement(items, validityDays, deliveryDays);
    }
    return {
      planData: {
        automaticUnits,
        creditPolicy: prepaid
          ? policy(dto.creditPolicy, items, whole, dto.price)
          : undefined,
        name: dto.name,
        description: dto.description?.trim() || null,
        cadence: dto.cadence,
        pricing: dto.pricing,
        billingFrequency: dto.billingFrequency,
        price: dto.price,
        includedUnits,
        validityDays,
        deliveryDays,
        mealPreference,
        customPreference,
        businessTypeId: businessType.id,
      },
      items,
    };
  }

  list(actor: string, tenantId: string, query: ListPlansDto) {
    return this.access.scoped(actor, tenantId, false, async ({ tx }) => {
      const { status, cadence, pricing, q, page, limit } = query;
      const where: Prisma.PlanWhereInput = { tenantId };
      if (status === 'ACTIVE') where.archivedAt = null;
      else if (status === 'ARCHIVED') where.archivedAt = { not: null };
      if (cadence) where.cadence = cadence;
      if (pricing) where.pricing = pricing;
      if (q) {
        const match = {
          contains: q.replace(/[\\%_]/g, '\\$&'),
          mode: 'insensitive' as const,
        };
        where.OR = [{ name: match }, { description: match }];
      }
      const total = await tx.plan.count({ where });
      const items = await tx.plan.findMany({
        where,
        orderBy: [{ archivedAt: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: planSelect,
      });
      return { items, total, page, limit };
    });
  }

  get(actor: string, tenantId: string, id: string) {
    return this.access.scoped(actor, tenantId, false, async ({ tx }) => {
      const plan = await tx.plan.findFirst({
        where: { tenantId, id },
        select: planSelect,
      });
      if (!plan) throw new NotFoundException('Subscription plan not found.');
      return plan;
    });
  }

  create(actor: string, tenantId: string, dto: SavePlanDto) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx, tenant }) => {
        const { planData, items } = await this.normalizePlan(
          tx,
          tenantId,
          tenant.primaryTypeId,
          dto,
        );
        const created = await tx.plan.create({
          data: {
            tenantId,
            ...planData,
            planItems: {
              create: items,
            },
          },
          select: planSelect,
        });
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'Plan',
            entityId: created.id,
            action: 'PLAN_CREATED',
          },
        });
        return created;
      },
    );
  }

  edit(actor: string, tenantId: string, id: string, dto: SavePlanDto) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx, tenant }) => {
        const existing = await tx.plan.findFirst({
          where: { tenantId, id },
          select: { id: true, archivedAt: true },
        });
        if (!existing)
          throw new NotFoundException('Subscription plan not found.');
        if (existing.archivedAt)
          throw new BadRequestException('Restore this plan before editing it.');
        const { planData, items } = await this.normalizePlan(
          tx,
          tenantId,
          tenant.primaryTypeId,
          dto,
        );
        // Existing Subscription rows snapshot agreedPrice, items, and dates;
        // updating the reusable Plan template preserves historical pricing on all existing contracts.
        await tx.planItem.deleteMany({ where: { tenantId, planId: id } });
        const updated = await tx.plan.update({
          where: { tenantId_id: { tenantId, id } },
          data: {
            ...planData,
            planItems: {
              create: items,
            },
          },
          select: planSelect,
        });
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'Plan',
            entityId: id,
            action: 'PLAN_UPDATED',
          },
        });
        return updated;
      },
    );
  }

  archive(actor: string, tenantId: string, id: string, archive: boolean) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx }) => {
        const res = await tx.plan.updateMany({
          where: {
            tenantId,
            id,
            archivedAt: archive ? null : { not: null },
          },
          data: { archivedAt: archive ? new Date() : null },
        });
        if (!res.count)
          throw new NotFoundException('Plan not found in this status.');
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'Plan',
            entityId: id,
            action: archive ? 'PLAN_ARCHIVED' : 'PLAN_RESTORED',
          },
        });
        return { id, archived: archive };
      },
    );
  }
}
