import { policy as creditPolicy, entitlement } from '../../plans';
import { CreditsService } from './credits.service';
import { terms, type Account } from './account.helper';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type SubscriptionState } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { type Context, TenantAccess, totals } from '../../db';
import { CatalogService } from '../../plans';
import type {
  CreateSubscriptionDto,
  ExtendSubscriptionDto,
  LifecycleDateDto,
  ListSubscriptionsDto,
  QueryOccurrencesDto,
  RenewSubscriptionDto,
  SubscriptionItemInputDto,
  UpdateSubscriptionScheduleDto,
  VendorSkipDto,
} from '../dto';
import {
  addDays,
  dateIso,
  diffDays,
  isoWeekday,
  maxDate,
  type PolicyShape,
} from './cutoff.helper';
import { OccurrencesService } from './occurrences.service';

type Tx = Prisma.TransactionClient;

const subInclude = {
  customer: {
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      area: true,
      isActive: true,
      onVacation: true,
      archivedAt: true,
      liveFrom: true,
    },
  },
  plan: {
    select: {
      id: true,
      name: true,
      cadence: true,
      price: true,
      archivedAt: true,
    },
  },
  openingUsage: {
    select: { totalUnits: true, consumedUnits: true },
  },
  renewal: {
    select: { id: true, status: true, originalStart: true },
  },
  renewedFrom: {
    select: { id: true, status: true, originalStart: true, effectiveEnd: true },
  },
  subscriptionItems: {
    orderBy: { slot: { startMinute: 'asc' as const } },
    include: {
      service: {
        select: {
          id: true,
          name: true,
          unit: true,
          businessType: { select: { code: true, name: true } },
        },
      },
      slot: { select: { id: true, name: true, startMinute: true } },
      schedules: {
        orderBy: { weekday: 'asc' as const },
        select: { weekday: true },
      },
    },
  },
} satisfies Prisma.SubscriptionInclude;

@Injectable()
export class SubscriptionsService {
  constructor(
    private access: TenantAccess,
    private catalog: CatalogService,
    private occurrences: OccurrencesService,
    private credits: CreditsService,
  ) {}

  async assertNoOverlap(
    tx: Tx,
    tenantId: string,
    customerId: string,
    excludeSubId: string | null,
    startStr: string,
    endStr: string | null,
    items: { serviceId: string; slotId: string; weekdays: number[] }[],
  ) {
    const others = await tx.subscription.findMany({
      where: {
        tenantId,
        customerId,
        status: { in: ['SCHEDULED', 'ACTIVE', 'PAUSED'] },
        id: excludeSubId ? { not: excludeSubId } : undefined,
      },
      select: {
        id: true,
        originalStart: true,
        creditTerms: true,
        originalEnd: true,
        effectiveEnd: true,
        subscriptionItems: {
          select: {
            serviceId: true,
            slotId: true,
            schedules: { select: { weekday: true } },
          },
        },
      },
    });

    const candEnd = endStr ?? '9999-12-31';
    for (const other of others) {
      const oStart = dateIso(other.originalStart);
      const oEnd = other.effectiveEnd
        ? dateIso(other.effectiveEnd)
        : other.originalEnd
          ? dateIso(other.originalEnd)
          : '9999-12-31';
      const grace =
        (other.creditTerms as { graceDays?: number } | null)?.graceDays ?? 0;
      const lastDay =
        grace && oEnd !== '9999-12-31' ? addDays(oEnd, grace) : oEnd;
      if (!(startStr <= lastDay && oStart <= candEnd)) continue;

      for (const item of items) {
        for (const existing of other.subscriptionItems) {
          if (
            existing.serviceId === item.serviceId &&
            existing.slotId === item.slotId
          ) {
            const clash = existing.schedules.some((s) =>
              item.weekdays.includes(s.weekday),
            );
            if (clash) {
              throw new ConflictException(
                'This customer already has an active or scheduled subscription for the same meal slot, weekday and date range.',
              );
            }
          }
        }
      }
    }
  }

  private async resolveItems(
    tx: Tx,
    tenantId: string,
    primaryTypeId: string,
    wholeUnits: boolean,
    inputs: SubscriptionItemInputDto[],
    defaultWeekdays: number[],
  ) {
    const seen = new Set<string>();
    const resolved: {
      serviceId: string;
      slotId: string;
      quantity: number;
      credits?: number;
      unitRate: number;
      weekdays: number[];
    }[] = [];

    for (const row of inputs) {
      const service = await this.catalog.resolveService(
        tx,
        tenantId,
        primaryTypeId,
        row.serviceId,
      );
      if (!new Prisma.Decimal(row.quantity).mod(service.quantityStep).eq(0))
        throw new BadRequestException(
          'Select a quantity matching the product step.',
        );
      if (wholeUnits && !Number.isInteger(row.quantity)) {
        throw new BadRequestException(
          'Meal quantities must be whole numbers for Tiffin subscriptions.',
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
          `Duplicate slot ${slot.name} in subscription items.`,
        );
      }
      seen.add(key);
      const weekdays = Array.from(
        new Set(row.weekdays ?? defaultWeekdays),
      ).sort((a, b) => a - b);
      if (!weekdays.length) {
        throw new BadRequestException(
          `Select at least one delivery weekday for ${slot.name}.`,
        );
      }
      resolved.push({
        serviceId: service.id,
        slotId: slot.id,
        quantity: row.quantity,
        credits: row.credits,
        unitRate: row.unitRate ?? Number(service.baseRate),
        weekdays,
      });
    }
    return resolved;
  }

