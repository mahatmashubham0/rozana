import { Module } from '@nestjs/common';
import { SessionModule } from '../auth/session.module';
import { SubscriptionsModule } from '../subscriptions';
import { MarketplaceController } from './marketplace.controller';
import {
  PublishingController,
  CheckoutController,
  PublicImageController,
} from './actions.controller';
import {
  MarketplaceService,
  DiscoveryService,
  PublishingService,
  CheckoutService,
} from './services';
@Module({
  imports: [SessionModule, SubscriptionsModule],
  controllers: [
    MarketplaceController,
    PublicImageController,
    PublishingController,
    CheckoutController,
  ],
  providers: [
    MarketplaceService,
    DiscoveryService,
    PublishingService,
    CheckoutService,
  ],
})
export class MarketplaceModule {}
