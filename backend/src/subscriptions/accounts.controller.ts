import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  RawBodyRequest,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiHeader,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { AuthRequest, Sessions } from '../auth/services/sessions.service';
import {
  AdjustmentDto,
  CallbackDto,
  DeliveryDto,
  InstallmentDto,
  OperationDto,
  RefundDto,
  VerifyDto,
} from './dto';
import {
  AccountsService,
  CreditsService,
  DeliveriesService,
  InstallmentsService,
  SubscriptionsService,
} from './services';

@ApiTags('Vendor subscription accounts')
@ApiCookieAuth()
@ApiParam({ name: 'tenantId', format: 'uuid' })
@UseGuards(Sessions)
@Controller('vendors/:tenantId')
export class AccountsController {
  constructor(
    private accounts: AccountsService,
    private installments: InstallmentsService,
    private credits: CreditsService,
    private deliveries: DeliveriesService,
  ) {}
  @Get('accounts/:id')
  @ApiOperation({
    summary:
      'Read the unit ledger, reservations, verified receipts and renewal quote',
  })
  account(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const actor = req.actor.id;
    return this.accounts.read(actor, tenant, id, false);
  }
  @Post('accounts/:id/payments')
  @ApiOperation({ summary: 'Report an installment for verification' })
  report(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InstallmentDto,
  ) {
    const actor = req.actor.id;
    return this.installments.report(actor, tenant, id, dto, false);
  }
  @Get('accounts')
  @ApiOperation({ summary: 'Read entitlement totals per product' })
  summary(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
  ) {
    const actor = req.actor.id;
    return this.accounts.summary(actor, tenant);
  }
  @Post('accounts/:id/approve')
  @ApiOperation({
    summary: 'Approve full entitlement after checking the advance',
  })
  approve(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const actor = req.actor.id;
    return this.credits.approve(actor, tenant, id);
  }
  @Post('accounts/:id/adjust')
  @ApiOperation({ summary: 'Record a signed adjustment with a reason' })
  adjust(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdjustmentDto,
  ) {
    const actor = req.actor.id;
    return this.credits.adjust(actor, tenant, id, dto);
  }
  @Post('installments/:id/verify')
  @ApiOperation({ summary: 'Confirm or reject a reported payment' })
  verify(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyDto,
  ) {
    const actor = req.actor.id;
    return this.installments.verify(actor, tenant, id, dto.successful);
  }
  @Post('payments/:id/refunds')
  @ApiOperation({ summary: 'Post a verified full or partial refund' })
  refund(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefundDto,
  ) {
    const actor = req.actor.id;
    return this.installments.refund(actor, tenant, id, dto);
  }
  @Post('occurrences/:id/confirm')
  @ApiOperation({
    summary: 'Record delivery or failure and settle reservations',
  })
  confirm(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeliveryDto,
  ) {
    const actor = req.actor.id;
    return this.deliveries.confirm(actor, tenant, id, dto);
  }
}

@ApiTags('Customer subscription accounts')
@ApiCookieAuth()
@ApiParam({ name: 'tenantId', format: 'uuid' })
@UseGuards(Sessions)
@Controller('customer/workspaces/:tenantId')
export class CustomerAccountsController {
  constructor(
    private accounts: AccountsService,
    private installments: InstallmentsService,
    private lifecycle: SubscriptionsService,
  ) {}
  @Get('accounts/:id')
  @ApiOperation({
    summary:
      'Read the unit ledger, reservations, verified receipts and renewal quote',
  })
  account(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const actor = req.actor.id;
    return this.accounts.read(actor, tenant, id, true);
  }
  @Post('accounts/:id/payments')
  @ApiOperation({ summary: 'Report an installment for verification' })
  report(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InstallmentDto,
  ) {
    const actor = req.actor.id;
    return this.installments.report(actor, tenant, id, dto, true);
  }
  @Post('accounts/:id/pause')
  @ApiOperation({ summary: 'pause this subscription' })
  pause(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OperationDto,
  ) {
    const actor = req.actor.id;
    return this.lifecycle.pause(actor, tenant, id, dto, true);
  }
  @Post('accounts/:id/resume')
  @ApiOperation({ summary: 'resume this subscription' })
  resume(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OperationDto,
  ) {
    const actor = req.actor.id;
    return this.lifecycle.resume(actor, tenant, id, dto, true);
  }
}

@ApiTags('Payment callback')
@Controller('payments')
export class PaymentCallbackController {
  constructor(private installments: InstallmentsService) {}
  @Post('callback')
  @HttpCode(200)
  @ApiHeader({ name: 'x-signature', required: true })
  @ApiHeader({ name: 'x-timestamp', required: true })
  @ApiOperation({
    summary:
      'Verify HMAC-SHA256 over epoch seconds, period and original JSON bytes',
  })
  callback(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-timestamp') ts: string,
    @Headers('x-signature') sig: string,
    @Body() dto: CallbackDto,
  ) {
    return this.installments.callback(dto, req.rawBody, ts, sig);
  }
}
