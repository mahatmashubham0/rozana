import type { Prisma } from '@prisma/client';
import type { VendorDto } from '../onboarding/dto';
type Tx = Prisma.TransactionClient;
// PostgreSQL primitives for auth serialization and privileged workspace discovery.
export const lockAccount = (tx: Tx, userId: string) =>
  tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId}::uuid FOR UPDATE`;
type Workspace = {
  id: string;
  name: string;
  kind: 'CUSTOMER' | 'VENDOR';
  status: string;
};
export const listWorkspaces = (tx: Tx) =>
  tx.$queryRaw<Workspace[]>`SELECT * FROM public.my_workspaces()`;
export const openBusiness = (
  tx: Tx,
  b: VendorDto,
  code: string,
) => tx.$queryRaw<{ id: string | null }[]>`
       SELECT public.open_tiffin_business(${b.businessName},${b.name},${b.phone},${b.address},${b.area ?? null},${b.city},${b.gstNumber ?? null},${b.upiId ?? null},${code}) AS id`;
export const requestLink = (tx: Tx, code: string) =>
  tx.$queryRaw<
    { ok: boolean }[]
  >`SELECT public.request_vendor_link(${code.toUpperCase()}) AS ok`;
