import { Module } from '@nestjs/common';
import { SessionModule } from '../auth/session.module';
import { PlansController } from './plans.controller';
import { CatalogService, PlansService } from './services';

@Module({
  imports: [SessionModule],
  controllers: [PlansController],
  providers: [CatalogService, PlansService],
  exports: [CatalogService, PlansService],
})
export class PlansModule {}

