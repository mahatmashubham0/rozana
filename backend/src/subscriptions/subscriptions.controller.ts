import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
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
  CreateExtraMealDto,
  CreateHolidayDto,
  CreateLeaveRequestDto,
  CreateSubscriptionDto,
  ExtendSubscriptionDto,
  LifecycleDateDto,
  ListRequestsDto,
  ListSubscriptionsDto,
  QueryOccurrencesDto,
  RenewSubscriptionDto,
  UpdateSubscriptionScheduleDto,
  VendorSkipDto,
} from './dto';
import { RequestsService, SubscriptionsService } from './services';

@ApiTags('Subscriptions & lifecycle')
@ApiCookieAuth()
@ApiParam({ name: 'tenantId', format: 'uuid' })
@ApiResponse({ status: 400, description: 'Invalid dates, schedule or lifecycle state.' })
@ApiResponse({ status: 401, description: 'Sign in required.' })
@ApiResponse({ status: 403, description: 'Active owner or manager membership required.' })
@ApiResponse({ status: 404, description: 'Subscription, customer or request not found.' })
@ApiResponse({ status: 409, description: 'Overlapping schedule, duplicate renewal or pending request.' })
@UseGuards(Sessions)
@Controller('vendors/:tenantId')
export class SubscriptionsController {
  constructor(
    private subscriptions: SubscriptionsService,
    private requests: RequestsService,
  ) {}

  @Get('subscriptions')
  @ApiOperation({
    summary:
      'List subscriptions with status filters including EXPIRING and EXPIRED',
  })
  list(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query() query: ListSubscriptionsDto,
  ) {
    return this.subscriptions.list(req.actor.id, tenantId, query);
  }

  @Post('subscriptions')
  @ApiOperation({
    summary:
      'Assign a new subscription to a customer from a plan or with custom pricing, quantity, validity and schedule',
  })
  create(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: CreateSubscriptionDto,
  ) {
    return this.subscriptions.create(req.actor.id, tenantId, body);
  }

  @Post('subscriptions/sync-expired')
  @ApiOperation({
    summary: 'Mark active or paused subscriptions past their effective expiry as EXPIRED',
  })
  syncExpired(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
  ) {
    return this.subscriptions.syncExpired(req.actor.id, tenantId);
  }

  @Get('customers/:customerId/subscriptions')
  @ApiOperation({
    summary: 'List all subscriptions (including migrated) assigned to a customer',
  })
  forCustomer(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('customerId', ParseUUIDPipe) customerId: string,
  ) {
    return this.subscriptions.forCustomer(req.actor.id, tenantId, customerId);
  }

  @Get('subscriptions/:id')
  @ApiOperation({
    summary:
      'View subscription details, meal credits (total/consumed/remaining), upcoming schedule and event history',
  })
  get(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.subscriptions.get(req.actor.id, tenantId, id);
  }

  @Put('subscriptions/:id/schedule')
  @ApiOperation({
    summary:
      'Configure or update delivery slots and weekday schedules without altering historical contract pricing',
  })
  updateSchedule(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateSubscriptionScheduleDto,
  ) {
    return this.subscriptions.updateSchedule(req.actor.id, tenantId, id, body);
  }

