import {
  Injectable,
  ConflictException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { financialSummary, TenantAccess, type Context } from '../../db';
import type {
  ContactDto,
  CreateCustomerDto,
  ListCustomerDto,
  PageDto,
} from '../dto';
import { OpeningService } from './opening.service';

export const pageArgs = ({ page, limit }: PageDto) => ({
  skip: (page - 1) * limit,
  take: limit,
});
export const phoneKey = (phone: string) =>
  phone.replace(/\D/g, '').replace(/^91(\d{10})$/, '$1');
const contactSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  address: true,
  area: true,
  notes: true,
  isActive: true,
  onVacation: true,
  archivedAt: true,
  unitRate: true,
  defaultQuantity: true,
  serviceStart: true,
  liveFrom: true,
  customerLink: { select: { status: true } },
} satisfies Prisma.CustomerSelect;

function contact(data: ContactDto, wholeUnits: boolean) {
  if (wholeUnits && !Number.isInteger(data.defaultQuantity))
    throw new BadRequestException('Use whole meals for the default quantity.');
  return {
    name: data.name,
    phone: data.phone,
    email: data.email ?? null,
    address: data.address?.trim() || null,
    area: data.area?.trim() || null,
    notes: data.notes?.trim() || null,
    unitRate: data.unitRate ?? null,
    defaultQuantity: data.defaultQuantity,
    isActive: data.status !== 'INACTIVE',
    onVacation: data.status === 'VACATION',
  };
}
async function isTiffin({ tx, tenant }: Context) {
  const business = await tx.businessType.findUniqueOrThrow({
    where: { id: tenant.primaryTypeId },
    select: { code: true },
  });
  return business.code === 'TIFFIN';
}

@Injectable()
export class CustomerService {
  constructor(
    private access: TenantAccess,
    private opening: OpeningService,
  ) {}
  async change<T>(
    actor: string,
    tenantId: string,
    run: (ctx: Context) => Promise<T>,
  ) {
    try {
      return await this.access.scoped(actor, tenantId, false, run, true);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2002')
          throw new ConflictException(
            'A matching phone, email, import key or account already exists. Check archived customers too.',
          );
        if (e.code === 'P2034')
          throw new ConflictException(
            'Another person changed this record. Refresh and try again.',
          );
      }
      throw e;
    }
  }
  async event(
    { tx, tenant }: Context,
    actorId: string,
    action: string,
    entityId: string,
  ) {
    await tx.auditLog.create({
      data: {
        tenantId: tenant.id,
        actorId,
        action,
        entityId,
        entityType: 'Customer',
      },
    });
  }
  list(actor: string, tenantId: string, query: ListCustomerDto) {
    return this.access.scoped(actor, tenantId, false, async ({ tx }) => {
      const { q, area, status, sort, page, limit } = query;
      const where: Prisma.CustomerWhereInput = {
        tenantId,
        archivedAt: status === 'ARCHIVED' ? { not: null } : null,
      };
      if (status === 'INACTIVE') where.isActive = false;
      if (status === 'ACTIVE' || status === 'VACATION') {
        where.isActive = true;
        where.onVacation = status === 'VACATION';
      }
      if (area) where.area = { equals: area, mode: 'insensitive' };
      if (q) {
        const match = {
          contains: q.replace(/[\\%_]/g, '\\$&'),
          mode: 'insensitive' as const,
        };
        where.OR = [
          { name: match },
          { email: match },
          { phone: match },
          { area: match },
          { address: match },
        ];
        if (/^[\d +()-]+$/.test(q) && phoneKey(q))
          where.OR.push({ phoneKey: { contains: phoneKey(q) } });
      }
      const first: Prisma.CustomerOrderByWithRelationInput = sort.startsWith(
        'NAME',
      )
        ? { name: sort === 'NAME_ASC' ? 'asc' : 'desc' }
        : { createdAt: sort === 'OLDEST' ? 'asc' : 'desc' };
      const total = await tx.customer.count({ where });
      const items = await tx.customer.findMany({
        where,
        orderBy: [first, { id: 'asc' }],
        ...pageArgs(query),
        select: contactSelect,
      });
      return { items, page, limit, total };
    });
  }
  get(actor: string, tenantId: string, id: string) {
    return this.access.scoped(actor, tenantId, false, async ({ tx }) => {
      const customer = await tx.customer.findFirst({
        where: { id, tenantId },
        select: {
          ...contactSelect,
          customerLink: {
            select: {
              status: true,
              user: { select: { name: true, email: true } },
            },
          },
          openingBalance: {
            select: { netAmount: true, priorBalance: true, liveFrom: true },
          },
          subscriptions: {
            where: { openingUsage: { isNot: null } },
            take: 1,
            orderBy: { originalStart: 'desc' },
            select: {
              agreedPrice: true,
              originalStart: true,
              originalEnd: true,
              openingUsage: {
                select: { totalUnits: true, consumedUnits: true },
              },
            },
          },
        },
      });
      if (!customer) throw new NotFoundException('Customer not found.');
      const { subscriptions, ...profile } = customer;
      const plan = subscriptions[0],
        usage = plan?.openingUsage;
      return {
        ...profile,
        openingPlan: usage
          ? {
              ...plan,
              remainingUnits: usage.totalUnits.minus(usage.consumedUnits),
            }
          : null,
        finance: await financialSummary(tx, tenantId, id),
      };
    });
  }
  create(actor: string, tenantId: string, body: CreateCustomerDto) {
    return this.change(actor, tenantId, async (ctx) => {
      if ((body.mode === 'EXISTING') !== !!body.opening)
        throw new BadRequestException(
          'Provide opening details for existing customers only.',
        );
      const whole = await isTiffin(ctx);
      const { id } = await ctx.tx.customer.create({
        data: {
          tenantId,
          ...contact(body, whole),
          serviceStart: new Date(body.opening?.joinedOn ?? ctx.today),
          liveFrom: new Date(ctx.today),
          externalKey: body.externalKey,
        },
        select: { id: true },
      });
      const opening = body.opening
        ? await this.opening.import(ctx, id, body.opening, whole)
        : null;
      await this.event(
        ctx,
        actor,
        opening ? 'CUSTOMER_IMPORTED' : 'CUSTOMER_ADDED',
        id,
      );
      return { id, opening };
    });
  }
  edit(actor: string, tenantId: string, id: string, body: ContactDto) {
    return this.change(actor, tenantId, async (ctx) => {
      const result = await ctx.tx.customer.updateMany({
        where: { tenantId, id, archivedAt: null },
        data: contact(body, await isTiffin(ctx)),
      });
      if (!result.count)
        throw new NotFoundException('Customer not found or archived.');
      await this.event(ctx, actor, 'CUSTOMER_UPDATED', id);
      return { id };
    });
  }
  archive(actor: string, tenantId: string, id: string, archive: boolean) {
    return this.change(actor, tenantId, async (ctx) => {
      const { tx } = ctx;
      const result = await tx.customer.updateMany({
        where: { id, tenantId, archivedAt: archive ? null : { not: null } },
        data: { archivedAt: archive ? new Date() : null },
      });
      if (!result.count)
        throw new NotFoundException('Customer not found in this status.');
      if (archive)
        await tx.customerLink.updateMany({
          where: {
            tenantId,
            customerId: id,
            status: { in: ['ACTIVE', 'PENDING'] },
          },
          data: { status: 'UNLINKED', respondedAt: new Date() },
        });
      await this.event(
        ctx,
        actor,
        archive ? 'CUSTOMER_ARCHIVED' : 'CUSTOMER_RESTORED',
        id,
      );
      return { id, archived: archive };
    });
  }
}
