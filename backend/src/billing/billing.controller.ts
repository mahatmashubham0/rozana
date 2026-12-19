import { StreamableFile } from '@nestjs/common';
import { ApiProduces } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { DocumentDto } from './dto';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { AuthRequest, Sessions } from '../auth/services/sessions.service';
import {
  RangeDto,
  InvoiceDto,
  AdjustmentDto,
  PaymentDto,
  RefundDto,
  CommandDto,
  AutoDto,
} from './dto';
import { BillingService } from './billing.service';
@ApiTags('vendors/:tenantId/billing')
@ApiCookieAuth()
@UseGuards(Sessions)
@ApiParam({ name: 'tenantId', format: 'uuid' })
@Controller('vendors/:tenantId/billing')
export class BillingController {
  constructor(private service: BillingService) {}
  @Get('')
  @ApiOperation({ summary: 'Financial totals and customer directory' })
  overview(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Query() dto: RangeDto,
  ) {
    return this.service.overview(req.actor.id, tenant, dto);
  }
  @Get(':id/ledger')
  @ApiOperation({ summary: 'Customer ledger, bills and receipts' })
  ledger(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() dto: RangeDto,
  ) {
    return this.service.ledger(req.actor.id, tenant, id, dto);
  }
  @Post(':id/invoices')
  @ApiOperation({ summary: 'Issue uninvoiced lines' })
  invoice(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InvoiceDto,
  ) {
    return this.service.invoice(req.actor.id, tenant, id, dto);
  }
  @Post(':id/adjustments')
  @ApiOperation({ summary: 'Post a discount or extra charge' })
  adjust(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdjustmentDto,
  ) {
    return this.service.adjust(req.actor.id, tenant, id, dto);
  }
  @Post(':id/payments')
  @ApiOperation({ summary: 'Record and allocate a receipt' })
  payment(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PaymentDto,
  ) {
    return this.service.payment(req.actor.id, tenant, id, dto);
  }
  @Post(':id/refunds')
  @ApiOperation({ summary: 'Reverse all or part of a payment' })
  refund(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefundDto,
  ) {
    return this.service.refund(req.actor.id, tenant, id, dto);
  }
  @Post(':id/reminders')
  @ApiOperation({ summary: 'Send an in-app reminder' })
  remind(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CommandDto,
  ) {
    return this.service.remind(req.actor.id, tenant, id, dto);
  }
  @Post('automation')
  @ApiOperation({ summary: 'Configure automatic calendar billing' })
  configure(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Body() dto: AutoDto,
  ) {
    return this.service.configure(req.actor.id, tenant, dto);
  }
  @Post('run')
  @ApiOperation({ summary: 'Issue closed periods and reconcile balances' })
  run(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
  ) {
    return this.service.run(req.actor.id, tenant);
  }
  @Get(':id/document')
  @Throttle({ default: { ttl: 60000, limit: 12 } })
  @ApiProduces('application/pdf')
  @ApiOperation({ summary: 'Download invoice, receipt or statement PDF' })
  async document(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() dto: DocumentDto,
  ) {
    return new StreamableFile(
      await this.service.document(req.actor.id, tenant, id, dto),
      {
        type: 'application/pdf',
        disposition: 'attachment; filename="' + dto.type + '.pdf"',
      },
    );
  }
}
