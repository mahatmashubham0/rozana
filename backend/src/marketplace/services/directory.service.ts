import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { Database } from '../../db';
import type { CoordinatesDto } from '../dto';

const placeFields = {
  name: true,
  slug: true,
  pincode: true,
  city: { select: { name: true, slug: true, state: true } },
} as const;
const radians = (x: number) => (x * Math.PI) / 180;
export function kmBetween(a: CoordinatesDto, b: CoordinatesDto) {
  const d =
    Math.sin(radians(a.latitude - b.latitude) / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(radians(a.longitude - b.longitude) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, d)));
}
@Injectable()
export class MarketplaceService {
  constructor(private db: Database) {}
  // Public catalog only. No tenant, CRM, identity or order records participate in discovery.
  async categories() {
    const rows = await this.db.businessType.findMany({
      where: { publicSlug: { not: null } },
      orderBy: [{ displayOrder: 'asc' }, { code: 'asc' }],
      select: {
        publicSlug: true,
        publicName: true,
        name: true,
        enabled: true,
        publicSummary: true,
        imageKey: true,
      },
    });
    return rows.map((x) => ({
      slug: x.publicSlug!,
      title: x.publicName || x.name,
      summary: x.publicSummary,
      image: x.imageKey,
      enabled: x.enabled,
    }));
  }
  async search(q = '') {
    const words = q
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .slice(0, 6);
    const AND: Prisma.LocalityWhereInput[] = words.map((w) => {
      if (/^\d+$/.test(w)) return { pincode: { startsWith: w } };
      const part = {
        contains: w.replace(/[\\%_]/g, '\\$&'),
        mode: 'insensitive' as const,
      };
      return {
        OR: [
          { name: part },
          { city: { name: part } },
          { city: { state: part } },
        ],
      };
    });
    return this.db.locality.findMany({
      where: { AND },
      orderBy: [{ city: { name: 'asc' } }, { name: 'asc' }, { id: 'asc' }],
      select: placeFields,
      take: 8,
    });
  }
  async nearby(point: CoordinatesDto) {
    // Match a reference locality for confirmation. This is never proof of vendor coverage.
    const radius = 5;
    const latDelta = radius / 110;
    const lngDelta = Math.min(
      180,
      latDelta /
        Math.max(
          0.001,
          Math.cos(radians(Math.min(90, Math.abs(point.latitude) + latDelta))),
        ),
    );
    const rows = await this.db.locality.findMany({
      where: {
        latitude: {
          gte: point.latitude - latDelta,
          lte: point.latitude + latDelta,
        },
        longitude: {
          gte: point.longitude - lngDelta,
          lte: point.longitude + lngDelta,
        },
      },
      select: { ...placeFields, latitude: true, longitude: true },
    });
    return rows
      .map((x) => ({
        place: { name: x.name, slug: x.slug, pincode: x.pincode, city: x.city },
        distance: kmBetween(point, x),
      }))
      .filter((x) => x.distance <= radius)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5)
      .map((x) => x.place);
  }
}
