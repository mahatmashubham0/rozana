import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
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
  CreateServiceDto,
  ListPlansDto,
  SavePlanDto,
  UpdateSlotsDto,
} from './dto';
import { CatalogService, PlansService } from './services';

@ApiTags('Subscription plans & catalog')
@ApiCookieAuth()
@ApiParam({ name: 'tenantId', format: 'uuid' })
@ApiResponse({
  status: 400,
  description: 'Invalid plan, slot or service input.',
})
@ApiResponse({ status: 401, description: 'Sign in required.' })
@ApiResponse({
  status: 403,
  description: 'Active owner or manager membership required.',
})
@ApiResponse({ status: 404, description: 'Plan or catalog item not found.' })
@UseGuards(Sessions)
@Controller('vendors/:tenantId')
export class PlansController {
  constructor(
    private catalog: CatalogService,
    private plans: PlansService,
  ) { }

  @Get('catalog')
  @ApiOperation({
    summary:
      'List business types (Tiffin enabled; Milk and RO Water disabled), services and meal slots',
  })
  getCatalog(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
  ) {
    return this.catalog.getCatalog(req.actor.id, tenantId);
  }

  @Post('catalog/bootstrap')
  @ApiOperation({
    summary:
      'Initialize default Tiffin meal service and Breakfast/Lunch/Dinner slots',
  })
  bootstrap(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
  ) {
    return this.catalog.bootstrap(req.actor.id, tenantId);
  }

  @Put('catalog/slots')
  @ApiOperation({ summary: 'Create or update meal slot start times' })
  saveSlots(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: UpdateSlotsDto,
  ) {
    return this.catalog.saveSlots(req.actor.id, tenantId, body);
  }

  @Post('catalog/services')
  @ApiOperation({ summary: 'Add a service under an enabled business type' })
  createService(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: CreateServiceDto,
  ) {
    return this.catalog.createService(req.actor.id, tenantId, body);
  }

  @Get('plans')
  @ApiOperation({ summary: 'List subscription and meal plans with filters' })
  listPlans(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query() query: ListPlansDto,
  ) {
    return this.plans.list(req.actor.id, tenantId, query);
  }

  @Post('plans')
  @ApiOperation({
    summary:
      'Create a daily, weekly, monthly or custom plan for individual or combined meal slots',
  })
  createPlan(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: SavePlanDto,
  ) {
    return this.plans.create(req.actor.id, tenantId, body);
  }

  @Get('plans/:id')
  @ApiOperation({ summary: 'View plan details and items' })
  getPlan(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.plans.get(req.actor.id, tenantId, id);
  }

  @Put('plans/:id')
  @ApiOperation({
    summary:
      'Edit a plan template without altering existing customer subscription pricing',
  })
  editPlan(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SavePlanDto,
  ) {
    return this.plans.edit(req.actor.id, tenantId, id, body);
  }

  @Patch('plans/:id/archive')
  @ApiOperation({
    summary: 'Archive a plan while keeping existing subscriptions active',
  })
  archivePlan(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.plans.archive(req.actor.id, tenantId, id, true);
  }

  @Patch('plans/:id/restore')
  @ApiOperation({ summary: 'Restore an archived plan' })
  restorePlan(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.plans.archive(req.actor.id, tenantId, id, false);
  }
}
