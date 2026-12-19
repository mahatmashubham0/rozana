import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions';
import { SessionModule } from '../auth/session.module';
import { BillingController } from './billing.controller';
import { CustomerBillingController } from './customer-billing.controller';
import { BillingService } from './billing.service';
import {
  LedgerService,
  SettlementService,
  InvoicesService,
  DocumentsService,
  ManualSource,
  PaymentsService,
} from './services';
@Module({
  imports: [SessionModule, SubscriptionsModule],
  providers: [
    BillingService,
    LedgerService,
    SettlementService,
    InvoicesService,
    DocumentsService,
    ManualSource,
    PaymentsService,
  ],
  controllers: [BillingController, CustomerBillingController],
})
export class BillingModule {}
