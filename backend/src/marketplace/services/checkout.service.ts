import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Database, TenantAccess, localToday } from '../../db';
import { SubscriptionsService } from '../../subscriptions';
import { live } from './discovery.service';
import { SubscribeDto } from '../dto';
type Tx = Prisma.TransactionClient;

@Injectable()
export class CheckoutService {
  constructor(
    private db: Database,
    private access: TenantAccess,
    private subscriptions: SubscriptionsService,
  ) {}
  private async customer(actor: string) {
    const customer = await this.db.user.findFirst({
      where: { id: actor, disabledAt: null, customerReadyAt: { not: null } },
      select: {
        name: true,
        customerAddress: true,
        customerCity: true,
        customerPreferences: true,
      },
    });
    if (!customer)
      throw new ForbiddenException('Complete your customer profile first.');
    return customer;
  }
  private async store(slug: string) {
    const store = await this.db.publicStore.findFirst({
      where: { ...live, slug },
      select: { storeKey: true },
    });
    if (!store) throw new NotFoundException('This store is unavailable.');
    return store.storeKey;
  }
  async favorites(actor: string) {
    await this.customer(actor);
    return this.db.scoped(actor, async (tx) => {
      const saved = await tx.storeFavorite.findMany({
        where: { userId: actor },
        orderBy: { createdAt: 'desc' },
        select: { tenantId: true },
      });
      const shops = await tx.publicStore.findMany({
        where: { ...live, storeKey: { in: saved.map((s) => s.tenantId) } },
        select: { slug: true, storeKey: true },
      });
      const map = new Map(shops.map((s) => [s.storeKey, s.slug]));
      return saved.map((s) => map.get(s.tenantId)).filter(Boolean);
    });
  }
  async save(actor: string, slug: string, keep: boolean) {
    await this.customer(actor);
    const tenantId = await this.store(slug);
    return this.db.scoped(actor, async (tx) => {
      const key = { tenantId, userId: actor };
      if (keep)
        await tx.storeFavorite.createMany({
          data: [key],
          skipDuplicates: true,
        });
      else await tx.storeFavorite.deleteMany({ where: key });
      return { saved: keep };
    });
  }
  async context(actor: string, slug: string) {
    const c = await this.customer(actor),
      tenantId = await this.store(slug);
    const prefs = c.customerPreferences as { addresses?: string[] } | null;
    return this.db.scoped(
      actor,
      async (tx) => {
        const link = await tx.customerLink.findUnique({
          where: { tenantId_userId: { tenantId, userId: actor } },
          select: { status: true },
        });
        return {
          status: link?.status ?? null,
          addresses: [
            ...new Set(
              [
                [c.customerAddress, c.customerCity].filter(Boolean).join(', '),
                ...(prefs?.addresses || []),
              ].filter(Boolean),
            ),
          ],
        };
      },
      tenantId,
    );
  }
  async submit(actor: string, slug: string, b?: SubscribeDto) {
    await this.customer(actor);
    const tenantId = await this.store(slug);
    try {
      return await this.db.scoped(
        actor,
        async (tx) => {
          const store = await tx.publicStore.findFirst({
            where: { ...live, slug, storeKey: tenantId, accepting: true },
          });
          if (!store)
            throw new ConflictException(
              'This kitchen is not accepting requests.',
            );
          const key = { tenantId, userId: actor };
          const link = await tx.customerLink.findUnique({
            where: { tenantId_userId: key },
          });
          if (link && ['PENDING', 'ACTIVE'].includes(link.status)) {
            if (!b)
              throw new ConflictException(
                'You are already connected or awaiting approval.',
              );
          } else if (link) {
            await tx.customerLink.update({
              where: { tenantId_userId: key },
              data: { status: 'PENDING', respondedAt: null },
            });
          } else
            await tx.customerLink.create({ data: key, select: { id: true } });
          if (!b) return { status: 'PENDING' };
          const start = new Date(b.startDate),
            today = localToday('Asia/Kolkata');
          if (b.startDate < today || +start > +new Date(today) + 365 * 86400000)
            throw new BadRequestException('Choose a date in the next year.');
          const offer = await this.verify(
            tx,
            tenantId,
            b.planId,
            b.city,
            b.area,
            b.weekdays,
            b.payment,
            store,
            b.price,
            b.revision,
          );
          const area = await tx.locality.findFirstOrThrow({
            where: { slug: b.area, city: { slug: b.city } },
            select: { id: true, name: true, city: { select: { name: true } } },
          });
          const row = await tx.marketRequest.create({
            data: {
              ...key,
              planId: b.planId,
              localityId: area.id,
              weekdays: b.weekdays,
              startDate: start,
              payment: b.payment,
              address: b.address,
              price: offer.price,
              planName: offer.name,
              vendorName: store.name,
              currency: store.currency,
              revision: store.revision,
            },
            select: { id: true, status: true },
          });
          return row;
        },
        tenantId,
        true,
      );
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2034'].includes(e.code)
      )
        throw new ConflictException(
          'This request is pending or was just updated. Check My plans.',
        );
      throw e;
    }
  }
  private async verify(
    tx: Tx,
    tenantId: string,
    planId: string,
    city: string,
    area: string,
    days: number[],
    method: string,
    store: { revision: Date; paymentOptions: string[] },
    price: string,
    version: string,
  ) {
    const plan = await tx.publicOffer.findFirst({
      where: { storeKey: tenantId, offerKey: planId },
    });
    if (
      !plan ||
      !plan.price.equals(price) ||
      store.revision.toISOString() !== version
    )
      throw new ConflictException(
        'The plan or terms changed. Review the current offer before continuing.',
      );
    if (
      !store.paymentOptions.includes(method) ||
      days.some((d) => !plan.deliveryDays.includes(d))
    )
      throw new BadRequestException(
        'Choose a supported payment method and schedule.',
      );
    const zone = await tx.publicArea.findFirst({
      where: { storeKey: tenantId, city, area },
    });
    if (!zone)
      throw new BadRequestException(
        'Address area is outside delivery coverage.',
      );
    return plan;
  }
  async outcomes(actor: string, tenantId: string) {
    await this.customer(actor);
    return this.db.scoped(
      actor,
      async (tx) => {
        const link = await tx.customerLink.findUnique({
          where: { tenantId_userId: { tenantId, userId: actor } },
          select: { customerId: true, status: true },
        });
        if (link?.status !== 'ACTIVE' || !link.customerId)
          throw new ForbiddenException('Active customer connection required.');
        const where = { tenantId, customerId: link.customerId };
        // Customer-only reconciliation. The frontend never forwards these keys or timestamps to vendors or advertising providers.
        const select = { id: true, createdAt: true };
        const [subscriptions, payments] = await Promise.all([
          tx.subscription.findMany({
            where: {
              ...where,
              status: 'ACTIVE',
              marketRequest: { userId: actor, status: 'APPROVED' },
            },
            select,
            orderBy: { createdAt: 'desc' },
            take: 50,
          }),
          tx.payment.findMany({
            where,
            select,
            orderBy: { createdAt: 'desc' },
            take: 50,
          }),
        ]);
        return { subscriptions, payments };
      },
      tenantId,
    );
  }
  async mine(actor: string) {
    await this.customer(actor);
    return this.db.scoped(actor, (tx) =>
      tx.marketRequest.findMany({
        where: { userId: actor },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          planName: true,
          vendorName: true,
          status: true,
          startDate: true,
          weekdays: true,
          price: true,
          currency: true,
          payment: true,
          address: true,
        },
      }),
    );
  }
  inbox(actor: string, tenantId: string) {
    return this.access.scoped(actor, tenantId, false, ({ tx }) =>
      tx.marketRequest.findMany({
        where: { tenantId, status: 'PENDING' },
        orderBy: { createdAt: 'asc' },
        take: 100,
        select: {
          id: true,
          planName: true,
          startDate: true,
          weekdays: true,
          address: true,
          locality: {
            select: { name: true, city: { select: { name: true } } },
          },
          payment: true,
          price: true,
          currency: true,
          link: { select: { status: true, user: { select: { name: true } } } },
        },
      }),
    );
  }
  decide(actor: string, tenantId: string, id: string, approve: boolean) {
    return this.access.scopedMutation(actor, tenantId, false, async (ctx) => {
      const { tx } = ctx;
      const where = { tenantId, id, status: 'PENDING' as const };
      const r = await tx.marketRequest.findFirst({
        where,
        include: { link: true, locality: { include: { city: true } } },
      });
      if (!r) throw new NotFoundException('This request is no longer pending.');
      if (!approve) {
        await tx.marketRequest.updateMany({
          where,
          data: { status: 'REJECTED', decidedAt: new Date() },
        });
        return { status: 'REJECTED' };
      }
      if (r.link.status !== 'ACTIVE' || !r.link.customerId)
        throw new ConflictException(
          'Approve the customer under Join requests first.',
        );
      const store = await tx.publicStore.findFirst({
        where: { ...live, storeKey: tenantId, accepting: true },
      });
      if (!store)
        throw new ConflictException('Republish or reopen the kitchen first.');
      await this.verify(
        tx,
        tenantId,
        r.planId,
        r.locality.city.slug,
        r.locality.slug,
        r.weekdays,
        r.payment,
        store,
        r.price.toString(),
        r.revision.toISOString(),
      );
      const startDate = r.startDate.toISOString().slice(0, 10);
      if (startDate < ctx.today)
        throw new ConflictException(
          'The start date has passed. Decline and request a new date.',
        );
      const items = await tx.planItem.findMany({
        where: { tenantId, planId: r.planId },
      });
      const subscription = await this.subscriptions.create(
        actor,
        tenantId,
        {
          customerId: r.link.customerId,
          planId: r.planId,
          startDate,
          items: items.map((i) => ({
            slotId: i.slotId,
            serviceId: i.serviceId,
            quantity: +i.quantity,
            unitRate: +i.unitRate,
            credits: i.credits?.toNumber(),
            weekdays: r.weekdays,
          })),
        },
        ctx,
      );
      const saved = await tx.marketRequest.updateMany({
        where,
        data: {
          status: 'APPROVED',
          decidedAt: new Date(),
          subscriptionId: subscription.id,
        },
      });
      if (!saved.count)
        throw new ConflictException('This request was already handled.');
      return {
        status: 'APPROVED',
        subscriptionId: subscription.id,
        subscriptionStatus: subscription.status,
      };
    });
  }
}
