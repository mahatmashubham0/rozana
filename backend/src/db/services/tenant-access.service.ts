import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma, type Tenant } from '@prisma/client';
import { Database } from './database.service';
type Tx = Prisma.TransactionClient;
export type Context = {
  tx: Tx;
  tenant: Tenant;
  role: 'OWNER' | 'MANAGER';
  today: string;
};
export type TenantSummary = {
  id: string;
  businessName: string;
  timezone: string;
  currency: string;
  upiId: string | null;
};
export type CustomerContext = {
  tx: Tx;
  tenant: TenantSummary;
  customerId: string;
  today: string;
};
export function localToday(timeZone: string, at = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

@Injectable()
export class TenantAccess {
  constructor(private db: Database) {}
  today = localToday;
  scoped<T>(
    actor: string,
    id: string,
    ownerOnly: boolean,
    callback: (ctx: Context) => Promise<T>,
    serializable = false,
  ) {
    return this.db.scoped(
      actor,
      async (tx) => {
        const member = await tx.membership.findFirst({
          where: { tenantId: id, userId: actor, deactivatedAt: null },
          select: { role: true },
        });
        const role = member?.role;
        if (role !== 'OWNER' && (ownerOnly || role !== 'MANAGER'))
          throw new ForbiddenException(
            'This action is unavailable for your role.',
          );
        const tenant = await tx.tenant.findFirst({
          where: { id, archivedAt: null },
        });
        if (!tenant) throw new ForbiddenException();
        const today = this.today(tenant.timezone);
        return callback({ tx, tenant, role, today });
      },
      id,
      serializable,
    );
  }
  async scopedMutation<T>(
    actor: string,
    id: string,
    ownerOnly: boolean,
    callback: (ctx: Context) => Promise<T>,
    duplicateMessage = 'A matching record already exists.',
  ) {
    try {
      return await this.scoped(actor, id, ownerOnly, callback, true);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2002') throw new ConflictException(duplicateMessage);
        if (e.code === 'P2034')
          throw new ConflictException(
            'Another person changed this record. Refresh and try again.',
          );
      }
      throw e;
    }
  }
  async customerScoped<T>(
    actor: string,
    tenantId: string,
    callback: (ctx: CustomerContext) => Promise<T>,
    serializable = false,
  ) {
    try {
      return await this.db.scoped(
        actor,
        async (tx) => {
          const [tenant] = await tx.$queryRaw<TenantSummary[]>`
            SELECT id, "businessName", timezone, currency, "upiId"
            FROM public.customer_tenant_summary()
          `;
          if (!tenant)
            throw new ForbiddenException(
              'Active connection to this vendor is required.',
            );
          const link = await tx.customerLink.findFirst({
            where: { tenantId, userId: actor, status: 'ACTIVE' },
            select: { customerId: true },
          });
          if (!link?.customerId)
            throw new ForbiddenException(
              'Active connection to this vendor is required.',
            );
          const today = this.today(tenant.timezone);
          return callback({
            tx,
            tenant,
            customerId: link.customerId,
            today,
          });
        },
        tenantId,
        serializable,
      );
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2002')
          throw new ConflictException('A matching request already exists.');
        if (e.code === 'P2034')
          throw new ConflictException(
            'Another person changed this record. Refresh and try again.',
          );
      }
      throw e;
    }
  }
}
