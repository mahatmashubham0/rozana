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
  MonthDto,
  ComplaintDto,
  RequestDto,
  ReplyDto,
  DisconnectDto,
} from './dto';
import { CareService } from './care.service';
@ApiTags('customer/workspaces/:tenantId/care')
@ApiCookieAuth()
@UseGuards(Sessions)
@ApiParam({ name: 'tenantId', format: 'uuid' })
@Controller('customer/workspaces/:tenantId/care')
export class CareController {
  constructor(private service: CareService) {}
  @Get('')
  @ApiOperation({
    summary: 'My plans, balance, notifications, recent deliveries and UPI',
  })
  summary(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
  ) {
    return this.service.summary(req.actor.id, tenant);
  }
  @Get('deliveries')
  @ApiOperation({ summary: 'Delivery calendar and consumption by month' })
  meals(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Query() dto: MonthDto,
  ) {
    return this.service.meals(req.actor.id, tenant, dto);
  }
  @Get('tickets')
  @ApiOperation({ summary: 'My complaints, requests and responses' })
  inbox(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
  ) {
    return this.service.inbox(req.actor.id, tenant);
  }
  @Post('tickets')
  @ApiOperation({
    summary: 'Report an issue, optionally with a delivery and attachment',
  })
  complaint(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Body() dto: ComplaintDto,
  ) {
    return this.service.complaint(req.actor.id, tenant, dto);
  }
  @Post('requests')
  @ApiOperation({
    summary:
      'Request activation, renewal, cancellation, address or food preferences',
  })
  request(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Body() dto: RequestDto,
  ) {
    return this.service.request(req.actor.id, tenant, dto);
  }
  @Post('tickets/:id/replies')
  @ApiOperation({ summary: 'Reply on my open ticket' })
  reply(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplyDto,
  ) {
    return this.service.reply(req.actor.id, tenant, id, dto);
  }
  @Post('read')
  @ApiOperation({ summary: 'Mark notifications as read' })
  read(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
  ) {
    return this.service.read(req.actor.id, tenant);
  }
  @Post('disconnect')
  @ApiOperation({ summary: 'Disconnect while retaining history and balances' })
  disconnect(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Body() dto: DisconnectDto,
  ) {
    return this.service.disconnect(req.actor.id, tenant, dto);
  }
}
