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
import { RunQuery, Batch, RouteDto } from './dto';
import { DispatchService } from './dispatch.service';
@ApiTags('vendors/:tenantId/dispatch')
@ApiCookieAuth()
@UseGuards(Sessions)
@ApiParam({ name: 'tenantId', format: 'uuid' })
@Controller('vendors/:tenantId/dispatch')
export class DispatchController {
  constructor(private service: DispatchService) {}
  @Post('prepare')
  @ApiOperation({
    summary: 'Materialize eligible schedules for a local service date',
  })
  prepare(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Body() dto: RunQuery,
  ) {
    return this.service.prepare(req.actor.id, tenant, dto);
  }
  @Get('')
  @ApiOperation({ summary: 'Daily preparation totals and filtered stops' })
  list(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Query() dto: RunQuery,
  ) {
    return this.service.list(req.actor.id, tenant, dto);
  }
  @Post('mark')
  @ApiOperation({
    summary: 'Apply up to 20 idempotent delivery decisions atomically',
  })
  mark(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Body() dto: Batch,
  ) {
    return this.service.mark(req.actor.id, tenant, dto);
  }
  @Get(':id/history')
  @ApiOperation({
    summary: 'View corrections and confirmation audit for a slot',
  })
  history(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.history(req.actor.id, tenant, id);
  }
  @Get('routes')
  @ApiOperation({ summary: 'List ordered routes and available customers' })
  routes(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
  ) {
    return this.service.routes(req.actor.id, tenant);
  }
  @Post('routes')
  @ApiOperation({ summary: 'Save or archive an ordered delivery route' })
  saveRoute(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Body() dto: RouteDto,
  ) {
    return this.service.saveRoute(req.actor.id, tenant, dto);
  }
}
