import { Module } from '@nestjs/common';
import { SessionModule } from '../auth/session.module';
import { CustomerController } from './customer.controller';
import {
  CustomerService,
  OpeningService,
  ConnectionService,
  HistoryService,
} from './services';
@Module({
  imports: [SessionModule],
  controllers: [CustomerController],
  providers: [
    CustomerService,
    OpeningService,
    ConnectionService,
    HistoryService,
  ],
})
export class CustomerModule {}
