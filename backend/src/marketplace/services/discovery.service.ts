import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Database } from '../../db';
import { production } from '../../config';
import { BrowseDto, ShopPathDto } from '../dto';

export const identityFields = {
  slug: true,
  name: true,
  category: true,
  city: true,
  cityName: true,
  area: true,
  areaName: true,
  description: true,
  currency: true,
  cover: true,
  logo: true,
  cuisines: true,
  accepting: true,
  featured: true,
  isDemo: true,
  rating: true,
  reviewCount: true,
} as const;
export const offerFields = {
  name: true,
  product: true,
  price: true,
  cadence: true,
  pricing: true,
  billingFrequency: true,
  preference: true,
  slots: true,
} as const;
export const live: Prisma.PublicStoreWhereInput = {
  ...(production ? { isDemo: false } : {}),
  coverage: { some: {} },
  offers: { some: {} },
};
const rank: Prisma.PublicStoreOrderByWithRelationInput = {
  rating: { sort: 'desc', nulls: 'last' },
};
type Tx = Prisma.TransactionClient;
function filterFor(q: BrowseDto) {
  const offer: Prisma.PublicOfferWhereInput = {
    cadence: q.cadence,
    preference: q.diet,
    slots: q.slot ? { has: q.slot } : undefined,
    price: { gte: q.min, lte: q.max },
  };
  const coverage: Prisma.PublicAreaWhereInput = {
    city: q.city ?? q.serviceCity,
    area: q.area,
    meters: q.km ? { lte: Number(q.km) * 1000 } : undefined,
  };
  const words = q.q?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (words.length > 8)
    throw new BadRequestException('Use up to eight search terms.');
  const AND = words.map((word) => {
    const part = {
      contains: word.replace(/[\\%_]/g, '\\$&'),
      mode: Prisma.QueryMode.insensitive,
    };
    return {
      OR: [
        { name: part },
        { category: part },
        { areaName: part },
        { cityName: part },
        { description: part },
        { searchTerms: part },
        {
          coverage: { some: { OR: [{ areaName: part }, { cityName: part }] } },
        },
        {
          offers: {
            some: { ...offer, OR: [{ name: part }, { product: part }] },
          },
        },
      ],
    };
  });
  const where: Prisma.PublicStoreWhereInput = {
    ...live,
    ...(q.organic ? { isDemo: false } : {}),
    AND,
    category: q.category,
    slug: q.slugs ? { in: q.slugs.split(',') } : undefined,
    featured: q.featured ? true : undefined,
    rating: q.rating ? { gte: +q.rating } : undefined,
    offers: { some: offer },
    coverage: { some: coverage },
  };
  return { where, offer, coverage };
}

