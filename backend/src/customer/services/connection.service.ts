import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { TenantAccess } from '../../db';
import type { ApproveDto, PageDto } from '../dto';
import { CustomerService, pageArgs, phoneKey } from './customer.service';

const applicant = {
  name: true,
  email: true,
  phone: true,
  customerAddress: true,
  customerCity: true,
} as const;
type Contact = { phone: string | null; email: string };
function contacts(
  user: Contact,
  previous: string | null,
): Prisma.CustomerWhereInput[] {
  const keys: Prisma.CustomerWhereInput[] = [
    { emailKey: user.email.toLowerCase() },
  ];
  if (previous) keys.push({ id: previous });
  if (user.phone) keys.push({ phoneKey: phoneKey(user.phone) });
  return keys;
}
const unavailable = () =>
  new NotFoundException('This request is no longer pending.');
@Injectable()
export class ConnectionService {
  constructor(
    private access: TenantAccess,
    private customers: CustomerService,
  ) { }
  pending(actor: string, tenantId: string, query: PageDto) {
    return this.access.scoped(actor, tenantId, false, async ({ tx }) => {
      const where = {
        tenantId,
        status: 'PENDING' as const,
        user: { disabledAt: null, customerReadyAt: { not: null } },
      };
      const total = await tx.customerLink.count({ where });
      const requests = await tx.customerLink.findMany({
        where,
        ...pageArgs(query),
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          updatedAt: true,
          customerId: true,
          user: { select: applicant },
        },
      });
      const terms: Prisma.CustomerWhereInput[] = requests.flatMap((r) =>
        contacts(r.user, r.customerId),
      );
      const matches = terms.length
        ? await tx.customer.findMany({
          where: { tenantId, OR: terms },
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
            phoneKey: true,
            emailKey: true,
            archivedAt: true,
            customerLink: { select: { id: true } },
          },
        })
        : [];
      const items = requests.map((r) => ({
        ...r,
        matches: matches
          .filter(
            (c) =>
              c.id === r.customerId ||
              c.emailKey === r.user.email.toLowerCase() ||
              (!!r.user.phone && c.phoneKey === phoneKey(r.user.phone)),
          )
          .map((c) => ({
            id: c.id,
            name: c.name,
            phone: c.phone,
            email: c.email,
            archived: !!c.archivedAt,
            linked: !!c.customerLink && c.customerLink.id !== r.id,
          })),
      }));
      return { total, items, page: query.page, limit: query.limit };
    });
  }
  approve(actor: string, tenantId: string, id: string, body: ApproveDto) {
    return this.customers.change(actor, tenantId, async (ctx) => {
      const { tx } = ctx;
      if (!!body.customerId === !!body.create)
        throw new BadRequestException(
          'Select a customer or explicitly create one.',
        );
      const request = await tx.customerLink.findFirst({
        where: {
          tenantId,
          id,
          status: 'PENDING',
          user: { disabledAt: null, customerReadyAt: { not: null } },
        },
        select: { customerId: true, user: { select: applicant } },
      });
      if (!request) throw unavailable();
      const { user } = request;
      const matches = await tx.customer.findMany({
        where: {
          tenantId,
          OR: contacts(user, request.customerId),
        },
        select: { id: true, archivedAt: true },
      });
      let customerId = body.customerId;
      if (body.create) {
        if (matches.length || request.customerId)
          throw new ConflictException(
            'Review the matching customer before approving.',
          );
        const day = new Date(ctx.today);
        const added = await tx.customer.create({
          data: {
            tenantId,
            name: user.name,
            phone: user.phone,
            email: user.email,
            address: [user.customerAddress, user.customerCity]
              .filter(Boolean)
              .join(', '),
            serviceStart: day,
            liveFrom: day,
          },
          select: { id: true },
        });
        customerId = added.id;
      } else if (
        matches.length !== 1 ||
        matches[0].id !== customerId ||
        matches[0].archivedAt
      )
        throw new ConflictException(
          'Confirm one matching unarchived customer. Check the phone and email for conflicts.',
        );
      if (!customerId) throw new BadRequestException();
      const result = await tx.customerLink.updateMany({
        where: { tenantId, id, status: 'PENDING' },
        data: { customerId, status: 'ACTIVE', respondedAt: new Date() },
      });
      if (!result.count) throw unavailable();
      await this.customers.event(ctx, actor, 'JOIN_APPROVED', customerId);
      return { customerId, status: 'ACTIVE' };
    });
  }
  reject(actor: string, tenantId: string, id: string) {
    return this.customers.change(actor, tenantId, async (ctx) => {
      const result = await ctx.tx.customerLink.updateMany({
        where: { tenantId, id, status: 'PENDING' },
        data: { status: 'REJECTED', respondedAt: new Date() },
      });
      if (!result.count) throw unavailable();
      await this.customers.event(ctx, actor, 'JOIN_REJECTED', id);
      return { status: 'REJECTED' };
    });
  }
}
