import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  // Startup verifies database access and RLS. Routine probes let idle Postgres sleep.
  @Get()
  @SkipThrottle()
  @ApiOperation({ summary: 'API process liveness' })
  check() {
    return { status: 'ok' };
  }
}
