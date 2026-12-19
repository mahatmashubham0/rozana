import { Injectable, NotFoundException } from '@nestjs/common';
import { TenantAccess } from '../db';
import type {
  DecisionDto,
  MonthDto,
  DisconnectDto,
  ComplaintDto,
  ReplyDto,
  RequestDto,
} from './dto';
import { TicketsService, ActivitiesService } from './services';
@Injectable()
export class CareService {
  constructor(
    private access: TenantAccess,
    private tickets: TicketsService,
    private activity: ActivitiesService,
  ) {}
  summary(a: string, t: string) {
    return this.access.customerScoped(a, t, (ctx) =>
      this.activity.summary(ctx, a),
    );
  }
  meals(a: string, t: string, d: MonthDto) {
    return this.access.customerScoped(a, t, (ctx) =>
      this.activity.meals(ctx, d.month),
    );
  }
  inbox(a: string, t: string) {
    return this.access.customerScoped(a, t, (ctx) =>
      this.tickets.list(ctx, a, ctx.customerId),
    );
  }
  complaint(a: string, t: string, d: ComplaintDto) {
    return this.access.customerScoped(
      a,
      t,
      (ctx) => this.tickets.complaint(ctx, a, d),
      true,
    );
  }
  request(a: string, t: string, d: RequestDto) {
    return this.access.customerScoped(
      a,
      t,
      (ctx) => this.tickets.request(ctx, a, d),
      true,
    );
  }
  reply(a: string, t: string, id: string, d: ReplyDto) {
    return this.access.customerScoped(
      a,
      t,
      async ({ tx, customerId }) => {
        const item = await tx.ticket.findFirst({
          where: { id, customerId, tenantId: t, status: { not: 'RESOLVED' } },
        });
        if (!item) throw new NotFoundException('Open ticket unavailable.');
        await this.tickets.add(tx, t, a, id, d);
        return { id };
      },
      true,
    );
  }
  read(a: string, t: string) {
    return this.access.customerScoped(
      a,
      t,
      ({ tx }) =>
        tx.notification.updateMany({
          where: { tenantId: t, userId: a, readAt: null },
          data: { readAt: new Date() },
        }),
      true,
    );
  }
  disconnect(a: string, t: string, d: DisconnectDto) {
    return this.access.customerScoped(
      a,
      t,
      async ({ tx, customerId }) => {
        if (!d.confirm) throw new NotFoundException();
        await this.tickets.audit(tx, t, a, 'CUSTOMER_DISCONNECTED', customerId);
        const result = await tx.customerLink.updateMany({
          where: { tenantId: t, userId: a, customerId, status: 'ACTIVE' },
          data: { status: 'UNLINKED', respondedAt: new Date() },
        });
        if (!result.count) throw new NotFoundException();
        return { status: 'UNLINKED' };
      },
      true,
    );
  }
  vendor(a: string, t: string) {
    return this.access.scoped(a, t, false, (ctx) => this.tickets.list(ctx, a));
  }
  decision(a: string, t: string, id: string, d: DecisionDto) {
    return this.access.scopedMutation(a, t, false, (ctx) =>
      this.tickets.decide(ctx, a, id, d),
    );
  }
}