  private async enrichSubscriptions<
    T extends Prisma.SubscriptionGetPayload<{ include: typeof subInclude }>,
  >(tx: Tx, tenantId: string, subs: T[], policy: PolicyShape, today: string) {
    if (!subs.length) return [];
    const ids = subs.map((s) => s.id);
    const [debits, deliveredSums] = await Promise.all([
      tx.delivery.groupBy({
        by: ['subscriptionId'],
        where: {
          occurrence: { revision: 0 },
          tenantId,
          subscriptionId: { in: ids },
        },
        _sum: { unitsDebited: true, actualQuantity: true },
        _count: true,
      }),
      tx.occurrence.groupBy({
        by: ['subscriptionId', 'status'],
        where: { revision: 0, tenantId, subscriptionId: { in: ids } },
        _count: true,
      }),
    ]);

    const creditTotals = await totals(tx, tenantId, ids);
    const debitMap = new Map(debits.map((d) => [d.subscriptionId, d]));
    const occCountMap = new Map<string, Record<string, number>>();
    for (const row of deliveredSums) {
      const entry = occCountMap.get(row.subscriptionId) ?? {};
      entry[row.status] = row._count;
      occCountMap.set(row.subscriptionId, entry);
    }

    return subs.map((sub) => {
      const d = debitMap.get(sub.id);
      const ledger = creditTotals.get(sub.id);
      const counts = occCountMap.get(sub.id) ?? {};
      const endDate = sub.effectiveEnd
        ? dateIso(sub.effectiveEnd)
        : sub.originalEnd
          ? dateIso(sub.originalEnd)
          : null;
      const effectiveStatus: SubscriptionState =
        endDate &&
        addDays(endDate, terms(sub)?.graceDays ?? 0) < today &&
        ['ACTIVE', 'PAUSED', 'SCHEDULED'].includes(sub.status)
          ? 'EXPIRED'
          : sub.status;
      const openingConsumed = sub.openingUsage
        ? Number(sub.openingUsage.consumedUnits)
        : 0;
      const liveDebited = Number(d?._sum.unitsDebited ?? 0);
      const liveDeliveredQty = Number(d?._sum.actualQuantity ?? 0);
      const totalMeals =
        sub.includedUnits !== null ? Number(sub.includedUnits) : null;
      let consumedMeals =
        sub.pricing === 'PREPAID_UNITS'
          ? openingConsumed + liveDebited
          : liveDeliveredQty;
      if (ledger?.consumed) consumedMeals = ledger.consumed / 1000;
      let remainingMeals =
        totalMeals !== null ? Math.max(0, totalMeals - consumedMeals) : null;
      if (sub.creditTerms) {
        if (!ledger?.granted) remainingMeals = 0;
        else if (
          ledger.consumed ||
          ledger.adjusted ||
          ledger.carried ||
          ledger.expired
        )
          remainingMeals = ledger.remaining / 1000;
      }
      const daysRemaining = endDate ? diffDays(endDate, today) : null;
      if (sub.creditTerms && ['EXPIRED', 'CANCELLED'].includes(effectiveStatus))
        remainingMeals = Math.min(0, remainingMeals ?? 0);
      const isExpired = effectiveStatus === 'EXPIRED';
      const isExpiring =
        effectiveStatus === 'ACTIVE' &&
        endDate !== null &&
        endDate >= today &&
        endDate < addDays(today, policy.expiryNoticeDays);

      return {
        ...sub,
        status: effectiveStatus,
        originalStart: dateIso(sub.originalStart),
        originalEnd: sub.originalEnd ? dateIso(sub.originalEnd) : null,
        effectiveEnd: endDate,
        pausedOn: sub.pausedOn ? dateIso(sub.pausedOn) : null,
        billedThroughAtOpening: sub.billedThroughAtOpening
          ? dateIso(sub.billedThroughAtOpening)
          : null,
        isMigrated: Boolean(
          sub.openingUsage || sub.sourceKey === 'crm-opening',
        ),
        hasSchedule: sub.subscriptionItems.length > 0,
        mealBalance: {
          totalMeals,
          openingConsumed,
          liveDebited,
          consumedMeals,
          remainingMeals,
          scheduledCount: counts.SCHEDULED ?? 0,
          skippedCount: counts.SKIPPED ?? 0,
          onLeaveCount: counts.ON_LEAVE ?? 0,
          deliveredCount: counts.DELIVERED ?? 0,
        },
        daysRemaining,
        isExpiring,
        isExpired,
        canRenew:
          ['ACTIVE', 'PAUSED', 'EXPIRED'].includes(effectiveStatus) &&
          !sub.renewal,
      };
    });
  }

