import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Database, listWorkspaces, openBusiness, requestLink } from '../db';
import { PreferencesDto, VendorDto, ProfileDto } from './dto';

@Injectable()
export class OnboardingService {
  constructor(private db: Database) {}
  async me(actor: string) {
    return this.db.scoped(actor, async (tx) => {
      const user = await tx.user.findFirst({
        where: { id: actor, disabledAt: null },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          signupIntent: true,
          customerReadyAt: true,
        },
      });
      if (!user) throw new UnauthorizedException();
      const all = await listWorkspaces(tx);
      const inactiveConnections = all.filter((x) =>
        ['REJECTED', 'UNLINKED'].includes(x.status),
      );
      const workspaces = all.filter((x) => !inactiveConnections.includes(x));
      const vendor = workspaces.find(
        (w) => w.kind === 'VENDOR' && ['OWNER', 'MANAGER'].includes(w.status),
      );
      const redirect = vendor
        ? '/vendor?tenant=' + vendor.id
        : user.customerReadyAt
          ? '/customer'
          : user.signupIntent === 'VENDOR'
            ? '/onboarding/vendor'
            : '/onboarding/customer';
      return { user, workspaces, inactiveConnections, redirect };
    });
  }
  async createVendor(actor: string, b: VendorDto) {
    return this.db.scoped(actor, async (tx) => {
      const code = randomBytes(6).toString('hex').toUpperCase();
      const [row] = await openBusiness(tx, b, code);
      if (!row.id)
        throw new ConflictException(
          'Vendor setup is unavailable or already complete.',
        );
      return { redirect: '/vendor?tenant=' + row.id };
    });
  }
  async vendor(actor: string, tenantId: string) {
    return this.db.scoped(
      actor,
      async (tx) => {
        const membership = await tx.membership.findFirst({
          where: {
            userId: actor,
            tenantId,
            deactivatedAt: null,
            role: { in: ['OWNER', 'MANAGER'] },
          },
        });
        if (!membership)
          throw new ForbiddenException('This business is unavailable.');
        const profile = await tx.tenant.findFirst({
          where: { id: tenantId, archivedAt: null },
          select: {
            id: true,
            businessName: true,
            ownerName: true,
            joinCode: true,
            city: true,
            primaryType: { select: { name: true } },
          },
        });
        if (!profile) throw new ForbiddenException();
        return { ...profile, role: membership.role };
      },
      tenantId,
    );
  }
  async saveCustomer(actor: string, b: ProfileDto) {
    const result = await this.db.user.updateMany({
      where: {
        id: actor,
        disabledAt: null,
        customerReadyAt: null,
        signupIntent: 'CUSTOMER',
      },
      data: {
        name: b.name,
        phone: b.phone,
        customerCity: b.city,
        customerAddress: b.address,
        customerReadyAt: new Date(),
      },
    });
    if (!result.count)
      throw new ConflictException(
        'Customer setup is unavailable or already complete.',
      );
    return { redirect: '/customer' };
  }
  async customer(actor: string) {
    const user = await this.db.user.findFirst({
      where: { id: actor, customerReadyAt: { not: null }, disabledAt: null },
      select: {
        name: true,
        customerCity: true,
        phone: true,
        customerAddress: true,
        customerPreferences: true,
      },
    });
    if (!user) throw new ForbiddenException();
    return user;
  }
  async edit(actor: string, d: PreferencesDto) {
    if (d.mealPreference === 'CUSTOM' && !d.customPreference?.trim())
      throw new BadRequestException('Specify your meal preference.');
    const updated = await this.db.user.updateMany({
      where: { id: actor, disabledAt: null, customerReadyAt: { not: null } },
      data: {
        name: d.name,
        phone: d.phone,
        customerCity: d.city,
        customerAddress: d.address,
        customerPreferences: {
          addresses: d.addresses,
          mealPreference: d.mealPreference,
          customPreference:
            d.mealPreference === 'CUSTOM' ? d.customPreference!.trim() : null,
          billing: d.billing,
          service: d.service,
        },
      },
    });
    if (!updated.count) throw new ForbiddenException();
    return this.customer(actor);
  }
  async join(actor: string, code: string) {
    await this.customer(actor);
    return this.db.scoped(actor, async (tx) => {
      const [result] = await requestLink(tx, code);
      if (!result.ok)
        throw new BadRequestException('Check the vendor code and try again.');
      return { ok: true };
    });
  }
}
