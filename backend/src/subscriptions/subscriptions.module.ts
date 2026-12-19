import {
  AccountsController,
  CustomerAccountsController,
  PaymentCallbackController,
} from './accounts.controller';
import {
  InstallmentsService,
  CreditsService,
  ReservationsService,
  AccountsService,
  DeliveriesService,
} from './services';
import { SettlementService } from '../billing/services/settlement.service';
import { Module } from '@nestjs/common';
import { SessionModule } from '../auth/session.module';
import { MenusModule } from '../menus';
import { PlansModule } from '../plans';
import { CustomerPortalController } from './customer-portal.controller';
import {
  OccurrencesService,
  PortalService,
  RequestsService,
  SubscriptionsService,
} from './services';
import { SubscriptionsController } from './subscriptions.controller';

@Module({
  imports: [SessionModule, PlansModule, MenusModule],
  controllers: [
    AccountsController,
    CustomerAccountsController,
    PaymentCallbackController,
    SubscriptionsController,
    CustomerPortalController,
  ],
  providers: [
    SettlementService,
    InstallmentsService,
    CreditsService,
    ReservationsService,
    AccountsService,
    DeliveriesService,
    OccurrencesService,
    SubscriptionsService,
    RequestsService,
    PortalService,
  ],
  exports: [
    CreditsService,
    OccurrencesService,
    SubscriptionsService,
    DeliveriesService,
    ReservationsService,
  ],
})
export class SubscriptionsModule {}