  list(actor: string, tenantId: string, query: ListSubscriptionsDto) {
    return this.access.scoped(actor, tenantId, false, async ({ tx, today }) => {
      const policy = await this.occurrences.loadPolicy(tx, tenantId);
      const { status, customerId, slotId, q, page, limit } = query;
      const todayDate = new Date(today);
      const noticeEnd = new Date(addDays(today, policy.expiryNoticeDays));

      const where: Prisma.SubscriptionWhereInput = {
        tenantId,
        customerId,
        customer: { archivedAt: null },
      };
      if (slotId) {
        where.subscriptionItems = { some: { slotId } };
      }
      if (q) {
        const match = {
          contains: q.replace(/[\\%_]/g, '\\$&'),
          mode: 'insensitive' as const,
        };
        where.OR = [
          { customer: { name: match } },
          { customer: { phone: match } },
          { plan: { name: match } },
        ];
      }

      if (status === 'ACTIVE') {
        where.status = 'ACTIVE';
        where.OR = [...(where.OR ? [{ AND: [{ OR: where.OR }] }] : [])];
        where.AND = [
          {
            OR: [
              { effectiveEnd: { gte: todayDate } },
              { effectiveEnd: null, originalEnd: { gte: todayDate } },
              { effectiveEnd: null, originalEnd: null },
            ],
          },
        ];
      } else if (status === 'PAUSED') {
        where.status = 'PAUSED';
        where.AND = [
          {
            OR: [
              { effectiveEnd: { gte: todayDate } },
              { effectiveEnd: null, originalEnd: { gte: todayDate } },
              { effectiveEnd: null, originalEnd: null },
            ],
          },
        ];
      } else if (status === 'SCHEDULED') {
        where.status = 'SCHEDULED';
      } else if (status === 'CANCELLED') {
        where.status = 'CANCELLED';
      } else if (status === 'EXPIRING') {
        where.status = 'ACTIVE';
        where.AND = [
          {
            OR: [
              { effectiveEnd: { gte: todayDate, lt: noticeEnd } },
              {
                effectiveEnd: null,
                originalEnd: { gte: todayDate, lt: noticeEnd },
              },
            ],
          },
        ];
      } else if (status === 'EXPIRED') {
        where.AND = [
          {
            OR: [
              { status: 'EXPIRED' },
              {
                status: { in: ['ACTIVE', 'PAUSED', 'SCHEDULED'] },
                OR: [
                  { effectiveEnd: { lt: todayDate } },
                  { effectiveEnd: null, originalEnd: { lt: todayDate } },
                ],
              },
            ],
          },
        ];
      }

      const total = await tx.subscription.count({ where });
      const rows = await tx.subscription.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: subInclude,
      });
      const items = await this.enrichSubscriptions(
        tx,
        tenantId,
        rows,
        policy,
        today,
      );
      return { items, total, page, limit };
    });
  }

  forCustomer(actor: string, tenantId: string, customerId: string) {
    return this.access.scoped(actor, tenantId, false, async ({ tx, today }) => {
      const customer = await tx.customer.findFirst({
        where: { tenantId, id: customerId },
        select: { id: true },
      });
      if (!customer) throw new NotFoundException('Customer not found.');
      const policy = await this.occurrences.loadPolicy(tx, tenantId);
      const rows = await tx.subscription.findMany({
        where: { tenantId, customerId },
        orderBy: [{ originalStart: 'desc' }, { createdAt: 'desc' }],
        include: subInclude,
      });
      const items = await this.enrichSubscriptions(
        tx,
        tenantId,
        rows,
        policy,
        today,
      );
      return { items, total: items.length };
    });
  }

  get(actor: string, tenantId: string, id: string) {
    return this.access.scoped(actor, tenantId, false, async ({ tx, today }) => {
      const policy = await this.occurrences.loadPolicy(tx, tenantId);
      const row = await tx.subscription.findFirst({
        where: { tenantId, id },
        include: subInclude,
      });
      if (!row) throw new NotFoundException('Subscription not found.');
      const [enriched] = await this.enrichSubscriptions(
        tx,
        tenantId,
        [row],
        policy,
        today,
      );

      const horizon = addDays(today, 30);
      const [occurrences, events, leaves, quantityRequests] = await Promise.all(
        [
          tx.occurrence.findMany({
            where: {
              revision: 0,
              tenantId,
              subscriptionId: id,
              serviceDate: { gte: new Date(today), lte: new Date(horizon) },
            },
            orderBy: [
              { serviceDate: 'asc' },
              { item: { slot: { startMinute: 'asc' } } },
            ],
            include: {
              item: {
                include: {
                  slot: { select: { id: true, name: true, startMinute: true } },
                  service: { select: { id: true, name: true, unit: true } },
                },
              },
              delivery: {
                select: { id: true, deliveredAt: true, unitsDebited: true },
              },
              quantityRequests: {
                orderBy: { createdAt: 'desc' },
                take: 1,
              },
            },
          }),
          tx.subscriptionEvent.findMany({
            where: { tenantId, subscriptionId: id },
            orderBy: { createdAt: 'desc' },
            take: 30,
          }),
          tx.leaveRequest.findMany({
            where: { tenantId, subscriptionId: id },
            orderBy: { createdAt: 'desc' },
            include: { slot: { select: { id: true, name: true } } },
          }),
          tx.quantityRequest.findMany({
            where: { tenantId, occurrence: { subscriptionId: id } },
            orderBy: { createdAt: 'desc' },
            include: {
              occurrence: {
                select: {
                  serviceDate: true,
                  item: {
                    select: { slot: { select: { id: true, name: true } } },
                  },
                },
              },
            },
          }),
        ],
      );

      return {
        ...enriched,
        policy,
        occurrences: occurrences.map((o) => ({
          ...o,
          serviceDate: dateIso(o.serviceDate),
        })),
        events: events.map((e) => ({
          ...e,
          effectiveOn: dateIso(e.effectiveOn),
        })),
        leaveRequests: leaves.map((l) => ({
          ...l,
          startsOn: dateIso(l.startsOn),
          endsOn: dateIso(l.endsOn),
        })),
        quantityRequests: quantityRequests.map((q) => ({
          ...q,
          serviceDate: dateIso(q.occurrence.serviceDate),
          slot: q.occurrence.item.slot,
        })),
      };
    });
  }

  create(
    actor: string,
    tenantId: string,
    dto: CreateSubscriptionDto,
    ctx?: Context,
  ) {
    const run = async ({ tx, tenant, today }: Context) => {
      await this.occurrences.syncExpiredStatuses(tx, tenantId, today);
      const customer = await tx.customer.findFirst({
        where: { tenantId, id: dto.customerId, archivedAt: null },
        select: { id: true, liveFrom: true },
      });
      if (!customer)
        throw new NotFoundException('Customer not found or archived.');

      const businessType = await this.catalog.getBusinessType(
        tx,
        dto.businessTypeCode ?? 'TIFFIN',
      );
      const wholeUnits = businessType.code === 'TIFFIN';

      const plan = dto.planId
        ? await tx.plan.findFirst({
            where: { tenantId, id: dto.planId, archivedAt: null },
            include: {
              businessType: { select: { code: true, enabled: true } },
              planItems: true,
            },
          })
        : null;
      if (dto.planId && !plan) {
        throw new NotFoundException('Selected plan not found or archived.');
      }
      if (plan?.businessType && !plan.businessType.enabled) {
        throw new BadRequestException(
          'This plan uses a disabled service type.',
        );
      }

      if (plan?.businessType && businessType.code !== plan.businessType.code)
        throw new BadRequestException('Plan and product category must match.');
      const pricing = dto.pricing ?? plan?.pricing;
      const billingFrequency = dto.billingFrequency ?? plan?.billingFrequency;
      if (!pricing || !billingFrequency) {
        throw new BadRequestException(
          'Select a plan or specify pricing model and billing frequency.',
        );
      }
      const agreedPrice =
        dto.agreedPrice !== undefined
          ? dto.agreedPrice
          : plan
            ? Number(plan.price)
            : undefined;
      if (agreedPrice === undefined) {
        throw new BadRequestException('Provide an agreed price.');
      }

      let includedUnits =
        pricing === 'PREPAID_UNITS'
          ? (dto.includedUnits ??
            (plan?.includedUnits ? Number(plan.includedUnits) : null))
          : null;
      if (pricing === 'PREPAID_UNITS' && !includedUnits) {
        throw new BadRequestException(
          'Prepaid meal subscriptions require total included meals.',
        );
      }
      if (
        wholeUnits &&
        includedUnits !== null &&
        !Number.isInteger(includedUnits)
      ) {
        throw new BadRequestException(
          'Included meal credits must be whole numbers for Tiffin.',
        );
      }

      const liveFromStr = dateIso(customer.liveFrom);
      if (dto.startDate < liveFromStr) {
        throw new BadRequestException(
          `New subscriptions must start on or after the customer live date (${liveFromStr}).`,
        );
      }

      const validityDays = dto.validityDays ?? plan?.validityDays ?? null;
      let endDate = dto.endDate ?? null;
      if (!endDate && validityDays) {
        endDate = addDays(dto.startDate, validityDays - 1);
      }
      if (endDate && endDate < dto.startDate) {
        throw new BadRequestException('Expiry date cannot precede start date.');
      }
      if (pricing !== 'PER_DELIVERY' && !endDate) {
        throw new BadRequestException(
          'Provide an expiry date or validity days for prepaid or fixed-period subscriptions.',
        );
      }

      const defaultWeekdays = plan?.deliveryDays?.length
        ? plan.deliveryDays
        : [1, 2, 3, 4, 5, 6, 7];

      const rawItems: SubscriptionItemInputDto[] = dto.items?.length
        ? dto.items
        : plan?.planItems.length
          ? plan.planItems.map((pi) => ({
              serviceId: pi.serviceId,
              slotId: pi.slotId,
              quantity: Number(pi.quantity),
              credits: pi.credits?.toNumber(),
              unitRate: Number(pi.unitRate),
              weekdays: defaultWeekdays,
            }))
          : [];
      if (!rawItems.length) {
        throw new BadRequestException(
          'Select a plan or add at least one meal slot and schedule.',
        );
      }

      const items = await this.resolveItems(
        tx,
        tenantId,
        tenant.primaryTypeId,
        wholeUnits,
        rawItems,
        defaultWeekdays,
      );

      const rules =
        pricing === 'PREPAID_UNITS'
          ? creditPolicy(plan?.creditPolicy, items, wholeUnits, agreedPrice)
          : null;
      const service = await tx.service.findFirstOrThrow({
        where: { tenantId, id: items[0].serviceId },
      });
      if (
        plan?.businessTypeId &&
        service.businessTypeId !== plan.businessTypeId
      )
        throw new BadRequestException(
          'Choose a product in the same category as the plan.',
        );
      const creditTerms = rules
        ? {
            ...rules,
            serviceId: service.id,
            unit: service.unit,
            product: service.name,
            whole: wholeUnits,
            name: plan?.name ?? service.name,
          }
        : undefined;
      if (rules && plan?.automaticUnits && dto.includedUnits == null && endDate)
        includedUnits = entitlement(
          items,
          diffDays(endDate, dto.startDate) + 1,
          defaultWeekdays,
          dto.startDate,
        );
      const pending =
        rules &&
        agreedPrice > 0 &&
        (rules.approvePartial || rules.minimumPaise > 0);
      await this.assertNoOverlap(
        tx,
        tenantId,
        customer.id,
        null,
        dto.startDate,
        endDate,
        items,
      );

      const mealPreference =
        dto.mealPreference ?? plan?.mealPreference ?? 'VEG';
      const customPreference =
        mealPreference === 'CUSTOM'
          ? (dto.customPreference ?? plan?.customPreference)?.trim() || null
          : null;
      if (mealPreference === 'CUSTOM' && !customPreference) {
        throw new BadRequestException(
          'Provide a custom meal preference label.',
        );
      }

      const status: SubscriptionState =
        endDate && endDate < today
          ? 'EXPIRED'
          : dto.startDate > today || dto.activateImmediately === false
            ? 'SCHEDULED'
            : 'ACTIVE';

      const created = await tx.subscription.create({
        data: {
          tenantId,
          customerId: customer.id,
          planId: plan?.id ?? null,
          originalStart: new Date(dto.startDate),
          originalEnd: endDate ? new Date(endDate) : null,
          effectiveEnd: endDate ? new Date(endDate) : null,
          status: pending ? 'SCHEDULED' : status,
          creditTerms,
          pricing,
          billingFrequency,
          agreedPrice,
          includedUnits,
          mealPreference,
          customPreference,
          notes: dto.notes?.trim() || null,
          subscriptionItems: {
            create: items.map((item) => ({
              serviceId: item.serviceId,
              slotId: item.slotId,
              quantity: item.quantity,
              credits: item.credits,
              unitRate: item.unitRate,
              schedules: {
                create: item.weekdays.map((weekday) => ({
                  weekday,
                })),
              },
            })),
          },
        },
        select: { id: true },
      });

      if (creditTerms)
        await this.credits.open(tx, tenantId, created.id, today, actor);
      else
        await this.occurrences.syncSubscriptionWindow(
          tx,
          tenantId,
          created.id,
          today,
        );
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: actor,
          entityType: 'Subscription',
          entityId: created.id,
          action: 'SUBSCRIPTION_CREATED',
        },
      });
      const policy = await this.occurrences.loadPolicy(tx, tenantId);
      const full = await tx.subscription.findUniqueOrThrow({
        where: { tenantId_id: { tenantId, id: created.id } },
        include: subInclude,
      });
      return (
        await this.enrichSubscriptions(tx, tenantId, [full], policy, today)
      )[0];
    };
    return ctx
      ? run(ctx)
      : this.access.scopedMutation(actor, tenantId, false, run);
  }

  updateSchedule(
    actor: string,
    tenantId: string,
    id: string,
    dto: UpdateSubscriptionScheduleDto,
  ) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx, tenant, today }) => {
        const sub = await tx.subscription.findFirst({
          where: { tenantId, id },
          include: {
            customer: { select: { archivedAt: true } },
            subscriptionItems: {
              include: {
                _count: { select: { occurrences: true } },
              },
            },
          },
        });
        if (!sub || sub.customer.archivedAt)
          throw new NotFoundException('Subscription not found.');
        if (['CANCELLED', 'EXPIRED'].includes(sub.status)) {
          throw new BadRequestException(
            'Cannot edit delivery schedule of an expired or cancelled subscription.',
          );
        }

        const primaryType = await tx.businessType.findUniqueOrThrow({
          where: { id: tenant.primaryTypeId },
          select: { code: true },
        });
        const items = await this.resolveItems(
          tx,
          tenantId,
          tenant.primaryTypeId,
          primaryType.code === 'TIFFIN',
          dto.items,
          [1, 2, 3, 4, 5, 6, 7],
        );

        if (
          sub.creditTerms &&
          items.some((item) => item.serviceId !== terms(sub)!.serviceId)
        )
          throw new BadRequestException(
            'Changing product requires a new contract.',
          );
        const startStr = dateIso(sub.originalStart);
        const endStr = sub.effectiveEnd
          ? dateIso(sub.effectiveEnd)
          : sub.originalEnd
            ? dateIso(sub.originalEnd)
            : null;
        await this.assertNoOverlap(
          tx,
          tenantId,
          sub.customerId,
          id,
          startStr,
          endStr,
          items,
        );

        const existingMap = new Map(
          sub.subscriptionItems.map((i) => [i.serviceId + ':' + i.slotId, i]),
        );
        const desiredKeys = new Set(
          items.map((i) => i.serviceId + ':' + i.slotId),
        );

        // Remove unused items that have no historical occurrences; cancel future scheduled occurrences for removed items.
        for (const oldItem of sub.subscriptionItems) {
          const key = oldItem.serviceId + ':' + oldItem.slotId;
          if (!desiredKeys.has(key)) {
            await tx.schedule.deleteMany({
              where: { tenantId, itemId: oldItem.id },
            });
            await tx.occurrence.updateMany({
              where: {
                tenantId,
                itemId: oldItem.id,
                serviceDate: { gte: new Date(today) },
                status: 'SCHEDULED',
              },
              data: { status: 'CANCELLED' },
            });
          }
        }

        for (const item of items) {
          const key = item.serviceId + ':' + item.slotId;
          const existing = existingMap.get(key);
          if (existing) {
            await tx.subscriptionItem.update({
              where: { tenantId_id: { tenantId, id: existing.id } },
              data: sub.creditTerms
                ? { quantity: item.quantity }
                : {
                    quantity: item.quantity,
                    credits: item.credits,
                    unitRate: item.unitRate,
                  },
            });
            await tx.schedule.deleteMany({
              where: { tenantId, itemId: existing.id },
            });
            await tx.schedule.createMany({
              data: item.weekdays.map((weekday) => ({
                tenantId,
                itemId: existing.id,
                weekday,
              })),
            });
            const futureScheduled = await tx.occurrence.findMany({
              where: {
                revision: 0,
                tenantId,
                itemId: existing.id,
                serviceDate: { gte: new Date(today) },
                status: 'SCHEDULED',
                delivery: null,
              },
              select: { id: true, serviceDate: true },
            });
            const toCancel = futureScheduled
              .filter(
                (o) =>
                  !item.weekdays.includes(isoWeekday(dateIso(o.serviceDate))),
              )
              .map((o) => o.id);
            if (toCancel.length) {
              await tx.occurrence.updateMany({
                where: { tenantId, id: { in: toCancel } },
                data: { status: 'CANCELLED' },
              });
            }
          } else {
            await tx.subscriptionItem.create({
              data: {
                tenantId,
                subscriptionId: id,
                serviceId: item.serviceId,
                slotId: item.slotId,
                quantity: item.quantity,
                credits: item.credits,
                unitRate: item.unitRate,
                schedules: {
                  create: item.weekdays.map((weekday) => ({
                    weekday,
                  })),
                },
              },
            });
          }
        }

        await this.occurrences.syncSubscriptionWindow(tx, tenantId, id, today);
        const policy = await this.occurrences.loadPolicy(tx, tenantId);
        const full = await tx.subscription.findUniqueOrThrow({
          where: { tenantId_id: { tenantId, id } },
          include: subInclude,
        });
        return (
          await this.enrichSubscriptions(tx, tenantId, [full], policy, today)
        )[0];
      },
    );
  }

  activate(actor: string, tenantId: string, id: string) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx, today }) => {
        const sub = await tx.subscription.findFirst({
          where: { tenantId, id },
          include: { customer: { select: { archivedAt: true } } },
        });
        if (!sub || sub.customer.archivedAt)
          throw new NotFoundException('Subscription not found.');
        if (
          sub.creditTerms &&
          !(await tx.unitEntry.findFirst({
            where: { tenantId, subscriptionId: id, kind: 'GRANT' },
          }))
        )
          throw new BadRequestException(
            'Approve the subscription account first.',
          );
        if (sub.status !== 'SCHEDULED') {
          throw new BadRequestException(
            'Only scheduled subscriptions can be activated.',
          );
        }
        if (dateIso(sub.originalStart) > today) {
          throw new BadRequestException(
            `Subscription starts on ${dateIso(sub.originalStart)} and cannot be activated earlier.`,
          );
        }
        await tx.subscription.update({
          where: { tenantId_id: { tenantId, id } },
          data: { status: 'ACTIVE' },
        });
        await this.occurrences.syncSubscriptionWindow(tx, tenantId, id, today);
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'Subscription',
            entityId: id,
            action: 'SUBSCRIPTION_ACTIVATED',
          },
        });
        return { id, status: 'ACTIVE' };
      },
    );
  }

  pause(
    actor: string,
    tenantId: string,
    id: string,
    dto: LifecycleDateDto,
    customer = false,
  ) {
    const run = async ({
      tx,
      today,
      customerId,
    }: {
      tx: Tx;
      today: string;
      customerId?: string;
    }) => {
      const contract = await tx.subscription.findFirst({
        where: { tenantId, id, customerId },
      });
      if (!contract) throw new NotFoundException('Subscription not found.');
      if (customer && (!contract.creditTerms || !terms(contract)?.allowPause))
        throw new BadRequestException('Self-service pause is unavailable.');
      const key = dto.operationKey?.trim() || randomUUID();
      const existingEvent = await tx.subscriptionEvent.findUnique({
        where: { tenantId_operationKey: { tenantId, operationKey: key } },
      });
      if (existingEvent) {
        if (
          existingEvent.subscriptionId !== id ||
          existingEvent.action !== 'PAUSE'
        )
          throw new ConflictException('Operation key already used.');
        return { id, status: 'PAUSED', idempotent: true };
      }

      const sub = await tx.subscription.findFirst({
        where: { tenantId, id },
        select: {
          id: true,
          status: true,
          originalStart: true,
          effectiveEnd: true,
          originalEnd: true,
        },
      });
      if (!sub) throw new NotFoundException('Subscription not found.');
      if (sub.status !== 'ACTIVE') {
        throw new BadRequestException(
          'Only active subscriptions can be paused.',
        );
      }

      const effectiveOn = dto.effectiveOn ?? today;
      if (effectiveOn < today) {
        throw new BadRequestException('Pause date cannot be in the past.');
      }
      const endDate = sub.effectiveEnd ?? sub.originalEnd;
      if (endDate && effectiveOn > dateIso(endDate)) {
        throw new BadRequestException('Pause date cannot exceed expiry.');
      }

      await tx.subscription.update({
        where: { tenantId_id: { tenantId, id } },
        data: { status: 'PAUSED', pausedOn: new Date(effectiveOn) },
      });
      await tx.occurrence.updateMany({
        where: {
          tenantId,
          subscriptionId: id,
          serviceDate: { gte: new Date(effectiveOn) },
          status: 'SCHEDULED',
          delivery: null,
        },
        data: { status: 'ON_LEAVE' },
      });
      await tx.subscriptionEvent.create({
        data: {
          tenantId,
          subscriptionId: id,
          action: 'PAUSE',
          effectiveOn: new Date(effectiveOn),
          operationKey: key,
          reason: dto.reason?.trim() || null,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: actor,
          entityType: customer ? 'SubscriptionAccount' : 'Subscription',
          entityId: id,
          action: 'SUBSCRIPTION_PAUSED',
        },
      });
      await this.occurrences.reservations.sync(tx, tenantId, id, today, actor);
      return { id, status: 'PAUSED', pausedOn: effectiveOn };
    };
    return customer
      ? this.access.customerScoped(actor, tenantId, run, true)
      : this.access.scopedMutation(actor, tenantId, false, run);
  }

  resume(
    actor: string,
    tenantId: string,
    id: string,
    dto: LifecycleDateDto,
    customer = false,
  ) {
    const run = async ({
      tx,
      today,
      customerId,
    }: {
      tx: Tx;
      today: string;
      customerId?: string;
    }) => {
      const contract = await tx.subscription.findFirst({
        where: { tenantId, id, customerId },
      });
      if (!contract) throw new NotFoundException('Subscription not found.');
      if (customer && !contract.creditTerms)
        throw new BadRequestException('Self-service pause is unavailable.');
      const key = dto.operationKey?.trim() || randomUUID();
      const existingEvent = await tx.subscriptionEvent.findUnique({
        where: { tenantId_operationKey: { tenantId, operationKey: key } },
      });
      if (existingEvent) {
        if (
          existingEvent.subscriptionId !== id ||
          existingEvent.action !== 'RESUME'
        )
          throw new ConflictException('Operation key already used.');
        return { id, status: 'ACTIVE', idempotent: true };
      }

      const sub = await tx.subscription.findFirst({
        where: { tenantId, id },
        select: {
          id: true,
          status: true,
          effectiveEnd: true,
          originalEnd: true,
        },
      });
      if (!sub) throw new NotFoundException('Subscription not found.');
      if (sub.status !== 'PAUSED') {
        throw new BadRequestException(
          'Only paused subscriptions can be resumed.',
        );
      }
      const effectiveOn = dto.effectiveOn ?? today;
      if (effectiveOn < today) {
        throw new BadRequestException('Resume date cannot be in the past.');
      }
      const days = contract.pausedOn
        ? diffDays(effectiveOn, dateIso(contract.pausedOn))
        : 0;
      const extension =
        days > 0 && terms(contract)?.extendPause
          ? await this.occurrences.applyExpiryExtension(
              tx,
              tenantId,
              id,
              days,
              'pause:' + key,
              'Paused days',
              today,
              true,
              customer,
            )
          : null;
      const endDate = extension?.effectiveEnd
        ? new Date(extension.effectiveEnd)
        : (sub.effectiveEnd ?? sub.originalEnd);
      if (endDate && dateIso(endDate) < today) {
        throw new BadRequestException(
          'This subscription has already expired. Renew it instead.',
        );
      }

      await tx.subscription.update({
        where: { tenantId_id: { tenantId, id } },
        data: { status: 'ACTIVE', pausedOn: null },
      });

      const [leaves, holidays] = await Promise.all([
        tx.leaveRequest.findMany({
          where: {
            tenantId,
            subscriptionId: id,
            status: 'APPROVED',
            endsOn: { gte: new Date(effectiveOn) },
          },
          select: { startsOn: true, endsOn: true, slotId: true },
        }),
        tx.vendorHoliday.findMany({
          where: { tenantId, holidayDate: { gte: new Date(effectiveOn) } },
          select: { holidayDate: true, slotId: true },
        }),
      ]);

      const pausedOccurrences = await tx.occurrence.findMany({
        where: {
          revision: 0,
          tenantId,
          subscriptionId: id,
          serviceDate: { gte: new Date(effectiveOn) },
          status: 'ON_LEAVE',
        },
        select: {
          id: true,
          serviceDate: true,
          item: { select: { slotId: true } },
        },
      });
      const restoreIds = pausedOccurrences
        .filter((occ) => {
          const d = dateIso(occ.serviceDate);
          const hasLeave = leaves.some(
            (l) =>
              dateIso(l.startsOn) <= d &&
              dateIso(l.endsOn) >= d &&
              (l.slotId === null || l.slotId === occ.item.slotId),
          );
          const hasHoliday = holidays.some(
            (h) =>
              dateIso(h.holidayDate) === d &&
              (h.slotId === null || h.slotId === occ.item.slotId),
          );
          return !hasLeave && !hasHoliday;
        })
        .map((o) => o.id);
      if (restoreIds.length) {
        await tx.occurrence.updateMany({
          where: { tenantId, id: { in: restoreIds } },
          data: { status: 'SCHEDULED' },
        });
      }

      await this.occurrences.syncSubscriptionWindow(
        tx,
        tenantId,
        id,
        today,
        35,
        customer,
      );
      await tx.subscriptionEvent.create({
        data: {
          tenantId,
          subscriptionId: id,
          action: 'RESUME',
          effectiveOn: new Date(effectiveOn),
          operationKey: key,
          reason: dto.reason?.trim() || null,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: actor,
          entityType: customer ? 'SubscriptionAccount' : 'Subscription',
          entityId: id,
          action: 'SUBSCRIPTION_RESUMED',
        },
      });
      return { id, status: 'ACTIVE', resumedOn: effectiveOn };
    };
    return customer
      ? this.access.customerScoped(actor, tenantId, run, true)
      : this.access.scopedMutation(actor, tenantId, false, run);
  }

  cancel(
    actor: string,
    tenantId: string,
    id: string,
    dto: LifecycleDateDto,
    ctx?: Context,
  ) {
    const run = async ({ tx, today }: Context) => {
      const key = dto.operationKey?.trim() || randomUUID();
      const existingEvent = await tx.subscriptionEvent.findUnique({
        where: { tenantId_operationKey: { tenantId, operationKey: key } },
      });
      if (existingEvent) {
        if (
          existingEvent.subscriptionId !== id ||
          existingEvent.action !== 'CANCEL'
        )
          throw new ConflictException('Operation key already used.');
        return { id, status: 'CANCELLED', idempotent: true };
      }

      const sub = await tx.subscription.findFirst({
        where: { tenantId, id },
        select: { id: true, status: true },
      });
      if (!sub) throw new NotFoundException('Subscription not found.');
      if (['CANCELLED', 'EXPIRED'].includes(sub.status)) {
        throw new BadRequestException(
          'Subscription is already cancelled or expired.',
        );
      }

      const effectiveOn = dto.effectiveOn ?? today;
      if (effectiveOn < today) {
        throw new BadRequestException(
          'Cancellation date cannot be in the past.',
        );
      }

      await tx.subscription.update({
        where: { tenantId_id: { tenantId, id } },
        data: { status: 'CANCELLED', pausedOn: null },
      });
      await tx.occurrence.updateMany({
        where: {
          tenantId,
          subscriptionId: id,
          serviceDate: { gte: new Date(effectiveOn) },
          status: { in: ['SCHEDULED', 'ON_LEAVE'] },
          delivery: null,
        },
        data: { status: 'CANCELLED' },
      });
      await tx.subscriptionEvent.create({
        data: {
          tenantId,
          subscriptionId: id,
          action: 'CANCEL',
          effectiveOn: new Date(effectiveOn),
          operationKey: key,
          reason: dto.reason?.trim() || null,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: actor,
          entityType: 'Subscription',
          entityId: id,
          action: 'SUBSCRIPTION_CANCELLED',
        },
      });
      const cancelled = await tx.subscription.findFirstOrThrow({
        where: { id, tenantId },
      });
      if (cancelled.creditTerms)
        await this.credits.close(tx, cancelled as Account, today, actor, true);
      return { id, status: 'CANCELLED' };
    };
    return ctx
      ? run(ctx)
      : this.access.scopedMutation(actor, tenantId, false, run);
  }

  extend(
    actor: string,
    tenantId: string,
    id: string,
    dto: ExtendSubscriptionDto,
  ) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx, today }) => {
        const key = dto.operationKey?.trim() || randomUUID();
        const existingEvent = await tx.subscriptionEvent.findUnique({
          where: { tenantId_operationKey: { tenantId, operationKey: key } },
        });
        if (existingEvent) {
          if (
            existingEvent.subscriptionId !== id ||
            existingEvent.action !== 'EXTEND'
          )
            throw new ConflictException('Operation key already used.');
          return {
            id,
            effectiveEnd: dateIso(existingEvent.effectiveOn),
            idempotent: true,
          };
        }

        const sub = await tx.subscription.findFirst({
          where: { tenantId, id },
          select: {
            id: true,
            status: true,
            effectiveEnd: true,
            originalEnd: true,
          },
        });
        if (!sub) throw new NotFoundException('Subscription not found.');
        if (sub.status === 'CANCELLED') {
          throw new BadRequestException(
            'Cancelled subscriptions cannot be extended.',
          );
        }
        if (!sub.effectiveEnd && !sub.originalEnd) {
          throw new BadRequestException(
            'Open-ended subscriptions do not have an expiry date to extend.',
          );
        }

        const result = await this.occurrences.applyExpiryExtension(
          tx,
          tenantId,
          id,
          dto.days,
          key,
          dto.reason?.trim() || `Manual extension (+${dto.days} days)`,
          today,
          false,
        );
        if (
          result.effectiveEnd &&
          result.effectiveEnd >= today &&
          sub.status === 'EXPIRED'
        ) {
          await tx.subscription.update({
            where: { tenantId_id: { tenantId, id } },
            data: { status: 'ACTIVE' },
          });
        }
        await tx.auditLog.create({
          data: {
            tenantId,
            actorId: actor,
            entityType: 'Subscription',
            entityId: id,
            action: 'SUBSCRIPTION_EXTENDED',
          },
        });
        return { id, ...result };
      },
    );
  }

  renew(
    actor: string,
    tenantId: string,
    id: string,
    dto: RenewSubscriptionDto,
    ctx?: Context,
  ) {
    const run = async ({ tx, tenant, today }: Context) => {
      await this.occurrences.syncExpiredStatuses(tx, tenantId, today);
      const key = dto.operationKey?.trim() || randomUUID();
      const existingEvent = await tx.subscriptionEvent.findUnique({
        where: { tenantId_operationKey: { tenantId, operationKey: key } },
      });
      if (existingEvent) {
        if (
          existingEvent.subscriptionId !== id ||
          existingEvent.action !== 'RENEW'
        )
          throw new ConflictException('Operation key already used.');
        const renewed = await tx.subscription.findUnique({
          where: {
            tenantId_customerId_renewedFromId: {
              tenantId,
              customerId: (
                await tx.subscription.findUniqueOrThrow({
                  where: { tenantId_id: { tenantId, id } },
                  select: { customerId: true },
                })
              ).customerId,
              renewedFromId: id,
            },
          },
          include: subInclude,
        });
        const policy = await this.occurrences.loadPolicy(tx, tenantId);
        return renewed
          ? (
              await this.enrichSubscriptions(
                tx,
                tenantId,
                [renewed],
                policy,
                today,
              )
            )[0]
          : { id, idempotent: true };
      }

      const old = await tx.subscription.findFirst({
        where: { tenantId, id },
        include: {
          customer: {
            select: { id: true, liveFrom: true, archivedAt: true },
          },
          renewal: { select: { id: true } },
          plan: {
            include: {
              planItems: true,
            },
          },
          subscriptionItems: {
            include: { schedules: { select: { weekday: true } } },
          },
        },
      });
      if (!old || old.customer.archivedAt)
        throw new NotFoundException('Subscription not found.');
      if (old.renewal) {
        throw new ConflictException(
          'This subscription has already been renewed.',
        );
      }
      if (old.status === 'CANCELLED') {
        throw new BadRequestException(
          'Cancelled subscriptions cannot be renewed; assign a new subscription instead.',
        );
      }

      const plan =
        dto.planId === null
          ? null
          : dto.planId
            ? await tx.plan.findFirst({
                where: { tenantId, id: dto.planId, archivedAt: null },
                include: { planItems: true },
              })
            : old.plan && !old.plan.archivedAt
              ? old.plan
              : null;
      if (dto.planId && !plan) {
        throw new NotFoundException(
          'Selected renewal plan not found or archived.',
        );
      }

      const oldEnd = old.effectiveEnd ?? old.originalEnd;
      const defaultStart = maxDate(
        today,
        oldEnd
          ? addDays(dateIso(oldEnd), 1 + (terms(old)?.graceDays ?? 0))
          : today,
      );
      const startDate = dto.startDate ?? defaultStart;
      if (old.creditTerms && startDate < defaultStart)
        throw new BadRequestException(
          'Renew after the consumption grace period.',
        );
      if (startDate < maxDate(today, dateIso(old.customer.liveFrom))) {
        throw new BadRequestException(
          'Renewal start date must be today or later and on/after customer live date.',
        );
      }

      const oldDuration =
        old.originalEnd && old.originalStart
          ? diffDays(dateIso(old.originalEnd), dateIso(old.originalStart)) + 1
          : null;
      const validityDays =
        dto.validityDays ?? plan?.validityDays ?? oldDuration;
      let endDate = dto.endDate ?? null;
      if (!endDate && validityDays) {
        endDate = addDays(startDate, validityDays - 1);
      }
      if (endDate && endDate < startDate) {
        throw new BadRequestException('Expiry date cannot precede start date.');
      }

      const pricing = dto.pricing ?? plan?.pricing ?? old.pricing;
      if (old.creditTerms && pricing !== 'PREPAID_UNITS')
        throw new BadRequestException(
          'Renew this account with a prepaid plan. Use a separate subscription to change pricing model.',
        );
      const billingFrequency =
        dto.billingFrequency ?? plan?.billingFrequency ?? old.billingFrequency;
      const agreedPrice =
        dto.agreedPrice !== undefined
          ? dto.agreedPrice
          : plan
            ? Number(plan.price)
            : Number(old.agreedPrice);
      let includedUnits =
        pricing === 'PREPAID_UNITS'
          ? (dto.includedUnits ??
            (plan?.includedUnits
              ? Number(plan.includedUnits)
              : old.includedUnits
                ? Number(old.includedUnits)
                : null))
          : null;
      if (pricing === 'PREPAID_UNITS' && !includedUnits) {
        throw new BadRequestException(
          'Prepaid renewal requires included meal credits.',
        );
      }

      const primaryType = await tx.businessType.findUniqueOrThrow({
        where: { id: tenant.primaryTypeId },
        select: { code: true },
      });
      const wholeUnits =
        old.creditTerms && plan?.id === old.planId
          ? terms(old)!.whole
          : primaryType.code === 'TIFFIN';
      if (wholeUnits && includedUnits && !Number.isInteger(includedUnits)) {
        throw new BadRequestException(
          'Included meals must be whole numbers for Tiffin.',
        );
      }

      const defaultWeekdays = plan?.deliveryDays?.length
        ? plan.deliveryDays
        : [1, 2, 3, 4, 5, 6, 7];
      const rawItems: SubscriptionItemInputDto[] = dto.items?.length
        ? dto.items
        : old.subscriptionItems.length &&
            (!plan || (!dto.planId && !plan.automaticUnits))
          ? old.subscriptionItems.map((si) => ({
              serviceId: si.serviceId,
              slotId: si.slotId,
              quantity: Number(si.quantity),
              credits: si.credits?.toNumber(),
              unitRate: Number(si.unitRate),
              weekdays: si.schedules.map((s) => s.weekday),
            }))
          : plan?.planItems.length
            ? plan.planItems.map((pi) => ({
                serviceId: pi.serviceId,
                slotId: pi.slotId,
                quantity: Number(pi.quantity),
                credits: pi.credits?.toNumber(),
                unitRate: Number(pi.unitRate),
                weekdays: defaultWeekdays,
              }))
            : [];
      if (!rawItems.length) {
        throw new BadRequestException(
          'Provide meal slots and schedule for the renewed subscription.',
        );
      }

      const items = await this.resolveItems(
        tx,
        tenantId,
        tenant.primaryTypeId,
        wholeUnits,
        rawItems,
        defaultWeekdays,
      );

      const rules =
        pricing === 'PREPAID_UNITS'
          ? creditPolicy(plan?.creditPolicy, items, wholeUnits, agreedPrice)
          : null;
      const service = await tx.service.findFirstOrThrow({
        where: { tenantId, id: items[0].serviceId },
      });
      if (
        plan?.businessTypeId &&
        service.businessTypeId !== plan.businessTypeId
      )
        throw new BadRequestException(
          'Choose a product in the same category as the plan.',
        );
      const creditTerms = rules
        ? {
            ...rules,
            serviceId: service.id,
            unit: service.unit,
            product: service.name,
            whole: wholeUnits,
            name: plan?.name ?? service.name,
          }
        : undefined;
      if (rules && plan?.automaticUnits && dto.includedUnits == null && endDate)
        includedUnits = entitlement(
          items,
          diffDays(endDate, startDate) + 1,
          defaultWeekdays,
          startDate,
        );
      const pending =
        rules &&
        agreedPrice > 0 &&
        (rules.approvePartial || rules.minimumPaise > 0);
      await this.assertNoOverlap(
        tx,
        tenantId,
        old.customerId,
        null,
        startDate,
        endDate,
        items,
      );

      const mealPreference =
        dto.mealPreference ?? plan?.mealPreference ?? old.mealPreference;
      const customPreference =
        mealPreference === 'CUSTOM'
          ? (dto.customPreference ??
            plan?.customPreference ??
            old.customPreference)
          : null;

      const renewed = await tx.subscription.create({
        data: {
          tenantId,
          customerId: old.customerId,
          planId: plan?.id ?? old.planId,
          renewedFromId: old.id,
          originalStart: new Date(startDate),
          originalEnd: endDate ? new Date(endDate) : null,
          effectiveEnd: endDate ? new Date(endDate) : null,
          status: pending || startDate > today ? 'SCHEDULED' : 'ACTIVE',
          creditTerms,
          pricing,
          billingFrequency,
          agreedPrice,
          includedUnits,
          mealPreference,
          customPreference,
          subscriptionItems: {
            create: items.map((item) => ({
              serviceId: item.serviceId,
              slotId: item.slotId,
              quantity: item.quantity,
              credits: item.credits,
              unitRate: item.unitRate,
              schedules: {
                create: item.weekdays.map((weekday) => ({
                  weekday,
                })),
              },
            })),
          },
        },
        select: { id: true },
      });

      if (creditTerms)
        await this.credits.open(
          tx,
          tenantId,
          renewed.id,
          today,
          actor,
          old.creditTerms ? (old as unknown as Account) : undefined,
        );
      else
        await this.occurrences.syncSubscriptionWindow(
          tx,
          tenantId,
          renewed.id,
          today,
        );
      await tx.subscriptionEvent.create({
        data: {
          tenantId,
          subscriptionId: id,
          action: 'RENEW',
          effectiveOn: new Date(startDate),
          operationKey: key,
          reason: `Renewed into ${renewed.id}`,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: actor,
          entityType: 'Subscription',
          entityId: renewed.id,
          action: 'SUBSCRIPTION_RENEWED',
        },
      });
      const policy = await this.occurrences.loadPolicy(tx, tenantId);
      const full = await tx.subscription.findUniqueOrThrow({
        where: { tenantId_id: { tenantId, id: renewed.id } },
        include: subInclude,
      });
      return (
        await this.enrichSubscriptions(tx, tenantId, [full], policy, today)
      )[0];
    };
    return ctx
      ? run(ctx)
      : this.access.scopedMutation(actor, tenantId, false, run);
  }

  skip(actor: string, tenantId: string, id: string, dto: VendorSkipDto) {
    return this.access.scopedMutation(
      actor,
      tenantId,
      false,
      ({ tx, tenant, today }) =>
        this.occurrences.skipOccurrences(
          tx,
          tenant,
          id,
          dto,
          Boolean(dto.bypassCutoff),
          actor,
          today,
        ),
    );
  }

  getOccurrences(
    actor: string,
    tenantId: string,
    id: string,
    query: QueryOccurrencesDto,
  ) {
    return this.access.scoped(actor, tenantId, false, async ({ tx, today }) => {
      const exists = await tx.subscription.findFirst({
        where: { tenantId, id },
        select: { id: true },
      });
      if (!exists) throw new NotFoundException('Subscription not found.');
      const from = query.from ?? today;
      const to = query.to ?? addDays(from, 30);
      if (from > to || diffDays(to, from) > 92) {
        throw new BadRequestException('Choose a date range up to 93 days.');
      }
      const rows = await tx.occurrence.findMany({
        where: {
          revision: 0,
          tenantId,
          subscriptionId: id,
          serviceDate: { gte: new Date(from), lte: new Date(to) },
        },
        orderBy: [
          { serviceDate: 'asc' },
          { item: { slot: { startMinute: 'asc' } } },
        ],
        include: {
          item: {
            select: {
              slot: { select: { id: true, name: true, startMinute: true } },
              service: { select: { id: true, name: true, unit: true } },
            },
          },
          delivery: { select: { id: true, unitsDebited: true } },
          quantityRequests: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });
      return {
        from,
        to,
        items: rows.map((r) => ({ ...r, serviceDate: dateIso(r.serviceDate) })),
      };
    });
  }

  async syncExpired(actor: string, tenantId: string) {
    const { today, ids } = await this.access.scopedMutation(
      actor,
      tenantId,
      false,
      async ({ tx, today }) => {
        await this.occurrences.syncExpiredStatuses(tx, tenantId, today);
        const rows = await tx.subscription.findMany({
          where: {
            tenantId,
            creditTerms: { not: Prisma.DbNull },
            status: { in: ['ACTIVE', 'PAUSED', 'SCHEDULED'] },
          },
          select: { id: true },
          orderBy: [{ originalStart: 'asc' }, { id: 'asc' }],
        });
        return { today, ids: rows.map((r) => r.id) };
      },
    );
    // Bound transaction duration for large vendors. Each term and its renewal settle atomically.
    for (let start = 0; start < ids.length; start += 10) {
      const batch = ids.slice(start, start + 10);
      await this.access.scopedMutation(actor, tenantId, false, ({ tx }) =>
        this.credits.sync(tx, tenantId, today, actor, batch),
      );
    }
    return { syncedAt: today };
  }
}
