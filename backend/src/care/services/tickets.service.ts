import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { MealPreference, Prisma, Ticket } from '@prisma/client';
import sharp = require('sharp');
import { type Context, type CustomerContext } from '../../db';
import { SubscriptionsService, dateIso } from '../../subscriptions';
import type { ComplaintDto, DecisionDto, ReplyDto, RequestDto } from '../dto';
type Tx = Prisma.TransactionClient;
type Details = {
  target: string;
  price?: string;
  mealPreference?: MealPreference;
  customPreference?: string;
  address?: string;
};
async function attachment(value?: string) {
  if (!value) return null;
  if (
    /^https:\/\/[^\s]+$/.test(value) &&
    value.length <= 2000 &&
    URL.canParse(value)
  )
    return value;
  if (/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(value)) {
    try {
      const binary = Buffer.from(value.split(',')[1], 'base64');
      const image = sharp(binary, { limitInputPixels: 6000000 });
      if (
        !['png', 'jpeg', 'webp'].includes((await image.metadata()).format ?? '')
      )
        throw Error();
      return (
        'data:image/jpeg;base64,' +
        (
          await image
            .rotate()
            .resize({
              width: 800,
              height: 800,
              fit: 'inside',
              withoutEnlargement: true,
            })
            .jpeg({ quality: 78 })
            .toBuffer()
        ).toString('base64')
      );
    } catch {}
  }
  throw new BadRequestException(
    'Use a small image or a valid HTTPS attachment link.',
  );
}
@Injectable()
export class TicketsService {
  constructor(private subscriptions: SubscriptionsService) {}
  async audit(
    tx: Tx,
    tenantId: string,
    actorId: string,
    action: string,
    entityId: string,
  ) {
    await tx.auditLog.create({
      data: {
        tenantId,
        actorId,
        action,
        entityId,
        entityType: 'CustomerPortal',
      },
    });
  }
  async list(
    { tx, tenant }: Context | CustomerContext,
    actor: string,
    customerId?: string,
  ) {
    const tickets = await tx.ticket.findMany({
      where: { tenantId: tenant.id, customerId },
      orderBy: { updatedAt: 'desc' },
      include: { ticketMessages: { orderBy: { createdAt: 'asc' } } },
    });
    const names = new Map(
      customerId
        ? []
        : (
            await tx.customer.findMany({
              where: {
                tenantId: tenant.id,
                id: { in: tickets.map((x) => x.customerId) },
              },
              select: { id: true, name: true },
            })
          ).map((x) => [x.id, x.name] as const),
    );
    return tickets.map((x) => ({
      id: x.id,
      name: names.get(x.customerId),
      subject: x.subject,
      category: x.category,
      status: x.status,
      decision: x.decision,
      request: x.request,
      createdAt: x.createdAt,
      messages: x.ticketMessages.map((m) => ({
        id: m.id,
        mine: m.authorId === actor,
        body: m.body,
        attachment: m.attachmentUrl,
        createdAt: m.createdAt,
      })),
    }));
  }
  async add(
    tx: Tx,
    tenantId: string,
    authorId: string,
    ticketId: string,
    d: ReplyDto,
  ) {
    return tx.ticketMessage.create({
      data: {
        tenantId,
        ticketId,
        authorId,
        body: d.message,
        attachmentUrl: await attachment(d.attachment),
      },
    });
  }
  async open(
    ctx: CustomerContext,
    actor: string,
    category: string,
    subject: string,
    d: ReplyDto,
    request?: Details,
  ) {
    const {
      tx,
      tenant: { id: tenantId },
      customerId,
    } = ctx;
    const t = await tx.ticket.create({
      data: {
        tenantId,
        customerId,
        category,
        subject,
        message: d.message,
        request,
      },
    });
    await this.add(tx, tenantId, actor, t.id, d);
    await this.audit(tx, tenantId, actor, 'TICKET_CREATED', t.id);
    return { id: t.id };
  }
  async complaint(ctx: CustomerContext, actor: string, d: ComplaintDto) {
    let title = d.subject;
    if (d.occurrenceId) {
      const o = await ctx.tx.occurrence.findFirst({
        where: {
          id: d.occurrenceId,
          tenantId: ctx.tenant.id,
          revision: 0,
          item: { subscription: { customerId: ctx.customerId } },
          serviceDate: { lte: new Date(ctx.today) },
        },
        include: { item: { include: { slot: true } } },
      });
      if (!o) throw new NotFoundException('Delivery unavailable.');
      title = dateIso(o.serviceDate) + ' · ' + o.item.slot.name + ' · ' + title;
      d.message += '\nDelivery ' + o.id;
    }
    return this.open(ctx, actor, d.category, title, d);
  }
  async request(ctx: CustomerContext, actor: string, d: RequestDto) {
    const {
      tx,
      customerId,
      tenant: { id: tenantId },
    } = ctx;
    const pref = (
      await tx.user.findUniqueOrThrow({
        where: { id: actor },
        select: { customerPreferences: true },
      })
    ).customerPreferences as {
      mealPreference: MealPreference;
      customPreference?: string;
    } | null;
    let title: string = d.category;
    const details: Details = { target: d.target ?? customerId };
    if (d.category === 'ADDRESS') {
      if (!d.address?.trim())
        throw new BadRequestException('Choose a saved delivery address.');
      details.target = customerId;
      details.address = d.address;
      title = 'Change delivery address';
    } else {
      if (!d.target)
        throw new BadRequestException('Choose a plan or subscription.');
      if (d.category === 'ACTIVATE') {
        const plan = await tx.plan.findFirst({
          where: { id: d.target, tenantId, archivedAt: null },
        });
        if (!plan) throw new NotFoundException('Plan unavailable.');
        details.price = plan.price.toFixed(2);
        title = 'Activate ' + plan.name + ' · ' + details.price;
      } else {
        const s = await tx.subscription.findFirst({
          where: { id: d.target, tenantId, customerId },
          include: { plan: true },
        });
        if (!s) throw new NotFoundException('Subscription unavailable.');
        if (
          d.category !== 'RENEW' &&
          ['CANCELLED', 'EXPIRED'].includes(s.status)
        )
          throw new ConflictException('This term is closed.');
        title = d.category + ' · ' + (s.plan?.name || dateIso(s.originalStart));
        if (d.category === 'RENEW')
          details.price = (s.plan?.price ?? s.agreedPrice).toFixed(2);
      }
      if (d.category !== 'CANCEL' && pref) {
        details.mealPreference = pref.mealPreference;
        details.customPreference = pref.customPreference || undefined;
      }
      if (d.category === 'PREFERENCE' && !pref)
        throw new BadRequestException('Save meal preferences first.');
    }
    return this.open(
      ctx,
      actor,
      d.category,
      title,
      { message: d.reason || title },
      details,
    );
  }
  async approve(ctx: Context, actor: string, t: Ticket) {
    const {
        tx,
        tenant: { id: tenantId },
        today,
      } = ctx,
      { customerId } = t;
    const r = t.request as Details;
    const prefs = {
      mealPreference: r.mealPreference,
      customPreference: r.customPreference ?? null,
    };
    const active = await tx.customerLink.findFirst({
      where: { customerId, tenantId, status: 'ACTIVE' },
    });
    if (!active) throw new ConflictException('The customer has disconnected.');
    if (t.category === 'ADDRESS') {
      await tx.customer.updateMany({
        where: { tenantId, id: customerId, archivedAt: null },
        data: { address: r.address },
      });
      return;
    }
    if (t.category === 'ACTIVATE') {
      const plan = await tx.plan.findFirst({
        where: { id: r.target, tenantId, archivedAt: null },
      });
      if (!plan || plan.price.toFixed(2) !== r.price)
        throw new ConflictException(
          'Plan or price changed. Ask for a new request.',
        );
      await this.subscriptions.create(
        actor,
        tenantId,
        { customerId, planId: r.target, startDate: today, ...prefs },
        ctx,
      );
      return;
    }
    const s = await tx.subscription.findFirst({
      where: { tenantId, customerId, id: r.target },
      include: { plan: true },
    });
    if (!s) throw new NotFoundException();
    if (t.category === 'RENEW') {
      if ((s.plan?.price ?? s.agreedPrice).toFixed(2) !== r.price)
        throw new ConflictException('Price changed since request.');
      await this.subscriptions.renew(
        actor,
        tenantId,
        s.id,
        { operationKey: t.id, planId: s.planId, ...prefs },
        ctx,
      );
    } else if (t.category === 'CANCEL') {
      await this.subscriptions.cancel(
        actor,
        tenantId,
        s.id,
        { operationKey: t.id, reason: t.message },
        ctx,
      );
    } else if (t.category === 'PREFERENCE') {
      if (!r.mealPreference)
        throw new BadRequestException('Choose a preference.');
      await tx.subscription.update({ where: { id: s.id }, data: prefs });
    } else throw new BadRequestException();
  }
  async decide(ctx: Context, actor: string, id: string, d: DecisionDto) {
    const {
      tx,
      tenant: { id: tenantId },
    } = ctx;
    const t = await tx.ticket.findFirst({
      where: { id, tenantId, status: { not: 'RESOLVED' } },
    });
    if (!t) throw new NotFoundException('Open ticket unavailable.');
    const decision =
      d.status === 'APPROVED' || d.status === 'REJECTED' ? d.status : null;
    if (!!decision !== !!t.request && d.status !== 'IN_PROGRESS')
      throw new BadRequestException('Choose a compatible decision.');
    if (decision === 'APPROVED') await this.approve(ctx, actor, t);
    const message = await this.add(tx, tenantId, actor, id, d);
    const closed = d.status !== 'IN_PROGRESS';
    await tx.ticket.update({
      where: { id },
      data: {
        status: closed ? 'RESOLVED' : 'IN_PROGRESS',
        decision,
        resolvedAt: closed ? new Date() : null,
      },
    });
    await this.audit(tx, tenantId, actor, decision ?? d.status, id);
    const links = await tx.customerLink.findMany({
      where: { tenantId, customerId: t.customerId, status: 'ACTIVE' },
    });
    if (links.length)
      await tx.notification.createMany({
        data: links.map((x) => ({
          userId: x.userId,
          tenantId,
          eventKey: 'response:' + message.id,
          type: 'SUPPORT',
          title: 'Vendor response',
          message: t.subject + ' · ' + d.status,
        })),
      });
    return { id, status: d.status };
  }
}
