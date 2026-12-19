import { Module } from '@nestjs/common';
import { SessionModule } from '../auth/session.module';
import { VendorController } from './vendor.controller';
import { VendorService, MetricsService } from './services';
@Module({
  imports: [SessionModule],
  controllers: [VendorController],
  providers: [VendorService, MetricsService],
})
export class VendorModule {}
