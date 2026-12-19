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
import { DecisionDto } from './dto';
import { CareService } from './care.service';
@ApiTags('vendors/:tenantId/support')
@ApiCookieAuth()
@UseGuards(Sessions)
@ApiParam({ name: 'tenantId', format: 'uuid' })
@Controller('vendors/:tenantId/support')
export class VendorCareController {
  constructor(private service: CareService) {}
  @Get('')
  @ApiOperation({ summary: 'Customer complaints and change requests' })
  vendor(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
  ) {
    return this.service.vendor(req.actor.id, tenant);
  }
  @Post(':id/decision')
  @ApiOperation({ summary: 'Respond, resolve or decide and apply a change' })
  decision(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
  ) {
    return this.service.decision(req.actor.id, tenant, id, dto);
  }
}
