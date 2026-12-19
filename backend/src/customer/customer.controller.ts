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
  ApiTags,
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
} from '@nestjs/swagger';
import { Sessions, AuthRequest } from '../auth/services/sessions.service';
import {
  ContactDto,
  CreateCustomerDto,
  ApproveDto,
  PageDto,
  HistoryDto,
  ListCustomerDto,
} from './dto';
import { CustomerService, ConnectionService, HistoryService } from './services';

@ApiTags('Customer CRM')
@ApiCookieAuth()
@ApiParam({
  name: 'tenantId',
  format: 'uuid',
  description: 'Business managed by the signed-in owner or manager.',
})
@ApiResponse({
  status: 400,
  description: 'Invalid fields, date sequence, quantities or opening values.',
})
@ApiResponse({ status: 401, description: 'Sign in required.' })
@ApiResponse({
  status: 403,
  description: 'Active owner or manager membership required.',
})
@ApiResponse({
  status: 404,
  description: 'Unavailable record, archive state or request.',
})
@ApiResponse({
  status: 409,
  description: 'Duplicate contact, ambiguous link or conflicting update.',
})
@UseGuards(Sessions)
@Controller('vendors/:tenantId/customers')
export class CustomerController {
  constructor(
    private customers: CustomerService,
    private connections: ConnectionService,
    private history: HistoryService,
  ) { }
  @Get()
  @ApiOperation({
    summary:
      'Search customers by contact, name or address. ALL excludes archived records.',
  })
  @ApiResponse({
    status: 200,
    description: 'Page of customer profiles with total, page, limit and items.',
  })
  list(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Query() query: ListCustomerDto,
  ) {
    return this.customers.list(req.actor.id, tenant, query);
  }

  @Post()
  @ApiOperation({
    summary:
      'Create a standalone profile or transactionally import one opening plan and its historical payments.',
  })
  @ApiResponse({
    status: 201,
    description:
      'Customer ID and, for imports, remainingUnits, openingBalance, pendingDues and advanceCredit.',
  })
  create(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Body() data: CreateCustomerDto,
  ) {
    return this.customers.create(req.actor.id, tenant, data);
  }
  @Get('requests')
  @ApiOperation({
    summary: 'List pending customers and possible matches in this vendor only.',
  })
  pending(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Query() query: PageDto,
  ) {
    return this.connections.pending(req.actor.id, tenant, query);
  }
  @Patch('requests/:id/approve')
  @ApiOperation({
    summary:
      'Approve once. Confirm customerId or use create=true for an unmatched person.',
  })
  approve(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: ApproveDto,
  ) {
    return this.connections.approve(req.actor.id, tenant, id, data);
  }
  @Patch('requests/:id/reject')
  @ApiOperation({
    summary: 'Reject a pending connection without removing a customer.',
  })
  reject(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.connections.reject(req.actor.id, tenant, id);
  }
  @Get(':id')
  @ApiOperation({
    summary:
      'Customer details, imported usage, opening position and current balance.',
  })
  profile(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.customers.get(req.actor.id, tenant, id);
  }
  @Get(':id/history')
  @ApiOperation({
    summary:
      'Read payment, subscription or delivery history including historical entries.',
  })
  records(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: HistoryDto,
  ) {
    return this.history.read(req.actor.id, tenant, id, query);
  }
  @Put(':id')
  @ApiOperation({
    summary: 'Replace contact details and future pricing defaults only.',
  })
  edit(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: ContactDto,
  ) {
    return this.customers.edit(req.actor.id, tenant, id, data);
  }
  @Patch(':id/archive')
  @ApiOperation({ summary: 'Archive and disconnect without deleting history.' })
  archive(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.customers.archive(req.actor.id, tenant, id, true);
  }
  @Patch(':id/restore')
  @ApiOperation({
    summary: 'Restore a profile. Account access requires fresh approval.',
  })
  restore(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenant: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.customers.archive(req.actor.id, tenant, id, false);
  }
}
