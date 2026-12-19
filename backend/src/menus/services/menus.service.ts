import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { MealPreference, Prisma } from '@prisma/client';
import { TenantAccess } from '../../db';
import { CatalogService, DEFAULT_SLOTS } from '../../plans';
import type {
  ApplyWeeklyMenuDto,
  MenuItemInputDto,
  QueryDailyMenuDto,
  SaveDailyMenuDto,
  SaveWeeklyMenuDto,
} from '../dto';

type Tx = Prisma.TransactionClient;

const DAY_MS = 86400000;

export function isoWeekday(dateStr: string): number {
  const day = new Date(dateStr + 'T00:00:00Z').getUTCDay();
  return day === 0 ? 7 : day;
}

function validateMenuItems(items: MenuItemInputDto[]) {
  return items.map((item, sortOrder) => {
    const preference = item.preference ?? 'VEG';
    const customLabel =
      preference === 'CUSTOM' ? item.customLabel?.trim() || null : null;
    if (preference === 'CUSTOM' && !customLabel) {
      throw new BadRequestException(
        `Provide a custom label for "${item.name}".`,
      );
    }
    return {
      name: item.name,
      description: item.description?.trim() || null,
      preference,
      customLabel,
      sortOrder,
    };
  });
}

@Injectable()
export class MenusService {
  constructor(
    private access: TenantAccess,
    private catalog: CatalogService,
  ) { }

  async readDailyMenu(
    tx: Tx,
    tenantId: string,
    date: string,
    preference?: MealPreference,
  ) {
    const weekday = isoWeekday(date);
    const [persistedSlots, dailyMenus, weeklyMenus] = await Promise.all([
      tx.serviceSlot.findMany({
        where: { tenantId },
        orderBy: { startMinute: 'asc' },
      }),
      tx.menu.findMany({
        where: { tenantId, serviceDate: new Date(date) },
        include: {
          menuItems: {
            where: preference ? { preference } : undefined,
            orderBy: { sortOrder: 'asc' },
          },
        },
      }),
      tx.weeklyMenu.findMany({
        where: { tenantId, weekday },
        include: {
          items: {
            where: preference ? { preference } : undefined,
            orderBy: { sortOrder: 'asc' },
          },
        },
      }),
    ]);

    const slots = persistedSlots.length
      ? persistedSlots
      : DEFAULT_SLOTS.map((s) => ({ id: null, ...s }));
    const dailyBySlot = new Map(dailyMenus.map((m) => [m.slotId, m]));
    const weeklyBySlot = new Map(weeklyMenus.map((m) => [m.slotId, m]));

    return {
      serviceDate: date,
      weekday,
      slots: slots.map((slot) => {
        const daily = slot.id ? dailyBySlot.get(slot.id) : undefined;
        if (daily) {
          return {
            slot,
            source: 'DAILY' as const,
            menuId: daily.id,
            name: daily.name,
            items: daily.menuItems,
          };
        }
        const weekly = slot.id ? weeklyBySlot.get(slot.id) : undefined;
        if (weekly) {
          return {
            slot,
            source: 'WEEKLY_TEMPLATE' as const,
            templateId: weekly.id,
            name: weekly.name,
            items: weekly.items,
          };
        }
        return {
          slot,
          source: 'NONE' as const,
          name: null,
          items: [],
        };
      }),
    };
  }

  async readWeeklyMenus(tx: Tx, tenantId: string) {
    const [persistedSlots, templates] = await Promise.all([
      tx.serviceSlot.findMany({
        where: { tenantId },
        orderBy: { startMinute: 'asc' },
      }),
      tx.weeklyMenu.findMany({
        where: { tenantId },
        orderBy: [{ weekday: 'asc' }, { slot: { startMinute: 'asc' } }],
        include: {
          slot: { select: { id: true, name: true, startMinute: true } },
          items: { orderBy: { sortOrder: 'asc' } },
        },
      }),
    ]);
    const slots = persistedSlots.length
      ? persistedSlots
      : DEFAULT_SLOTS.map((s) => ({ id: null, ...s }));
    return { slots, templates };
  }

  getDaily(actor: string, tenantId: string, query: QueryDailyMenuDto) {
    return this.access.scoped(actor, tenantId, false, ({ tx, today }) =>
      this.readDailyMenu(tx, tenantId, query.date ?? today, query.preference),
    );
  }

