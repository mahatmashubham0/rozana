import { Module } from '@nestjs/common';
import { SessionModule } from '../auth/session.module';
import { SubscriptionsModule } from '../subscriptions';
import { CareController } from './care.controller';
import { VendorCareController } from './vendor-care.controller';
import { CareService } from './care.service';
import { TicketsService, ActivitiesService } from './services';
@Module({
  imports: [SessionModule, SubscriptionsModule],
  providers: [CareService, TicketsService, ActivitiesService],
  controllers: [CareController, VendorCareController],
})
export class CareModule {}
