import { databaseUrl } from "../../config";
import { Injectable, OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { PrismaClient, Prisma } from "@prisma/client";

@Injectable()
export class Database
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const url = databaseUrl;
    if (!url)
      throw Error("Missing APP_DATABASE_URL. Run npm run db:runtime first.");
    super({ datasourceUrl: url });
  }
  async onModuleInit() {
    const [role] = await this.$queryRaw<{ allowed: boolean }[]>`
      SELECT current_user='razona_runtime' AND NOT rolsuper AND NOT rolbypassrls
        AND NOT rolcreaterole AND NOT rolcreatedb
        AND row_security_active('"Tenant"') AND row_security_active('"Membership"') AS allowed
      FROM pg_roles WHERE rolname=current_user`;
    if (!role?.allowed)
      throw Error(
        "API requires a restricted razona_runtime connection with active RLS.",
      );
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }

  scoped<T>(
    actor: string,
    task: (tx: Prisma.TransactionClient) => Promise<T>,
    tenant = "",
    serializable = false,
  ) {
    return this.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.user_id',${actor},true),set_config('app.tenant_id',${tenant},true)`;
        return task(tx);
      },
      serializable
        ? { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        : undefined,
    );
  }
}