  @Post('subscriptions/:id/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Activate a SCHEDULED subscription' })
  activate(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.subscriptions.activate(req.actor.id, tenantId, id);
  }

  @Post('subscriptions/:id/pause')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pause an ACTIVE subscription' })
  pause(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: LifecycleDateDto,
  ) {
    return this.subscriptions.pause(req.actor.id, tenantId, id, body);
  }

  @Post('subscriptions/:id/resume')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resume a PAUSED subscription' })
  resume(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: LifecycleDateDto,
  ) {
    return this.subscriptions.resume(req.actor.id, tenantId, id, body);
  }

  @Post('subscriptions/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an active, paused or scheduled subscription' })
  cancel(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: LifecycleDateDto,
  ) {
    return this.subscriptions.cancel(req.actor.id, tenantId, id, body);
  }

  @Post('subscriptions/:id/extend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Extend subscription expiry by a number of days' })
  extend(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ExtendSubscriptionDto,
  ) {
    return this.subscriptions.extend(req.actor.id, tenantId, id, body);
  }

  @Post('subscriptions/:id/renew')
  @ApiOperation({ summary: 'Renew a subscription as a new linked contract' })
  renew(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RenewSubscriptionDto,
  ) {
    return this.subscriptions.renew(req.actor.id, tenantId, id, body);
  }

  @Post('subscriptions/:id/skip')
  @ApiOperation({
    summary:
      'Skip an individual meal slot or date range while preserving meal credits and applying extension policy',
  })
  skip(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: VendorSkipDto,
  ) {
    return this.subscriptions.skip(req.actor.id, tenantId, id, body);
  }

  @Get('subscriptions/:id/occurrences')
  @ApiOperation({ summary: 'List scheduled meal occurrences in a date range' })
  occurrences(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryOccurrencesDto,
  ) {
    return this.subscriptions.getOccurrences(req.actor.id, tenantId, id, query);
  }

  @Post('subscriptions/:id/leave-requests')
  @ApiOperation({
    summary: 'Schedule a vacation or leave range for a subscription or slot',
  })
  createLeave(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateLeaveRequestDto,
  ) {
    return this.requests.createLeave(req.actor.id, tenantId, id, body);
  }

  @Post('subscriptions/:id/extra-meals')
  @ApiOperation({
    summary: 'Submit an extra meal request for a scheduled delivery date',
  })
  createExtraMeal(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateExtraMealDto,
  ) {
    return this.requests.createExtraMeal(req.actor.id, tenantId, id, body);
  }

  @Get('leave-requests')
  @ApiOperation({ summary: 'List vacation and leave requests' })
  listLeave(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query() query: ListRequestsDto,
  ) {
    return this.requests.listLeaveRequests(req.actor.id, tenantId, query);
  }

  @Patch('leave-requests/:id/approve')
  @ApiOperation({ summary: 'Approve a pending leave request and apply extension policy' })
  approveLeave(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.requests.approveLeave(req.actor.id, tenantId, id);
  }

  @Patch('leave-requests/:id/reject')
  @ApiOperation({ summary: 'Reject a pending leave request' })
  rejectLeave(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.requests.rejectLeave(req.actor.id, tenantId, id);
  }

  @Get('extra-meals')
  @ApiOperation({ summary: 'List extra meal quantity requests' })
  listExtraMeals(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query() query: ListRequestsDto,
  ) {
    return this.requests.listExtraMeals(req.actor.id, tenantId, query);
  }

  @Patch('extra-meals/:id/approve')
  @ApiOperation({
    summary: 'Approve an extra meal request (updates planned preparation count without charging)',
  })
  approveExtraMeal(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.requests.approveExtraMeal(req.actor.id, tenantId, id);
  }

  @Patch('extra-meals/:id/reject')
  @ApiOperation({ summary: 'Reject a pending extra meal request' })
  rejectExtraMeal(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.requests.rejectExtraMeal(req.actor.id, tenantId, id);
  }

  @Get('holidays')
  @ApiOperation({ summary: 'List scheduled vendor holidays' })
  listHolidays(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
  ) {
    return this.requests.listHolidays(req.actor.id, tenantId);
  }

  @Post('holidays')
  @ApiOperation({
    summary:
      'Schedule a vendor holiday (cancels affected deliveries without deducting credits and optionally extends expiry)',
  })
  createHoliday(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: CreateHolidayDto,
  ) {
    return this.requests.createHoliday(req.actor.id, tenantId, body);
  }

  @Delete('holidays/:id')
  @ApiOperation({ summary: 'Remove an upcoming vendor holiday' })
  deleteHoliday(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.requests.deleteHoliday(req.actor.id, tenantId, id);
  }
}

