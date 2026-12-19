BEGIN;
ALTER TYPE "UnitKind" ADD VALUE 'RESTORE';
ALTER TABLE "Route" ADD COLUMN "archivedAt" timestamptz(3);
ALTER TABLE "RouteStop" ADD COLUMN "removedAt" timestamptz(3);
ALTER TABLE "Occurrence" ADD COLUMN revision integer NOT NULL DEFAULT 0 CHECK(revision<=0),
 ADD COLUMN "rateSnapshot" numeric(16,2) CHECK ("rateSnapshot">=0), ADD COLUMN "cancellationReason" text;
CREATE UNIQUE INDEX "Occurrence_tenantId_itemId_serviceDate_revision_key" ON "Occurrence"("tenantId","itemId","serviceDate",revision);
DROP INDEX "Occurrence_tenantId_itemId_serviceDate_key";
ALTER TABLE "AuditLog" ADD COLUMN "operationKey" text;
CREATE UNIQUE INDEX "AuditLog_tenantId_operationKey_key" ON "AuditLog"("tenantId","operationKey");
CREATE POLICY operations_audit ON "AuditLog" FOR INSERT WITH CHECK (
 "tenantId"=current_vendor_id() AND "actorId"=current_actor_id() AND (SELECT current_vendor_role()) IN ('OWNER','MANAGER')
 AND "entityType" IN ('Dispatch','Route'));
-- Preserve the immutable original debit. Only an offsetting positive entry can restore units.
ALTER TABLE "UnitEntry" DROP CONSTRAINT "UnitEntry_check";
ALTER TABLE "UnitEntry" ADD CHECK (
 btrim(reason) <> '' AND "extraPaise" >= 0 AND units <> 0 AND
 (kind::text IN ('GRANT','CARRY','RESERVE','RESTORE') AND units>0 OR
  kind IN ('CONSUME','RELEASE','EXPIRE') AND units<0 OR kind='ADJUST') AND
 (kind='CONSUME')=("deliveryId" IS NOT NULL) AND
 (kind::text IN ('CONSUME','RESERVE','RELEASE','RESTORE'))=("occurrenceId" IS NOT NULL)
);
CREATE UNIQUE INDEX one_restore_per_occurrence ON "UnitEntry"("tenantId","occurrenceId") WHERE kind NOT IN ('CONSUME','RESERVE','RELEASE') AND "occurrenceId" IS NOT NULL;
CREATE OR REPLACE FUNCTION check_opening_or_debit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE allowance numeric;
DECLARE used numeric;
BEGIN
  SELECT "includedUnits" INTO STRICT allowance FROM "Subscription"
    WHERE "tenantId" = NEW."tenantId" AND id = NEW."subscriptionId" FOR UPDATE;
  IF TG_TABLE_NAME = 'OpeningUsage' THEN
    IF NEW."totalUnits" IS DISTINCT FROM allowance OR EXISTS (
      SELECT 1 FROM "Delivery" WHERE "tenantId" = NEW."tenantId" AND "subscriptionId" = NEW."subscriptionId"
    ) THEN RAISE EXCEPTION 'Opening usage must match the original allowance and precede live deliveries' USING ERRCODE = '23514'; END IF;
  ELSE
    SELECT coalesce(sum("unitsDebited"),0) INTO used FROM "Delivery" d
      WHERE EXISTS (SELECT 1 FROM "Occurrence" o WHERE o."tenantId"=d."tenantId" AND o.id=d."occurrenceId" AND o.revision=0) AND "tenantId" = NEW."tenantId" AND "subscriptionId" = NEW."subscriptionId";
    IF allowance IS NULL OR used + NEW."unitsDebited" + coalesce((
      SELECT "consumedUnits" FROM "OpeningUsage" WHERE "tenantId" = NEW."tenantId" AND "subscriptionId" = NEW."subscriptionId"
    ),0) > allowance THEN
      RAISE EXCEPTION 'Insufficient included units' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
COMMIT;
