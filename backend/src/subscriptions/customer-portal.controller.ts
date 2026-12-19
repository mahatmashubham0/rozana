import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthRequest, Sessions } from '../auth/services/sessions.service';
import {
  CreateExtraMealDto,
  CreateLeaveRequestDto,
  CustomerSkipDto,
} from './dto';
import { PortalService } from './services';

@ApiTags('Customer subscription portal')
@ApiCookieAuth()
@ApiParam({ name: 'tenantId', format: 'uuid' })
@ApiResponse({ status: 400, description: 'Invalid request or cutoff window passed.' })
@ApiResponse({ status: 401, description: 'Sign in required.' })
@ApiResponse({ status: 403, description: 'Active vendor connection required.' })
@UseGuards(Sessions)
@Controller('customer/workspaces/:tenantId')
export class CustomerPortalController {
  constructor(private portal: PortalService) {}

  @Get('overview')
  @ApiOperation({
    summary:
      'View connected vendor subscriptions, remaining meals, upcoming meals, requests and daily/weekly menus',
  })
  overview(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
  ) {
    return this.portal.overview(req.actor.id, tenantId);
  }

  @Post('subscriptions/:id/skip')
  @ApiOperation({
    summary: 'Customer self-service meal skip subject to vendor cutoff policy',
  })
  skip(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CustomerSkipDto,
  ) {
    return this.portal.skip(req.actor.id, tenantId, id, body);
  }

  @Post('subscriptions/:id/leave-requests')
  @ApiOperation({ summary: 'Submit a vacation or leave request' })
  requestLeave(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateLeaveRequestDto,
  ) {
    return this.portal.requestLeave(req.actor.id, tenantId, id, body);
  }

  @Patch('leave-requests/:id/cancel')
  @ApiOperation({ summary: 'Cancel own pending leave request' })
  cancelLeave(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portal.cancelLeave(req.actor.id, tenantId, id);
  }

  @Post('subscriptions/:id/extra-meals')
  @ApiOperation({ summary: 'Request extra meals for vendor approval' })
  requestExtraMeal(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateExtraMealDto,
  ) {
    return this.portal.requestExtraMeal(req.actor.id, tenantId, id, body);
  }
}

