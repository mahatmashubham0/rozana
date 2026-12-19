import { Global, Module } from '@nestjs/common';
import { Database } from './services/database.service';
import { TenantAccess } from './services/tenant-access.service';
@Global()
@Module({
  providers: [Database, TenantAccess],
  exports: [Database, TenantAccess],
})
export class DbModule {}