  saveDaily(actor: string, tenantId: string, dto: SaveDailyMenuDto) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx }) => {
        const slot = await this.catalog.resolveSlot(
          tx,
          tenantId,
          dto.slotId,
          dto.slotName,
        );
        const items = validateMenuItems(dto.items);
        const serviceDate = new Date(dto.serviceDate);
        const existing = await tx.menu.findUnique({
          where: {
            tenantId_slotId_serviceDate: {
              tenantId,
              slotId: slot.id,
              serviceDate,
            },
          },
          select: { id: true },
        });
        if (existing) {
          await tx.menuItem.deleteMany({
            where: { tenantId, menuId: existing.id },
          });
          const updated = await tx.menu.update({
            where: { tenantId_id: { tenantId, id: existing.id } },
            data: {
              name: dto.name,
              menuItems: {
                create: items,
              },
            },
            include: {
              slot: { select: { id: true, name: true, startMinute: true } },
              menuItems: { orderBy: { sortOrder: 'asc' } },
            },
          });
          await tx.auditLog.create({
            data: {
              tenantId,
              actorId: actor,
              entityType: 'Menu',
              entityId: updated.id,
              action: 'MENU_SAVED',
            },
          });
          return updated;
        }
        const created = await tx.menu.create({
          data: {
            tenantId,
            slotId: slot.id,
            serviceDate,
            name: dto.name,
            menuItems: {
              create: items,
            },
          },
          include: {
            slot: { select: { id: true, name: true, startMinute: true } },
            menuItems: { orderBy: { sortOrder: 'asc' } },
          },
        });
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'Menu',
            entityId: created.id,
            action: 'MENU_SAVED',
          },
        });
        return created;
      },
    );
  }

  deleteDaily(actor: string, tenantId: string, id: string) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx }) => {
        const menu = await tx.menu.findFirst({
          where: { tenantId, id },
          select: { id: true },
        });
        if (!menu) throw new NotFoundException('Daily menu not found.');
        await tx.menuItem.deleteMany({ where: { tenantId, menuId: id } });
        await tx.menu.delete({ where: { tenantId_id: { tenantId, id } } });
        return { id, deleted: true };
      },
    );
  }

  getWeekly(actor: string, tenantId: string) {
    return this.access.scoped(actor, tenantId, false, ({ tx }) =>
      this.readWeeklyMenus(tx, tenantId),
    );
  }

  saveWeekly(actor: string, tenantId: string, dto: SaveWeeklyMenuDto) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx }) => {
        const slot = await this.catalog.resolveSlot(
          tx,
          tenantId,
          dto.slotId,
          dto.slotName,
        );
        const items = validateMenuItems(dto.items);
        const existing = await tx.weeklyMenu.findUnique({
          where: {
            tenantId_slotId_weekday: {
              tenantId,
              slotId: slot.id,
              weekday: dto.weekday,
            },
          },
          select: { id: true },
        });
        const result = existing
          ? await (async () => {
            await tx.weeklyMenuItem.deleteMany({
              where: { tenantId, weeklyMenuId: existing.id },
            });
            return tx.weeklyMenu.update({
              where: { tenantId_id: { tenantId, id: existing.id } },
              data: {
                name: dto.name,
                items: {
                  create: items,
                },
              },
              include: {
                slot: { select: { id: true, name: true, startMinute: true } },
                items: { orderBy: { sortOrder: 'asc' } },
              },
            });
          })()
          : await tx.weeklyMenu.create({
            data: {
              tenantId,
              slotId: slot.id,
              weekday: dto.weekday,
              name: dto.name,
              items: {
                create: items,
              },
            },
            include: {
              slot: { select: { id: true, name: true, startMinute: true } },
              items: { orderBy: { sortOrder: 'asc' } },
            },
          });
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'Menu',
            entityId: result.id,
            action: 'WEEKLY_MENU_SAVED',
          },
        });
        return result;
      },
    );
  }

  applyWeekly(actor: string, tenantId: string, dto: ApplyWeeklyMenuDto) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx }) => {
        const start = Date.parse(dto.fromDate);
        const end = Date.parse(dto.toDate);
        if (start > end || end - start > 30 * DAY_MS) {
          throw new BadRequestException('Choose a date range up to 31 days.');
        }
        const templates = await tx.weeklyMenu.findMany({
          where: { tenantId },
          include: { items: { orderBy: { sortOrder: 'asc' } } },
        });
        const byDay = new Map<number, typeof templates>();
        for (const t of templates) {
          const list = byDay.get(t.weekday) ?? [];
          list.push(t);
          byDay.set(t.weekday, list);
        }
        let applied = 0;
        for (let ts = start; ts <= end; ts += DAY_MS) {
          const dateStr = new Date(ts).toISOString().slice(0, 10);
          const weekday = isoWeekday(dateStr);
          const dayTemplates = byDay.get(weekday) ?? [];
          for (const tmpl of dayTemplates) {
            const serviceDate = new Date(dateStr);
            const existing = await tx.menu.findUnique({
              where: {
                tenantId_slotId_serviceDate: {
                  tenantId,
                  slotId: tmpl.slotId,
                  serviceDate,
                },
              },
              select: { id: true },
            });
            if (existing && !dto.overwrite) continue;
            const itemRows = tmpl.items.map((item) => ({
              name: item.name,
              description: item.description,
              preference: item.preference,
              customLabel: item.customLabel,
              sortOrder: item.sortOrder,
            }));
            if (existing) {
              await tx.menuItem.deleteMany({
                where: { tenantId, menuId: existing.id },
              });
              await tx.menu.update({
                where: { tenantId_id: { tenantId, id: existing.id } },
                data: {
                  name: tmpl.name,
                  menuItems: { create: itemRows },
                },
              });
            } else {
              await tx.menu.create({
                data: {
                  tenantId,
                  slotId: tmpl.slotId,
                  serviceDate,
                  name: tmpl.name,
                  menuItems: { create: itemRows },
                },
              });
            }
            applied++;
          }
        }
        if (applied > 0) {
          await tx.auditLog.create({
            data: {
              tenantId,
              actorId: actor,
              entityType: 'Menu',
              entityId: tenantId,
              action: 'MENU_SAVED',
            },
          });
        }
        return { applied };
      },
    );
  }
}

