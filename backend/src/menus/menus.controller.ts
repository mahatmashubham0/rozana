import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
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
  ApplyWeeklyMenuDto,
  QueryDailyMenuDto,
  SaveDailyMenuDto,
  SaveWeeklyMenuDto,
} from './dto';
import { MenusService } from './services';

@ApiTags('Menu management')
@ApiCookieAuth()
@ApiParam({ name: 'tenantId', format: 'uuid' })
@ApiResponse({ status: 400, description: 'Invalid menu data or date.' })
@ApiResponse({ status: 401, description: 'Sign in required.' })
@ApiResponse({
  status: 403,
  description: 'Active owner or manager membership required.',
})
@UseGuards(Sessions)
@Controller('vendors/:tenantId/menus')
export class MenusController {
  constructor(private menus: MenusService) { }

  @Get('daily')
  @ApiOperation({
    summary:
      'View daily Breakfast, Lunch and Dinner menus for a date (falls back to weekly templates)',
  })
  getDaily(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query() query: QueryDailyMenuDto,
  ) {
    return this.menus.getDaily(req.actor.id, tenantId, query);
  }

  @Put('daily')
  @ApiOperation({
    summary:
      'Save or replace a daily slot menu with Veg, Non-Veg or Custom dishes',
  })
  saveDaily(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: SaveDailyMenuDto,
  ) {
    return this.menus.saveDaily(req.actor.id, tenantId, body);
  }

  @Delete('daily/:id')
  @ApiOperation({
    summary:
      'Delete a daily menu override so the slot uses its weekly template',
  })
  deleteDaily(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.menus.deleteDaily(req.actor.id, tenantId, id);
  }

  @Get('weekly')
  @ApiOperation({ summary: 'List all 7-day weekly meal templates by slot' })
  getWeekly(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
  ) {
    return this.menus.getWeekly(req.actor.id, tenantId);
  }

  @Put('weekly')
  @ApiOperation({
    summary:
      'Save or replace a weekly template for a weekday (1–7) and meal slot',
  })
  saveWeekly(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: SaveWeeklyMenuDto,
  ) {
    return this.menus.saveWeekly(req.actor.id, tenantId, body);
  }

  @Post('apply-weekly')
  @ApiOperation({
    summary: 'Generate daily menus from weekly templates for a date range',
  })
  applyWeekly(
    @Req() req: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: ApplyWeeklyMenuDto,
  ) {
    return this.menus.applyWeekly(req.actor.id, tenantId, body);
  }
}

