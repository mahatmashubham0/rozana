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
import { RangeDto } from './dto';
import { BillingService } from './billing.service';
@ApiTags('customer/workspaces/:tenantId/billing')
@ApiCookieAuth()
@UseGuards(Sessions)
@ApiParam({ name: 'tenantId', format: 'uuid' })
@Controller('customer/workspaces/:tenantId/billing')
export class CustomerBillingController {
  constructor(private service: BillingService) {}
  @Get('')
  @ApiOperation({ summary: 'Your financial history' })
  own(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Query() dto: RangeDto,
  ) {
    return this.service.own(req.actor.id, tenant, dto);
  }
  @Get('document')
  @Throttle({ default: { ttl: 60000, limit: 12 } })
  @ApiProduces('application/pdf')
  @ApiOperation({ summary: 'Download invoice, receipt or statement PDF' })
  async document(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Query() dto: DocumentDto,
  ) {
    return new StreamableFile(
      await this.service.document(req.actor.id, tenant, undefined, dto),
      {
        type: 'application/pdf',
        disposition: 'attachment; filename="' + dto.type + '.pdf"',
      },
    );
  }
}
