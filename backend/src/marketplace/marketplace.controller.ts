import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Query,
  Param,
} from '@nestjs/common';
import { ApiOperation, ApiTags, ApiOkResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { MarketplaceService, DiscoveryService } from './services';
import {
  BrowseDto,
  IndexDto,
  PlacesDto,
  ShopPathDto,
  CoordinatesDto,
  LocationSearchDto,
} from './dto';
@ApiTags('Public marketplace')
@Controller('public')
export class MarketplaceController {
  constructor(
    private market: MarketplaceService,
    private discovery: DiscoveryService,
  ) {}
  @Get('pages')
  @Throttle({ default: { limit: 90, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Cursor page of live, non-demo public storefront paths for the sitemap',
  })
  pages(@Query() q: IndexDto) {
    return this.discovery.pages(q.after);
  }

  @Get('places')
  @Throttle({ default: { limit: 90, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Delivery localities with at least one public offer, grouped by service',
  })
  places(@Query() q: PlacesDto) {
    return this.discovery.places(q.category);
  }

  @Get('vendors')
  @Throttle({ default: { limit: 90, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Browse the published directory. City and area are paired slugs. Prices are per matching plan.',
  })
  @ApiOkResponse({
    description:
      'Page of matching vendors, distance in metres when scoped, resolved area and total.',
  })
  vendors(@Query() q: BrowseDto) {
    return this.discovery.list(q);
  }

  @Get('vendors/:category/:city/:area/:slug')
  @ApiOperation({
    summary:
      'Approved storefront, live plans, service areas, menu and verified reviews',
  })
  @ApiOkResponse({
    description:
      'Published fields only. Unavailable or mismatched paths return 404.',
  })
  storefront(@Param() path: ShopPathDto) {
    return this.discovery.detail(path);
  }
  @Get('categories')
  @ApiOperation({
    summary: 'Published service categories, including planned services',
  })
  @ApiOkResponse({
    description:
      'Public labels, paths, image keys and enabled states in display order.',
  })
  @Header('Cache-Control', 'public, max-age=60, s-maxage=300')
  categories() {
    return this.market.categories();
  }
  @Get('locations/search')
  @ApiOperation({
    summary: 'Find locality suggestions by city, area, state or PIN code',
  })
  @ApiOkResponse({
    description:
      'Up to eight locality records. A suggestion does not imply delivery availability.',
  })
  @Throttle({ default: { limit: 90, ttl: 60000 } })
  search(@Query() dto: LocationSearchDto) {
    return this.market.search(dto.q);
  }
  @Post('locations/nearby')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Suggest nearby localities without retaining browser coordinates',
  })
  @ApiOkResponse({
    description:
      'Up to five reference points within five kilometres, nearest first.',
  })
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  nearby(@Body() d: CoordinatesDto) {
    return this.market.nearby(d);
  }
}
