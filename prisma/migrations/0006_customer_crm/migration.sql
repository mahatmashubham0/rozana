BEGIN;
-- Normalize Indian mobile numbers with and without the country prefix identically.
-- Keep previously stored display values intact, including for archived profiles.
ALTER TABLE "Customer"
  ADD COLUMN "unitRate" decimal(16,2) CHECK ("unitRate" > 0),
  ADD COLUMN "defaultQuantity" decimal(12,3) NOT NULL DEFAULT 1 CHECK ("defaultQuantity" > 0),
  ADD COLUMN "phoneKey" text GENERATED ALWAYS AS
    (nullif(regexp_replace(regexp_replace(phone, '[^0-9]', '', 'g'), '^91([0-9]{10})$', '\1'), '')) STORED,
  ADD COLUMN "emailKey" text GENERATED ALWAYS AS (nullif(lower(btrim(email)),'')) STORED;
CREATE UNIQUE INDEX "Customer_tenantId_phoneKey_key" ON "Customer" ("tenantId","phoneKey");
CREATE UNIQUE INDEX "Customer_tenantId_emailKey_key" ON "Customer" ("tenantId","emailKey");
CREATE INDEX "Customer_tenantId_archivedAt_createdAt_id_idx" ON "Customer" ("tenantId","archivedAt","createdAt",id);
CREATE INDEX "Customer_tenantId_area_idx" ON "Customer" ("tenantId",area);
ALTER TABLE "OpeningBalance" ADD COLUMN "priorBalance" decimal(16,2) NOT NULL DEFAULT 0;
-- CRM actions are written in the same transaction as their subject.
CREATE POLICY record_crm_event ON "AuditLog" FOR INSERT WITH CHECK (
 "tenantId"=current_vendor_id() AND "actorId"=current_actor_id()
 AND (SELECT current_vendor_role()) IN ('OWNER','MANAGER')
 AND "entityType"='Customer' AND action IN
 ('CUSTOMER_ADDED','CUSTOMER_IMPORTED','CUSTOMER_UPDATED','CUSTOMER_ARCHIVED','CUSTOMER_RESTORED','JOIN_APPROVED','JOIN_REJECTED'));
COMMIT;