@Injectable()
export class DiscoveryService {
  constructor(private db: Database) {}
  // Bounded, stable pagination for the sitemap. No join codes, tenant IDs or CRM data.
  async pages(after?: string) {
    const stores = await this.db.publicStore.findMany({
      where: {
        ...live,
        isDemo: false,
        slug: after ? { gt: after } : undefined,
      },
      select: { category: true, city: true, area: true, slug: true },
      orderBy: { slug: 'asc' },
      take: 251,
    });
    const items = stores.slice(0, 250);
    return { items, next: stores.length > 250 ? items[249].slug : null };
  }
  places(category: string) {
    return this.db.publicArea
      .groupBy({
        by: ['city', 'area', 'cityName', 'areaName'],
        where: { store: { ...live, category, isDemo: false } },
        orderBy: [{ city: 'asc' }, { area: 'asc' }],
        _count: { _all: true },
      })
      .then((rows) =>
        rows.map(({ _count, ...location }) => ({
          ...location,
          count: _count._all,
        })),
      );
  }
  async list(q: BrowseDto) {
    if (q.serviceCity && (q.area || q.city))
      throw new BadRequestException('Choose one geographic scope.');
    if (!!q.city !== !!q.area || (!q.area && (q.km || q.sort === 'nearest')))
      throw new BadRequestException(
        'Select a city and area for distance search.',
      );
    if (q.min && q.max && +q.min > +q.max)
      throw new BadRequestException(
        'Minimum price cannot exceed maximum price.',
      );
    const { where, offer, coverage } = filterFor(q),
      page = Number(q.page || 1),
      take = Number(q.limit || 9),
      skip = (page - 1) * take;
    const sort = q.sort || (q.area ? 'nearest' : 'name');
    return this.db.$transaction(
      async (tx) => {
        const area = q.area
          ? await tx.locality.findFirst({
              where: { slug: q.area, city: { slug: q.city } },
              select: {
                name: true,
                slug: true,
                pincode: true,
                city: { select: { name: true, slug: true, state: true } },
              },
            })
          : null;
        if (q.area && !area)
          throw new BadRequestException('Unknown delivery area.');
        const total = await tx.publicStore.count({ where });
        const ratings = await tx.publicStore.findFirst({
          where: { ...where, rating: { not: null } },
          select: { slug: true },
        });
        const result = {
          page,
          limit: take,
          total,
          area,
          hasRatings: !!ratings,
        };
        if (skip >= total) return { ...result, items: [] };
        const keys = await this.pageKeys(
          tx,
          sort,
          where,
          coverage,
          offer,
          take,
          skip,
        );
        const rows = await tx.publicStore.findMany({
          where: { storeKey: { in: keys } },
          select: {
            ...identityFields,
            storeKey: true,
            coverage:
              q.area || q.slugs
                ? {
                    where: coverage,
                    select: { meters: true, city: true, area: true },
                  }
                : false,
            offers: {
              where: offer,
              select: offerFields,
              orderBy: [{ price: 'asc' }, { offerKey: 'asc' }],
            },
          },
        });
        const byKey = new Map(rows.map((row) => [row.storeKey, row]));
        return {
          ...result,
          items: keys.map((key) => {
            const {
              storeKey,
              coverage: zones,
              offers,
              ...card
            } = byKey.get(key)!;
            return {
              ...card,
              meters: q.area ? (zones?.[0]?.meters ?? null) : null,
              ...(q.slugs && !q.area ? { coverage: zones } : {}),
              starting: offers[0],
              preferences: [...new Set(offers.map((p) => p.preference))],
              slots: [...new Set(offers.flatMap((p) => p.slots))],
            };
          }),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
  private async pageKeys(
    tx: Tx,
    sort: string,
    where: Prisma.PublicStoreWhereInput,
    coverage: Prisma.PublicAreaWhereInput,
    offer: Prisma.PublicOfferWhereInput,
    take: number,
    skip: number,
  ) {
    if (sort === 'price') {
      const rows = await tx.publicOffer.groupBy({
        by: ['storeKey'],
        where: { ...offer, store: where },
        _min: { price: true },
        orderBy: [{ _min: { price: 'asc' } }, { storeKey: 'asc' }],
        take,
        skip,
      });
      return rows.map((r) => r.storeKey);
    }
    if (sort === 'nearest') {
      const rows = await tx.publicArea.findMany({
        where: { ...coverage, store: where },
        select: { storeKey: true },
        orderBy: [{ meters: 'asc' }, { storeKey: 'asc' }],
        take,
        skip,
      });
      return rows.map((r) => r.storeKey);
    }
    const orderBy: Prisma.PublicStoreOrderByWithRelationInput[] =
      sort === 'rating'
        ? [rank]
        : sort === 'popular'
          ? [{ reviewCount: 'desc' }, rank]
          : [];
    const rows = await tx.publicStore.findMany({
      where,
      select: { storeKey: true },
      orderBy: [...orderBy, { name: 'asc' }, { slug: 'asc' }],
      take,
      skip,
    });
    return rows.map((r) => r.storeKey);
  }

  async detail(path: ShopPathDto) {
    const row = await this.db.publicStore.findFirst({
      where: {
        ...live,
        category: path.category,
        city: path.city,
        area: path.area,
        slug: path.slug,
      },
      select: {
        ...identityFields,
        gallery: true,
        hours: true,
        revision: true,
        menu: true,
        policies: true,
        faqs: true,
        paymentOptions: true,
        coverage: {
          select: {
            area: true,
            city: true,
            areaName: true,
            cityName: true,
            meters: true,
          },
          orderBy: { meters: 'asc' },
        },
        reviews: {
          select: { rating: true, body: true, publishedAt: true },
          orderBy: { publishedAt: 'desc' },
          take: 10,
        },
        offers: {
          select: {
            ...offerFields,
            offerKey: true,
            deliveryDays: true,
            items: true,
            includedUnits: true,
            validityDays: true,
          },
          orderBy: [{ price: 'asc' }, { offerKey: 'asc' }],
        },
      },
    });
    if (!row) throw new NotFoundException('Storefront unavailable.');
    return row;
  }
}
