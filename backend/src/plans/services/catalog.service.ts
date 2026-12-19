import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { TenantAccess } from '../../db';
import type { CreateServiceDto, UpdateSlotsDto } from '../dto';

type Tx = Prisma.TransactionClient;

export const DEFAULT_SLOTS = [
  { name: 'Breakfast', startMinute: 480 },
  { name: 'Lunch', startMinute: 750 },
  { name: 'Dinner', startMinute: 1170 },
] as const;

@Injectable()
export class CatalogService {
  constructor(private access: TenantAccess) { }

  async getBusinessType(tx: Tx, code: string) {
    const type = await tx.businessType.findUnique({ where: { code } });
    if (!type || !type.enabled) {
      throw new BadRequestException(
        'Only Tiffin services are enabled right now. Milk and RO Water are coming soon.',
      );
    }
    return type;
  }

  async ensureDefaultService(tx: Tx, tenantId: string, primaryTypeId: string) {
    const existing = await tx.service.findFirst({
      where: {
        tenantId,
        archivedAt: null,
        businessType: { enabled: true },
      },
      orderBy: { createdAt: 'asc' },
      include: {
        businessType: { select: { code: true, name: true, enabled: true } },
      },
    });
    if (existing) return existing;

    const primary = await tx.businessType.findUnique({
      where: { id: primaryTypeId },
      select: { id: true, code: true, enabled: true },
    });
    const enabledType = primary?.enabled
      ? primary
      : await tx.businessType.findFirstOrThrow({
        where: { enabled: true, code: 'TIFFIN' },
        select: { id: true, code: true, enabled: true },
      });

    return tx.service.create({
      data: {
        tenantId,
        name: 'Tiffin Meal',
        unit: 'meal',
        quantityStep: 1,
        baseRate: 100,
        businessTypeId: enabledType.id,
      },
      include: {
        businessType: { select: { code: true, name: true, enabled: true } },
      },
    });
  }

  async ensureDefaultSlots(tx: Tx, tenantId: string) {
    const existing = await tx.serviceSlot.findMany({
      where: { tenantId },
      orderBy: { startMinute: 'asc' },
    });
    if (existing.length) return existing;

    for (const slot of DEFAULT_SLOTS) {
      await tx.serviceSlot.upsert({
        where: { tenantId_name: { tenantId, name: slot.name } },
        update: {},
        create: {
          tenantId,
          name: slot.name,
          startMinute: slot.startMinute,
        },
      });
    }
    return tx.serviceSlot.findMany({
      where: { tenantId },
      orderBy: { startMinute: 'asc' },
    });
  }

  async resolveSlot(
    tx: Tx,
    tenantId: string,
    slotId?: string,
    slotName?: string,
  ) {
    if (slotId) {
      const slot = await tx.serviceSlot.findFirst({
        where: { tenantId, id: slotId },
      });
      if (!slot) throw new BadRequestException('Selected meal slot not found.');
      return slot;
    }
    if (slotName) {
      const slots = await this.ensureDefaultSlots(tx, tenantId);
      const match = slots.find(
        (s) => s.name.trim().toLowerCase() === slotName.trim().toLowerCase(),
      );
      if (match) return match;
      const preset = DEFAULT_SLOTS.find(
        (d) => d.name.toLowerCase() === slotName.trim().toLowerCase(),
      );
      if (preset) {
        return tx.serviceSlot.upsert({
          where: { tenantId_name: { tenantId, name: preset.name } },
          update: {},
          create: {
            tenantId,
            name: preset.name,
            startMinute: preset.startMinute,
          },
        });
      }
      throw new BadRequestException(`Unknown meal slot: ${slotName}.`);
    }
    throw new BadRequestException('Provide a slotId or slotName.');
  }

  async resolveService(
    tx: Tx,
    tenantId: string,
    primaryTypeId: string,
    serviceId?: string,
  ) {
    if (serviceId) {
      const svc = await tx.service.findFirst({
        where: { tenantId, id: serviceId, archivedAt: null },
        include: { businessType: { select: { code: true, enabled: true } } },
      });
      if (!svc) throw new BadRequestException('Selected service not found.');
      if (!svc.businessType.enabled)
        throw new BadRequestException(
          'Only Tiffin services are enabled right now.',
        );
      return svc;
    }
    return this.ensureDefaultService(tx, tenantId, primaryTypeId);
  }

  getCatalog(actor: string, tenantId: string) {
    return this.access.scoped(actor, tenantId, false, async ({ tx }) => {
      const [businessTypes, services, slots] = await Promise.all([
        tx.businessType.findMany({
          orderBy: { code: 'asc' },
          select: { id: true, code: true, name: true, enabled: true },
        }),
        tx.service.findMany({
          where: { tenantId, archivedAt: null },
          orderBy: { createdAt: 'asc' },
          include: {
            businessType: {
              select: { id: true, code: true, name: true, enabled: true },
            },
          },
        }),
        tx.serviceSlot.findMany({
          where: { tenantId },
          orderBy: { startMinute: 'asc' },
        }),
      ]);
      return {
        businessTypes,
        services,
        slots,
        recommendedSlots: DEFAULT_SLOTS,
      };
    });
  }

  bootstrap(actor: string, tenantId: string) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx, tenant }) => {
        const service = await this.ensureDefaultService(
          tx,
          tenantId,
          tenant.primaryTypeId,
        );
        const slots = await this.ensureDefaultSlots(tx, tenantId);
        return { service, slots };
      },
    );
  }

  saveSlots(actor: string, tenantId: string, dto: UpdateSlotsDto) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx }) => {
        const seen = new Set<string>();
        const saved = [];
        for (const row of dto.slots) {
          const key = row.name.trim().toLowerCase();
          if (seen.has(key))
            throw new BadRequestException('Duplicate meal slot name.');
          seen.add(key);
          saved.push(
            await tx.serviceSlot.upsert({
              where: { tenantId_name: { tenantId, name: row.name.trim() } },
              update: { startMinute: row.startMinute },
              create: {
                tenantId,
                name: row.name.trim(),
                startMinute: row.startMinute,
              },
            }),
          );
        }
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'ServiceSlot',
            entityId: tenantId,
            action: 'CATALOG_UPDATED',
          },
        });
        return saved.sort((a, b) => a.startMinute - b.startMinute);
      },
      'A meal slot with that name already exists.',
    );
  }

  createService(actor: string, tenantId: string, dto: CreateServiceDto) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx }) => {
        const type = await this.getBusinessType(tx, dto.businessTypeCode);
        if (type.code === 'TIFFIN' && !Number.isInteger(dto.quantityStep)) {
          throw new BadRequestException(
            'Tiffin services require a whole-number quantity step.',
          );
        }
        const created = await tx.service.create({
          data: {
            tenantId,
            name: dto.name,
            unit: dto.unit,
            quantityStep: dto.quantityStep,
            baseRate: dto.baseRate,
            businessTypeId: type.id,
          },
          include: {
            businessType: {
              select: { id: true, code: true, name: true, enabled: true },
            },
          },
        });
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'Service',
            entityId: created.id,
            action: 'CATALOG_UPDATED',
          },
        });
        return created;
      },
      'A service with this name already exists.',
    );
  }
}

