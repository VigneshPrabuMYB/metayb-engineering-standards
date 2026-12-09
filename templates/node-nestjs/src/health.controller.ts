import { Controller, Get } from '@nestjs/common';
import { Public } from './core';

/** Liveness check for load balancers. Public by design: it returns no data. */
@Controller('health')
export class HealthController {
  @Get()
  @Public()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
