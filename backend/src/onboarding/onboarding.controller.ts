import {
  Controller,
  UseGuards,
  Get,
  Post,
  Param,
  Req,
  Body,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiCookieAuth,
  ApiResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Sessions, AuthRequest } from '../auth/services/sessions.service';
import { PreferencesDto, ProfileDto, VendorDto, JoinDto } from './dto';
import { OnboardingService } from './onboarding.service';

@ApiTags('Onboarding')
@ApiCookieAuth()
@ApiResponse({
  status: 400,
  description: 'Invalid profile data, service type or join code.',
})
@ApiResponse({ status: 401, description: 'Session expired.' })
@ApiResponse({ status: 403, description: 'Insufficient membership or role.' })
@ApiResponse({
  status: 409,
  description: 'Invalid or completed onboarding step.',
})
@UseGuards(Sessions)
@Controller('onboarding')
export class OnboardingController {
  constructor(private workspaces: OnboardingService) {}
  @Post('vendor')
  @ApiOperation({
    summary:
      'Create the initial Tiffin business and owner membership atomically',
  })
  vendor(@Req() req: AuthRequest, @Body() body: VendorDto) {
    return this.workspaces.createVendor(req.actor.id, body);
  }
  @Get('vendor/:tenantId')
  @ApiOperation({
    summary: 'Read a business as its active owner or manager under tenant RLS',
  })
  business(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) id: string,
  ) {
    return this.workspaces.vendor(req.actor.id, id);
  }
  @Post('customer')
  @ApiOperation({
    summary: 'Complete personal profile without creating vendor CRM records',
  })
  customer(@Req() req: AuthRequest, @Body() body: ProfileDto) {
    return this.workspaces.saveCustomer(req.actor.id, body);
  }
  @Get('customer') profile(@Req() req: AuthRequest) {
    return this.workspaces.customer(req.actor.id);
  }
  @Post('customer/profile')
  @ApiOperation({
    summary: 'Save personal details, addresses, meal and inbox preferences',
  })
  edit(@Req() req: AuthRequest, @Body() dto: PreferencesDto) {
    return this.workspaces.edit(req.actor.id, dto);
  }
  @Post('connections')
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Request another vendor connection by code. No automatic approval.',
  })
  join(@Req() req: AuthRequest, @Body() body: JoinDto) {
    return this.workspaces.join(req.actor.id, body.joinCode);
  }
}
