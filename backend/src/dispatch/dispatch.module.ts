import { Module } from '@nestjs/common';
import { SessionModule } from '../auth/session.module';
import { SubscriptionsModule } from '../subscriptions';
import { DispatchController } from './dispatch.controller';
import { DispatchService } from './dispatch.service';
@Module({
  imports: [SessionModule, SubscriptionsModule],
  providers: [DispatchService],
  controllers: [DispatchController],
})
export class DispatchModule {}
