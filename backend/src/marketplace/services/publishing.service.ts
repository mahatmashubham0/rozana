import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Database, TenantAccess } from '../../db';
import { production } from '../../config';
import sharp = require('sharp');
import { PublishDto } from '../dto';
import { kmBetween } from './directory.service';
const imageKey = (id?: string) => (id ? 'asset-' + id : null);
const weekdays = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
@Injectable()
export class PublishingService {
  constructor(
    private access: TenantAccess,
    private db: Database,
  ) {}
  editor(actor: string, tenantId: string) {
    return this.access.scoped(actor, tenantId, true, async ({ tx, tenant }) => {
      const [store, areas, plans, menus, category, policy] = await Promise.all([
        tx.storefront.findUnique({
          where: { tenantId },
          include: { coverage: true, listings: true },
        }),
        tx.locality.findMany({
          include: { city: true },
          orderBy: [{ city: { name: 'asc' } }, { name: 'asc' }],
        }),
        tx.plan.findMany({
          where: {
            tenantId,
            archivedAt: null,
            businessTypeId: tenant.primaryTypeId,
          },
          select: {
            id: true,
            name: true,
            price: true,
            deliveryDays: true,
            validityDays: true,
            pricing: true,
            mealPreference: true,
            cadence: true,
            planItems: {
              select: {
                quantity: true,
                slot: { select: { name: true, startMinute: true } },
              },
            },
          },
          orderBy: { name: 'asc' },
        }),
        tx.weeklyMenu.findMany({
          where: { tenantId },
          include: { slot: true, items: { orderBy: { sortOrder: 'asc' } } },
          orderBy: { weekday: 'asc' },
        }),
        tx.businessType.findUniqueOrThrow({
          where: { id: tenant.primaryTypeId },
        }),
        tx.tenantPolicy.findUnique({ where: { tenantId } }),
      ]);
      return {
        store,
        areas,
        plans,
        category: category.publicSlug,
        policy,
        menus: menus.map((m) => ({
          id: m.id,
          day: weekdays[m.weekday - 1],
          slot: m.slot.name,
          items: m.items.map((i) => i.name),
        })),
      };
    });
  }
  publish(actor: string, tenantId: string, b: PublishDto) {
    // Views use PostgreSQL transaction time. Capture approval before opening the transaction.
    const approvedAt = new Date();
    return this.access.scopedMutation(
      actor,
      tenantId,
      true,
      async ({ tx, tenant }) => {
        const existing = await tx.storefront.findUnique({
          where: { tenantId },
        });
        if (existing?.status === 'SUSPENDED' || existing?.isDemo)
          throw new ConflictException('This storefront is locked.');
        if (existing && existing.slug !== b.slug)
          throw new ConflictException('Published URLs cannot be renamed.');
        const category = await tx.businessType.findFirst({
          where: {
            id: tenant.primaryTypeId,
            enabled: true,
            publicSlug: { not: null },
          },
        });
        if (!category)
          throw new BadRequestException('This service has not launched.');
        const locations = await tx.locality.findMany({
          where: { id: { in: [...b.areas, b.localityId] } },
          include: { city: true },
        });
        const home = locations.find((l) => l.id === b.localityId);
        if (
          !home ||
          locations.filter((l) => b.areas.includes(l.id)).length !==
            b.areas.length ||
          locations.some(
            (l) =>
              b.areas.includes(l.id) && kmBetween(b, l) * 1000 > b.radiusMeters,
          )
        )
          throw new BadRequestException(
            'Choose delivery areas inside the delivery radius.',
          );
        if (kmBetween(b, home) > 25)
          throw new BadRequestException(
            'Check your kitchen coordinates and home locality.',
          );
        const assetIds = [
          ...new Set(
            [b.logo, b.cover, ...b.gallery].filter((id): id is string => !!id),
          ),
        ];
        if (
          assetIds.length !==
          (await tx.storeImage.count({
            where: { tenantId, id: { in: assetIds } },
          }))
        )
          throw new BadRequestException(
            'Upload each photo from this business.',
          );
        const plans = await tx.plan.findMany({
          where: {
            tenantId,
            archivedAt: null,
            businessTypeId: category.id,
            id: { in: b.plans.map((p) => p.id) },
            planItems: {
              some: {},
              every: {
                service: { archivedAt: null, businessTypeId: category.id },
              },
            },
          },
        });
        if (
          plans.length !== b.plans.length ||
          plans.some((p) => p.pricing !== 'PER_DELIVERY' && !p.validityDays)
        )
          throw new BadRequestException(
            'Select active plans with products and a defined validity for fixed or prepaid pricing.',
          );
        const menus = await tx.weeklyMenu.findMany({
          where: { tenantId, id: { in: b.menuIds } },
          include: { slot: true, items: { orderBy: { sortOrder: 'asc' } } },
          orderBy: [{ weekday: 'asc' }, { slot: { startMinute: 'asc' } }],
        });
        if (menus.length !== b.menuIds.length)
          throw new BadRequestException('Review your weekly menus.');
        const menu = menus.map((m) => ({
          day: weekdays[m.weekday - 1],
          slot: m.slot.name,
          items: m.items.map((i) => i.name),
        }));
        const data = {
          approvedAt,
          status: 'PUBLISHED' as const,
          name: b.name,
          description: b.description,
          hours: b.hours,
          localityId: b.localityId,
          latitude: b.latitude,
          longitude: b.longitude,
          radiusMeters: b.radiusMeters,
          accepting: b.accepting,
          cover: imageKey(b.cover),
          logo: imageKey(b.logo),
          gallery: b.gallery.map((id) => 'asset-' + id),
          cuisines: b.cuisines
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean),
          searchTerms: [b.cuisines, ...menu.flatMap((m) => m.items)].join(' '),
          paymentOptions: b.paymentOptions,
          policies: { skip: b.skip, pause: b.pause, renewal: b.renewal },
          menu,
          menuIds: b.menuIds,
          faqs: b.faqs.map((f) => ({ question: f.question, answer: f.answer })),
        };
        if (existing) await tx.storefront.update({ where: { tenantId }, data });
        else
          await tx.storefront.create({
            data: { tenantId, slug: b.slug, ...data },
          });
        await tx.storeCoverage.deleteMany({ where: { tenantId } });
        await tx.listedPlan.deleteMany({ where: { tenantId } });
        await tx.storeCoverage.createMany({
          data: b.areas.map((localityId) => ({ tenantId, localityId })),
        });
        await tx.listedPlan.createMany({
          data: b.plans.map((p) => ({
            tenantId,
            planId: p.id,
            product: p.product,
            approvedAt,
          })),
        });
        const count = await tx.publicOffer.count({
          where: { storeKey: tenantId },
        });
        if (count !== plans.length)
          throw new ConflictException(
            'Publication unavailable. Review your account and the selected plans.',
          );
        return {
          path:
            '/' +
            [category.publicSlug, home.city.slug, home.slug, b.slug].join('/'),
        };
      },
      'That URL is already taken. Choose a different slug.',
    );
  }
  pause(actor: string, tenantId: string) {
    return this.access.scopedMutation(actor, tenantId, true, async ({ tx }) => {
      const result = await tx.storefront.updateMany({
        where: { tenantId, status: 'PUBLISHED' },
        data: { status: 'PAUSED', accepting: false },
      });
      if (!result.count)
        throw new NotFoundException('Published store not found.');
      return { status: 'PAUSED' };
    });
  }
  async upload(actor: string, tenantId: string, file?: { buffer: Buffer }) {
    if (!file) throw new BadRequestException('Choose a photo.');
    return this.access.scoped(actor, tenantId, true, async ({ tx }) => {
      let bytes: Buffer;
      try {
        const source = sharp(file.buffer, { limitInputPixels: 16000000 });
        const meta = await source.metadata();
        if (
          !['jpeg', 'png', 'webp'].includes(meta.format || '') ||
          (meta.pages || 1) !== 1
        )
          throw Error();
        bytes = await source
          .rotate()
          .resize({
            width: 1400,
            height: 1050,
            fit: 'inside',
            withoutEnlargement: true,
          })
          .webp({ quality: 80 })
          .toBuffer();
        if (bytes.length > 1500000) throw Error();
      } catch {
        throw new BadRequestException('Use a smaller JPEG, PNG or WebP photo.');
      }
      return tx.storeImage.create({
        data: { tenantId, bytes: new Uint8Array(bytes) },
        select: { id: true },
      });
    });
  }
  async photo(id: string, actor?: string, tenantId?: string) {
    const result =
      actor && tenantId
        ? await this.access.scoped(actor, tenantId, true, ({ tx }) =>
            tx.storeImage.findFirst({
              where: { id, tenantId },
              select: { bytes: true },
            }),
          )
        : await this.db.publicImage.findFirst({
            where: { id, ...(production ? { isDemo: false } : {}) },
            select: { bytes: true },
          });
    if (!result) throw new NotFoundException();
    return Buffer.from(result.bytes);
  }
}
