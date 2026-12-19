import { Prisma, type UnitEntry } from '@prisma/client';
type Tx = Prisma.TransactionClient;
type Movement = Pick<UnitEntry, 'kind' | 'units' | 'extraPaise'>;
export function balance(rows: Movement[]) {
  let granted = 0,
    consumed = 0,
    reserved = 0,
    expired = 0,
    carried = 0,
    adjusted = 0,
    extra = 0n;
  for (const r of rows) {
    const n = r.units.mul(1000).toNumber();
    switch (r.kind) {
      case 'GRANT':
        granted += n;
        break;
      case 'CARRY':
        carried += n;
        break;
      case 'ADJUST':
        adjusted += n;
        break;
      case 'RESTORE':
        consumed -= n;
        extra -= r.extraPaise;
        break;
      case 'CONSUME':
        consumed -= n;
        extra += r.extraPaise;
        break;
      case 'EXPIRE':
        expired -= n;
        break;
      default:
        reserved += n;
    }
  }
  return {
    granted,
    consumed,
    reserved,
    expired,
    carried,
    adjusted,
    extra,
    remaining: granted + carried + adjusted - consumed - expired,
  };
}
export async function totals(tx: Tx, tenantId: string, ids: string[]) {
  const grouped = await tx.unitEntry.groupBy({
    by: ['subscriptionId', 'kind'],
    where: { tenantId, subscriptionId: { in: ids } },
    _sum: { units: true, extraPaise: true },
  });
  const map = new Map<string, Parameters<typeof balance>[0]>();
  for (const row of grouped) {
    const rows = map.get(row.subscriptionId) ?? [];
    rows.push({
      kind: row.kind,
      units: row._sum.units!,
      extraPaise: row._sum.extraPaise!,
    });
    map.set(row.subscriptionId, rows);
  }
  return new Map([...map].map(([id, rows]) => [id, balance(rows)]));
}
