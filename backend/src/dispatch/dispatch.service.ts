import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { TenantAccess, type Context } from '../db';
import {
  dateIso,
  diffDays,
  isoWeekday,
  OccurrencesService,
  DeliveriesService,
  ReservationsService,
} from '../subscriptions';
import {
  base,
  charge,
  deadline,
  paise,
  type Account,
} from '../subscriptions/services/account.helper';
import type { Batch, Mark, RunQuery, RouteDto } from './dto';

export function shownStatus(status: string, date: string, today: string) {
  return status === 'SCHEDULED' && date <= today
    ? 'PENDING'
    : status === 'ON_LEAVE'
      ? 'SKIPPED'
      : status;
}
@Injectable()
export class DispatchService {
  constructor(
    private access: TenantAccess,
    private schedules: OccurrencesService,
    private deliveries: DeliveriesService,
    private holds: ReservationsService,
  ) {}
  async prepare(actor: string, tenantId: string, dto: RunQuery) {
    const { day, today, ids } = await this.access.scoped(
      actor,
      tenantId,
      false,
      async ({ tx, today }) => {
        const day = dto.date ?? today;
        if (Math.abs(diffDays(day, today)) > 366)
          throw new BadRequestException('Choose a date within one year.');
        const rows = await tx.subscription.findMany({
          where: {
            tenantId,
            status: { in: ['ACTIVE', 'SCHEDULED'] },
            originalStart: { lte: new Date(day) },
            customer: { archivedAt: null, isActive: true, onVacation: false },
            subscriptionItems: {
              some: { schedules: { some: { weekday: isoWeekday(day) } } },
            },
          },
          select: { id: true },
        });
        return { day, today, ids: rows.map((x) => x.id) };
      },
    );
    for (let i = 0; i < ids.length; i += 12)
      await this.access.scopedMutation(
        actor,
        tenantId,
        false,
        async ({ tx }) => {
          const subs = await tx.subscription.findMany({
            where: {
              tenantId,
              id: { in: ids.slice(i, i + 12) },
              status: { in: ['ACTIVE', 'SCHEDULED'] },
            },
          });
          for (const s of subs) {
            if (
              s.creditTerms
                ? deadline(s as Account) < today
                : s.effectiveEnd && dateIso(s.effectiveEnd) < today
            )
              continue;
            if (s.status === 'SCHEDULED' && dateIso(s.originalStart) <= today) {
              if (
                s.creditTerms &&
                !(await tx.unitEntry.findFirst({
                  where: { tenantId, subscriptionId: s.id, kind: 'GRANT' },
                }))
              )
                continue;
              await tx.subscription.update({
                where: { id: s.id },
                data: { status: 'ACTIVE' },
              });
            }
            await this.schedules.syncSubscriptionWindow(
              tx,
              tenantId,
              s.id,
              day,
              0,
              false,
              today,
            );
          }
        },
      );
    return { day };
  }
  list(actor: string, tenantId: string, dto: RunQuery) {
    return this.access.scoped(actor, tenantId, false, async ({ tx, today }) => {
      const day = dto.date ?? today;
      const rows = await tx.occurrence.findMany({
        where: {
          tenantId,
          revision: 0,
          serviceDate: new Date(day),
          item: {
            subscription: {
              customerId: dto.customerId,
              customer: {
                archivedAt: null,
                ...(dto.routeId
                  ? {
                      routeStops: {
                        some: {
                          routeId: dto.routeId,
                          removedAt: null,
                          route: { archivedAt: null },
                        },
                      },
                    }
                  : {}),
              },
            },
          },
        },
        include: {
          delivery: {
            select: {
              id: true,
              actualQuantity: true,
              notes: true,
              proofUrl: true,
            },
          },
          item: {
            include: {
              slot: true,
              service: true,
              subscription: {
                include: {
                  marketRequest:{select:{address:true,locality:{select:{name:true}}}},
                  customer: {
                    include: {
                      routeStops: {
                        where: { removedAt: null, route: { archivedAt: null } },
                        include: { route: true },
                        take: 1,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: [
          { item: { slot: { startMinute: 'asc' } } },
          { item: { subscription: { customer: { name: 'asc' } } } },
          { id: 'asc' },
        ],
      });
      const all = rows.flatMap((o) => {
        const s = o.item.subscription,
          c = s.customer,
          r = c.routeStops[0],
          policy = s.creditTerms as { requireOtp?: boolean } | null;
        if (
          o.status === 'SCHEDULED' &&
          (!c.isActive ||
            c.onVacation ||
            !['ACTIVE', 'SCHEDULED'].includes(s.status) ||
            (s.creditTerms
              ? deadline(s as unknown as Account) < today
              : s.effectiveEnd && dateIso(s.effectiveEnd) < today))
        )
          return [];
        if (
          dto.q &&
          ![c.name, c.phone, s.marketRequest?.address??c.address, s.marketRequest?.locality.name??c.area].some((v) =>
            v?.toLowerCase().includes(dto.q!.toLowerCase()),
          )
        )
          return [];
        return [
          {
            id: o.id,
            customerId: c.id,
            name: c.name,
            area: s.marketRequest?.locality.name || c.area || 'Unassigned',
            phone: c.phone,
            address: s.marketRequest?.address??c.address,
            slot: o.item.slot.name,
            unit: o.item.service.unit,
            quantity: o.plannedQuantity.toString(),
            status: shownStatus(o.status, day, today),
            route: r?.route.name,
            position: r?.position,
            delivery: o.delivery,
            notes: o.cancellationReason,
            otp: policy?.requireOtp,
            subscriptionId: s.id,
          },
        ];
      });
      const scoped = all.filter(
        (x) =>
          (!dto.area || x.area === dto.area) &&
          (!dto.slot || x.slot === dto.slot),
      );
      const items = scoped.filter(
        (x) => !dto.status || x.status === dto.status,
      );
      if (dto.sort !== 'slot')
        items.sort((a, b) =>
          dto.sort === 'route'
            ? (a.route ?? '~').localeCompare(b.route ?? '~') ||
              (a.position ?? 0) - (b.position ?? 0)
            : dto.sort === 'area'
              ? a.area.localeCompare(b.area)
              : a.name.localeCompare(b.name),
        );
      const stats = {
        scheduled: 0,
        pending: 0,
        completed: 0,
        failed: 0,
        prepare: 0,
        deliver: 0,
      };
      for (const x of scoped) {
        if (
          ['PENDING', 'SCHEDULED', 'DELIVERED', 'FAILED'].includes(x.status)
        ) {
          stats.scheduled++;
          stats.prepare += Number(x.quantity);
        }
        if (['PENDING', 'SCHEDULED'].includes(x.status)) {
          stats.deliver += Number(x.quantity);
          if (x.status === 'PENDING') stats.pending++;
        }
        if (x.status === 'FAILED') stats.failed++;
        if (x.status === 'DELIVERED') stats.completed++;
      }
      return {
        stats,
        day,
        today,
        areas: [...new Set(all.map((x) => x.area))].sort(),
        slots: [
          ...new Set([
            'Breakfast',
            'Lunch',
            'Dinner',
            ...all.map((x) => x.slot),
          ]),
        ],
        total: items.length,
        items: items.slice((dto.page - 1) * dto.limit, dto.page * dto.limit),
      };
    });
  }
  mark(actor: string, tenant: string, batch: Batch) {
    return this.access.scopedMutation(actor, tenant, false, async (ctx) => {
      const results = [];
      for (const dto of batch.items)
        results.push(await this.apply(ctx, actor, dto));
      return { results };
    });
  }
  private async apply(ctx: Context, actor: string, dto: Mark) {
    const {
        tx,
        tenant: { id: tenantId },
        today,
      } = ctx,
      id = dto.occurrenceId,
      operationKey = 'dispatch:' + dto.operationKey;
    const hash = createHash('sha256')
      .update(
        JSON.stringify({ ...dto, otp: undefined }, Object.keys(dto).sort()),
      )
      .digest('hex');
    const prior = await tx.auditLog.findFirst({
      where: { tenantId, operationKey },
    });
    if (prior) {
      if (
        (prior.details as { hash: string }).hash !== hash ||
        prior.actorId !== actor
      )
        throw new ConflictException('Operation key already in use.');
      return { id, replayed: true };
    }
    const o = await tx.occurrence.findFirst({
      where: { tenantId, id, revision: 0 },
      include: {
        item: { include: { subscription: true } },
        delivery: { include: { debit: true, charge: true } },
      },
    });
    if (!o)
      throw new NotFoundException(
        'This stop is unavailable. Refresh the schedule.',
      );
    const day = dateIso(o.serviceDate),
      s = o.item.subscription,
      d = o.delivery;
    if (day < today && !dto.confirmPast)
      throw new BadRequestException('Confirm the previous date.');
    const action = dto.status;
    if (action === 'DELIVERED' || action === 'FAILED') {
      await this.deliveries.post(
        ctx,
        actor,
        id,
        { ...dto, status: action, operationKey },
        true,
      );
    } else if (action === 'SKIPPED') {
      if (o.status !== 'SCHEDULED')
        throw new ConflictException('Only scheduled meals can be skipped.');
      await this.schedules.skipOccurrences(
        tx,
        ctx.tenant,
        s.id,
        { date: day, slotId: o.item.slotId, operationKey, reason: dto.reason },
        false,
        actor,
        today,
      );
    } else {
      if (!dto.reason?.trim())
        throw new BadRequestException('Provide a correction reason.');
      if (action === 'REVERSE') {
        if (!d || o.status !== 'DELIVERED')
          throw new ConflictException(
            'Only confirmed deliveries can be reversed.',
          );
        if (
          s.status === 'EXPIRED' ||
          s.status === 'CANCELLED' ||
          (s.creditTerms && today > deadline(s as Account))
        )
          throw new ConflictException(
            'This subscription is settled. Use an audited account adjustment.',
          );
        const revision = await tx.occurrence.count({
          where: { tenantId, itemId: o.itemId, serviceDate: o.serviceDate },
        });
        await tx.occurrence.update({
          where: { id },
          data: { revision: -revision },
        });
        await tx.occurrence.create({
          data: {
            tenantId,
            itemId: o.itemId,
            serviceDate: o.serviceDate,
            subscriptionId: s.id,
            plannedQuantity: o.plannedQuantity,
            status: 'CANCELLED',
            cancellationReason: dto.reason,
            rateSnapshot: d.unitRate,
          },
        });
        if (d.debit)
          await tx.unitEntry.create({
            data: {
              ...base(s as Account),
              kind: 'RESTORE',
              operationKey: 'restore:' + d.id,
              actorId: actor,
              reason: dto.reason,
              occurrenceId: id,
              serviceDate: o.serviceDate,
              units: d.debit.units.negated(),
              extraPaise: d.debit.extraPaise,
            },
          });
        if (d.charge)
          await charge(
            tx,
            s as Account,
            'reverse:' + d.id,
            'Reversal · ' + dto.reason,
            -paise(d.charge.amount),
            day,
          );
      } else {
        if (
          action === 'REOPEN'
            ? !['FAILED', 'CANCELLED'].includes(o.status) ||
              (o.status === 'CANCELLED' && !o.cancellationReason)
            : o.status !== 'SCHEDULED'
        )
          throw new ConflictException('Invalid transition.');
        await tx.occurrence.update({
          where: { id },
          data: {
            status: action === 'REOPEN' ? 'SCHEDULED' : 'CANCELLED',
            cancellationReason: action === 'REOPEN' ? null : dto.reason,
          },
        });
      }
      await this.holds.sync(tx, tenantId, s.id, today, actor);
    }
    await tx.auditLog.create({
      data: {
        tenantId,
        actorId: actor,
        entityType: 'Dispatch',
        entityId: id,
        operationKey,
        action,
        details: {
          hash,
          reason: dto.reason ?? null,
          quantity: dto.quantity ?? o.plannedQuantity.toNumber(),
          previous: o.status,
        },
      },
    });
    return { id, status: action };
  }
  history(actor: string, tenantId: string, id: string) {
    return this.access.scoped(actor, tenantId, false, async ({ tx }) => {
      const row = await tx.occurrence.findFirst({ where: { tenantId, id } });
      if (!row) throw new NotFoundException();
      const versions = await tx.occurrence.findMany({
        where: { tenantId, itemId: row.itemId, serviceDate: row.serviceDate },
        include: { delivery: true },
      });
      const events = await tx.auditLog.findMany({
        where: {
          tenantId,
          entityType: 'Dispatch',
          entityId: { in: versions.map((v) => v.id) },
        },
        orderBy: { createdAt: 'desc' },
      });
      return { versions, events };
    });
  }
  routes(actor: string, tenantId: string) {
    return this.access.scoped(actor, tenantId, false, async ({ tx }) => {
      const routes = await tx.route.findMany({
        where: { tenantId, archivedAt: null },
        orderBy: { name: 'asc' },
        include: {
          routeStops: {
            where: { removedAt: null },
            orderBy: { position: 'asc' },
            select: { customerId: true, position: true },
          },
        },
      });
      const customers = await tx.customer.findMany({
        where: { tenantId, archivedAt: null },
        orderBy: [{ area: 'asc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          area: true,
          address: true,
          phone: true,
        },
      });
      return { routes, customers };
    });
  }
  saveRoute(actor: string, tenantId: string, dto: RouteDto) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx }) => {
        const prev = dto.id
          ? await tx.route.findFirst({
              where: { tenantId, id: dto.id, archivedAt: null },
            })
          : null;
        if ((dto.id || dto.archive) && !prev)
          throw new NotFoundException('Route not found.');
        const ids = dto.archive ? [] : dto.customerIds;
        if (
          (await tx.customer.count({
            where: { tenantId, archivedAt: null, id: { in: ids } },
          })) !== ids.length
        )
          throw new BadRequestException('Invalid stop.');
        if (
          await tx.routeStop.count({
            where: {
              tenantId,
              removedAt: null,
              customerId: { in: ids },
              routeId: prev ? { not: prev.id } : undefined,
              route: { archivedAt: null },
            },
          })
        )
          throw new ConflictException(
            'Remove the customer from their current route first.',
          );
        const changes = {
          name: dto.name,
          area: dto.area || null,
          archivedAt: dto.archive ? new Date() : null,
        };
        const route = prev
          ? await tx.route.update({ where: { id: prev.id }, data: changes })
          : await tx.route.create({ data: { tenantId, ...changes } });
        const count = await tx.routeStop.count({
          where: { tenantId, routeId: route.id },
        });
        const old = await tx.routeStop.findMany({
          where: { tenantId, routeId: route.id, removedAt: null },
        });
        for (const [i, stop] of old.entries())
          await tx.routeStop.update({
            where: { id: stop.id },
            data: { removedAt: new Date(), position: 1000000 + count + i },
          });
        if (ids.length)
          await tx.routeStop.createMany({
            data: ids.map((customerId, i) => ({
              customerId,
              tenantId,
              position: i + 1,
              routeId: route.id,
            })),
          });
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityId: route.id,
            entityType: 'Route',
            action: dto.archive ? 'ARCHIVED' : 'SAVED',
            details: { ids },
          },
        });
        return route;
      },
    );
  }
}
