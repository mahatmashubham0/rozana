import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import sharp = require('sharp');
import { TenantAccess } from '../../db';
import { webOrigin } from '../../config';
import {
  BusinessDto,
  SettingsDto,
  normalizePolicy,
  RevenueRange,
} from '../dto';
import { MetricsService } from './metrics.service';

type Tx = Prisma.TransactionClient;
const defaults = {
  skipMode: 'DISABLED',
  leadMinutes: null,
  clockMinute: null,
  daysBefore: null,
  breakfastCutoff: null,
  lunchCutoff: null,
  dinnerCutoff: null,
  leavePolicy: 'APPROVAL_REQUIRED',
  leaveNoticeHours: null,
  maxLeaveDays: null,
  extensionRule: 'NONE',
  extensionLimitDays: null,
  expiryNoticeDays: 7,
};
async function normalizeLogo(value: BusinessDto['logo']) {
  if (value == null) return value;
  try {
    const match =
      /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
    if (!match) throw Error();
    const buffer = Buffer.from(match[2], 'base64');
    const image = sharp(buffer, { limitInputPixels: 1024 * 1024 });
    if ((await image.metadata()).format !== match[1]) throw Error();
    const logo = await image
      .rotate()
      .resize(192, 192, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 0 },
      })
      .webp({ quality: 85 })
      .toBuffer();
    if (logo.length > 66000) throw Error();
    return 'data:image/webp;base64,' + logo.toString('base64');
  } catch {
    throw new BadRequestException('Choose a smaller PNG, JPEG or WebP logo.');
  }
}
@Injectable()
export class VendorService {
  constructor(
    private access: TenantAccess,
    private metrics: MetricsService,
  ) { }

  dashboard(actor: string, id: string) {
    return this.access.scoped(
      actor,
      id,
      false,
      async ({ tx, tenant, role, today }) => {
        const policy =
          (await tx.tenantPolicy.findUnique({ where: { tenantId: id } })) ??
          defaults;
        const result = await this.metrics.overview(
          tx,
          id,
          today,
          policy.expiryNoticeDays,
        );
        const inbox = { tenantId: id, userId: actor };
        const notifications = await tx.notification.findMany({
          where: inbox,
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            id: true,
            title: true,
            message: true,
            readAt: true,
            createdAt: true,
          },
        });
        const unread = await tx.notification.count({
          where: { ...inbox, readAt: null },
        });
        return {
          tenant,
          role,
          today,
          policy,
          notifications,
          unread,
          inviteUrl: webOrigin + '/join/' + encodeURIComponent(tenant.joinCode),
          ...result,
          chart: await this.metrics.revenue(tx, id, today, {}),
        };
      },
    );
  }
  chart(actor: string, id: string, range: RevenueRange) {
    return this.access.scoped(actor, id, false, ({ tx, today }) =>
      this.metrics.revenue(tx, id, today, range),
    );
  }
  update(actor: string, id: string, body: BusinessDto) {
    return this.access.scoped(actor, id, true, async ({ tx, tenant }) => {
      const category = await tx.businessType.findUnique({
        where: { id: tenant.primaryTypeId },
      });
      if (category?.code !== body.serviceType)
        throw new BadRequestException('Business type cannot be changed.');
      const logo = await normalizeLogo(body.logo);
      const result = await tx.tenant.update({
        where: { id },
        data: {
          businessName: body.businessName,
          ownerName: body.name,
          address: body.address,
          phone: body.phone,
          email: body.email,
          gstNumber: body.gstNumber ?? null,
          upiId: body.upiId ?? null,
          area: body.area ?? null,
          city: body.city,
          notes: body.notes?.trim() || null,
          logo,
        },
      });
      await this.audit(tx, actor, id, 'PROFILE_UPDATED');
      return result;
    });
  }
  settings(actor: string, id: string, dto: SettingsDto) {
    return this.access.scoped(actor, id, true, async ({ tx }) => {
      const data = normalizePolicy(dto);
      await tx.tenant.update({
        where: { id },
        data: { timezone: dto.timezone },
      });
      const result = await tx.tenantPolicy.upsert({
        where: { tenantId: id },
        update: data,
        create: { ...data, tenantId: id },
      });
      await this.audit(tx, actor, id, 'POLICY_UPDATED');
      return result;
    });
  }
  markRead(actor: string, id: string) {
    return this.access.scoped(actor, id, false, ({ tx }) =>
      tx.notification.updateMany({
        where: { tenantId: id, userId: actor, readAt: null },
        data: { readAt: new Date() },
      }),
    );
  }
  private audit(tx: Tx, actorId: string, tenantId: string, action: string) {
    return tx.auditLog.create({
      data: {
        actorId,
        tenantId,
        entityId: tenantId,
        entityType: 'Tenant',
        action,
      },
    });
  }
}
