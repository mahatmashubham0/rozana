import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiParam,
  ApiCookieAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthRequest, Sessions } from '../auth/services/sessions.service';
import { BusinessDto, RevenueRange, SettingsDto } from './dto';
import { VendorService } from './services';

@ApiTags('Vendor workspace')
@ApiCookieAuth()
@ApiParam({
  name: 'tenantId',
  format: 'uuid',
  description: 'Active vendor workspace ID returned by GET /api/auth/me.',
})
@ApiResponse({
  status: 400,
  description: 'Invalid fields, meal policy or date range.',
})
@ApiResponse({ status: 401, description: 'Missing or expired session.' })
@ApiResponse({
  status: 403,
  description: 'No active membership or insufficient rights.',
})
@UseGuards(Sessions)
@Controller('vendors/:tenantId')
export class VendorController {
  constructor(private service: VendorService) { }

  @Get('dashboard')
  @ApiOperation({
    summary:
      'Owner/manager overview including profile, QR invitation URL, settings, activity and personal inbox',
  })
  @ApiResponse({
    status: 200,
    description:
      'Vendor-local today, customer and delivery counts, planned meals, financial totals, requests and last seven days. Amounts are decimal strings.',
  })
  dashboard(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) id: string,
  ) {
    return this.service.dashboard(req.actor.id, id);
  }

  @Get('revenue')
  @ApiOperation({
    summary:
      'Daily charges and gross receipts, inclusive dates, up to 366 days',
  })
  @ApiResponse({
    status: 200,
    description:
      'Inclusive date range and one entry per local date, including days with no activity.',
    schema: {
      type: 'object',
      properties: {
        from: { type: 'string', format: 'date' },
        to: { type: 'string', format: 'date' },
        series: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              day: { type: 'string', format: 'date' },
              revenue: { type: 'string' },
              payments: { type: 'string' },
            },
          },
        },
      },
    },
  })
  revenue(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) id: string,
    @Query() query: RevenueRange,
  ) {
    return this.service.chart(req.actor.id, id, query);
  }
  @Put('profile')
  @ApiOperation({
    summary:
      'Owner replaces business contact details and optionally updates the logo',
  })
  @ApiResponse({
    status: 200,
    description:
      'Updated business profile with its original joinCode. No change to login credentials.',
  })
  profile(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) id: string,
    @Body() body: BusinessDto,
  ) {
    return this.service.update(req.actor.id, id, body);
  }
  @Put('settings')
  @ApiOperation({
    summary:
      'Owner saves timezone, expiry window, meal deadlines, leave and extension rules. Times are local minutes since midnight.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Saved tenant policy. Time zone is returned with the tenant on the dashboard.',
  })
  settings(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) id: string,
    @Body() body: SettingsDto,
  ) {
    return this.service.settings(req.actor.id, id, body);
  }
  @Patch('notifications/read')
  @ApiOperation({
    summary: 'Mark my notifications in this vendor workspace read',
  })
  mark(@Req() req: AuthRequest, @Param('tenantId', ParseUUIDPipe) id: string) {
    return this.service.markRead(req.actor.id, id);
  }
}
