import './config';
import { MarketplaceModule } from './marketplace';
import { CareModule } from './care';
import { BillingModule } from './billing';
import { DispatchModule } from './dispatch';
import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { DbModule } from './db';
import { AuthModule } from './auth';
import { OnboardingModule } from './onboarding';
import { VendorModule } from './vendor';
import { CustomerModule } from './customer';
import { PlansModule } from './plans';
import { MenusModule } from './menus';
import { SubscriptionsModule } from './subscriptions';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 180 }]),
    DbModule,
    AuthModule,
    OnboardingModule,
    VendorModule,
    CustomerModule,
    PlansModule,
    MenusModule,
    SubscriptionsModule,
    DispatchModule,
    BillingModule,
    CareModule,
    MarketplaceModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
