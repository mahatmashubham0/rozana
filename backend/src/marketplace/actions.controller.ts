import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiCookieAuth,
  ApiConsumes,
  ApiBody,
  ApiOperation,
  ApiParam,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthRequest, Sessions } from '../auth/services/sessions.service';
import { CheckoutService, PublishingService } from './services';
import { PublishDto, StoreSlugDto, SubscribeDto, DecisionDto } from './dto';
const photo = (data: Buffer) =>
  new StreamableFile(data, { type: 'image/webp', length: data.length });
@ApiTags('Public marketplace')
@Controller('public/images')
export class PublicImageController {
  constructor(private publishing: PublishingService) {}
  @Get(':id')
  @ApiOperation({
    summary: 'Optimized photo attached to an active public storefront',
  })
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return photo(await this.publishing.photo(id));
  }
}
@ApiTags('Vendor marketplace')
@UseGuards(Sessions)
@ApiCookieAuth()
@ApiParam({ name: 'tenantId', format: 'uuid' })
@Controller('vendors/:tenantId/marketplace')
export class PublishingController {
  constructor(
    private publishing: PublishingService,
    private orders: CheckoutService,
  ) {}
  @Get()
  @ApiOperation({
    summary: 'Owner settings, available plans, areas and weekly menus',
  })
  editor(@Req() r: AuthRequest, @Param('tenantId', ParseUUIDPipe) t: string) {
    return this.publishing.editor(r.actor.id, t);
  }
  @Put()
  @ApiOperation({
    summary:
      'Owner approves and publishes the selected profile, areas, plans and menu',
  })
  publish(
    @Req() r: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) t: string,
    @Body() b: PublishDto,
  ) {
    return this.publishing.publish(r.actor.id, t, b);
  }
  @Delete()
  @ApiOperation({ summary: 'Unpublish and preserve storefront settings' })
  pause(@Req() r: AuthRequest, @Param('tenantId', ParseUUIDPipe) t: string) {
    return this.publishing.pause(r.actor.id, t);
  }
  @Post('images')
  @Throttle({ default: { limit: 16, ttl: 60000 } })
  @ApiOperation({ summary: 'Owner uploads a photo up to 3 MiB' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { photo: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: { fileSize: 3 * 1024 * 1024, files: 1, fields: 0 },
    }),
  )
  upload(
    @Req() r: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) t: string,
    @UploadedFile() f: { buffer: Buffer },
  ) {
    return this.publishing.upload(r.actor.id, t, f);
  }
  @Get('images/:id')
  @ApiOperation({ summary: 'Owner preview for uploaded images' })
  async image(
    @Req() r: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) t: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return photo(await this.publishing.photo(id, r.actor.id, t));
  }
  @Get('requests')
  @ApiOperation({
    summary: 'Pending subscription requests for the current business',
  })
  inbox(@Req() r: AuthRequest, @Param('tenantId', ParseUUIDPipe) t: string) {
    return this.orders.inbox(r.actor.id, t);
  }
  @Post('requests/:id')
  @ApiOperation({
    summary:
      'Reject a request or create one subscription under the existing payment and schedule rules',
  })
  decide(
    @Req() r: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) t: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: DecisionDto,
  ) {
    return this.orders.decide(r.actor.id, t, id, b.decision === 'APPROVE');
  }
}
@ApiTags('Customer marketplace')
@UseGuards(Sessions)
@ApiCookieAuth()
@Controller('marketplace')
export class CheckoutController {
  constructor(private orders: CheckoutService) {}
  @Get('outcomes/:tenantId')
  @ApiOperation({
    summary:
      'Confirmed subscription starts and posted receipts for my active customer connection. No amounts or contact information.',
  })
  outcomes(
    @Req() r: AuthRequest,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
  ) {
    return this.orders.outcomes(r.actor.id, tenantId);
  }
  @Get('favorites')
  @ApiOperation({ summary: 'My saved public vendor slugs' })
  favorites(@Req() r: AuthRequest) {
    return this.orders.favorites(r.actor.id);
  }
  @Put('favorites/:slug')
  @ApiOperation({ summary: 'Save a vendor once' })
  save(@Req() r: AuthRequest, @Param() p: StoreSlugDto) {
    return this.orders.save(r.actor.id, p.slug, true);
  }
  @Delete('favorites/:slug')
  @ApiOperation({ summary: 'Remove a saved vendor' })
  remove(@Req() r: AuthRequest, @Param() p: StoreSlugDto) {
    return this.orders.save(r.actor.id, p.slug, false);
  }
  @Get('requests')
  @ApiOperation({ summary: 'My recent subscription requests and decisions' })
  requests(@Req() r: AuthRequest) {
    return this.orders.mine(r.actor.id);
  }
  @Get(':slug/context')
  @ApiOperation({
    summary: 'My saved addresses and connection status for a published vendor',
  })
  context(@Req() r: AuthRequest, @Param() p: StoreSlugDto) {
    return this.orders.context(r.actor.id, p.slug);
  }
  @Post(':slug/join')
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  @ApiOperation({
    summary: 'Request a vendor connection without exposing an invitation code',
  })
  join(@Req() r: AuthRequest, @Param() p: StoreSlugDto) {
    return this.orders.submit(r.actor.id, p.slug);
  }
  @Post(':slug/requests')
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Confirm address, payment method, schedule and price for vendor review',
  })
  subscribe(
    @Req() r: AuthRequest,
    @Param() p: StoreSlugDto,
    @Body() b: SubscribeDto,
  ) {
    return this.orders.submit(r.actor.id, p.slug, b);
  }
}
