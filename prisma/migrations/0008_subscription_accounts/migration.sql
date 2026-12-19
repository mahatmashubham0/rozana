BEGIN;
-- CreateEnum
CREATE TYPE "UnitKind" AS ENUM ('GRANT', 'RESERVE', 'RELEASE', 'CONSUME', 'ADJUST', 'EXPIRE', 'CARRY');

-- CreateEnum
CREATE TYPE "Settlement" AS ENUM ('PENDING', 'SUCCESSFUL', 'FAILED');

-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "automaticUnits" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "creditPolicy" JSONB;

-- AlterTable
ALTER TABLE "PlanItem" ADD COLUMN     "credits" DECIMAL(12,3);

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "creditTerms" JSONB;

-- AlterTable
ALTER TABLE "SubscriptionItem" ADD COLUMN     "credits" DECIMAL(12,3);

-- CreateTable
CREATE TABLE "UnitEntry" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "serviceId" UUID NOT NULL,
    "unit" TEXT NOT NULL,
    "kind" "UnitKind" NOT NULL,
    "units" DECIMAL(12,3) NOT NULL,
    "extraPaise" BIGINT NOT NULL DEFAULT 0,
    "quantity" DECIMAL(12,3),
    "occurrenceId" UUID,
    "deliveryId" UUID,
    "serviceDate" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "operationKey" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" UUID,

    CONSTRAINT "UnitEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Installment" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "operationKey" TEXT NOT NULL,
    "amountPaise" BIGINT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT NOT NULL,
    "status" "Settlement" NOT NULL DEFAULT 'PENDING',
    "paymentId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMPTZ(3),
    "actorId" UUID NOT NULL,

    CONSTRAINT "Installment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UnitEntry_tenantId_subscriptionId_kind_idx" ON "UnitEntry"("tenantId", "subscriptionId", "kind");

-- CreateIndex
CREATE INDEX "UnitEntry_tenantId_customerId_createdAt_idx" ON "UnitEntry"("tenantId", "customerId", "createdAt");

-- CreateIndex
CREATE INDEX "UnitEntry_tenantId_serviceId_idx" ON "UnitEntry"("tenantId", "serviceId");

-- CreateIndex
CREATE INDEX "UnitEntry_actorId_idx" ON "UnitEntry"("actorId");

-- CreateIndex
CREATE UNIQUE INDEX "UnitEntry_tenantId_operationKey_key" ON "UnitEntry"("tenantId", "operationKey");

-- CreateIndex
CREATE UNIQUE INDEX "UnitEntry_tenantId_subscriptionId_serviceDate_deliveryId_key" ON "UnitEntry"("tenantId", "subscriptionId", "serviceDate", "deliveryId");

-- CreateIndex
CREATE INDEX "Installment_tenantId_subscriptionId_createdAt_idx" ON "Installment"("tenantId", "subscriptionId", "createdAt");

-- CreateIndex
CREATE INDEX "Installment_tenantId_status_idx" ON "Installment"("tenantId", "status");

-- CreateIndex
CREATE INDEX "Installment_actorId_idx" ON "Installment"("actorId");

-- CreateIndex
CREATE UNIQUE INDEX "Installment_tenantId_customerId_paymentId_key" ON "Installment"("tenantId", "customerId", "paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "Installment_tenantId_operationKey_key" ON "Installment"("tenantId", "operationKey");

-- AddForeignKey
ALTER TABLE "UnitEntry" ADD CONSTRAINT "UnitEntry_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "UnitEntry" ADD CONSTRAINT "UnitEntry_tenantId_customerId_subscriptionId_fkey" FOREIGN KEY ("tenantId", "customerId", "subscriptionId") REFERENCES "Subscription"("tenantId", "customerId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "UnitEntry" ADD CONSTRAINT "UnitEntry_tenantId_serviceId_fkey" FOREIGN KEY ("tenantId", "serviceId") REFERENCES "Service"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "UnitEntry" ADD CONSTRAINT "UnitEntry_tenantId_subscriptionId_serviceDate_occurrenceId_fkey" FOREIGN KEY ("tenantId", "subscriptionId", "serviceDate", "occurrenceId") REFERENCES "Occurrence"("tenantId", "subscriptionId", "serviceDate", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "UnitEntry" ADD CONSTRAINT "UnitEntry_tenantId_subscriptionId_serviceDate_deliveryId_fkey" FOREIGN KEY ("tenantId", "subscriptionId", "serviceDate", "deliveryId") REFERENCES "Delivery"("tenantId", "subscriptionId", "serviceDate", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Installment" ADD CONSTRAINT "Installment_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Installment" ADD CONSTRAINT "Installment_tenantId_customerId_subscriptionId_fkey" FOREIGN KEY ("tenantId", "customerId", "subscriptionId") REFERENCES "Subscription"("tenantId", "customerId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Installment" ADD CONSTRAINT "Installment_tenantId_customerId_paymentId_fkey" FOREIGN KEY ("tenantId", "customerId", "paymentId") REFERENCES "Payment"("tenantId", "customerId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;


ALTER TABLE "PlanItem" ADD CHECK (credits > 0);
ALTER TABLE "SubscriptionItem" ADD CHECK (credits > 0);
ALTER TABLE "UnitEntry" ADD CHECK (
  btrim(reason) <> '' AND "extraPaise" >= 0 AND units <> 0 AND
  (kind IN ('GRANT','CARRY','RESERVE') AND units > 0 OR
   kind IN ('CONSUME','RELEASE','EXPIRE') AND units < 0 OR kind = 'ADJUST') AND
  (kind = 'CONSUME') = ("deliveryId" IS NOT NULL) AND
  (kind IN ('CONSUME','RESERVE','RELEASE')) = ("occurrenceId" IS NOT NULL)
);
CREATE UNIQUE INDEX one_entitlement ON "UnitEntry" ("tenantId","subscriptionId",kind)
  WHERE kind IN ('GRANT','CARRY','EXPIRE');
ALTER TABLE "Installment" ADD CHECK (
  "amountPaise" > 0 AND btrim(reference) <> '' AND
  (status='SUCCESSFUL') = ("paymentId" IS NOT NULL) AND (status='PENDING') = ("decidedAt" IS NULL)
);
CREATE TRIGGER protect_row BEFORE DELETE OR UPDATE ON "UnitEntry" FOR EACH ROW EXECUTE FUNCTION protect_history();
CREATE TRIGGER final_payment BEFORE DELETE OR UPDATE ON "Installment" FOR EACH ROW
  WHEN (OLD.status <> 'PENDING') EXECUTE FUNCTION protect_history();
DO $$
DECLARE n text;
BEGIN
  FOREACH n IN ARRAY ARRAY['UnitEntry','Installment'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', n);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', n);
    EXECUTE format('CREATE POLICY vendor_scope ON %I USING ("tenantId"=current_vendor_id() AND (SELECT current_vendor_role()) IN (''OWNER'',''MANAGER''))', n);
  END LOOP;
  FOREACH n IN ARRAY ARRAY['UnitEntry','Installment','Payment','Charge'] LOOP
    EXECUTE format('CREATE POLICY own_account ON %I FOR SELECT USING ("tenantId"=current_vendor_id() AND "customerId"=(SELECT linked_customer_id()))',n);
  END LOOP;
END $$;
CREATE POLICY own_refund ON "Refund" FOR SELECT USING ("tenantId"=current_vendor_id() AND EXISTS (
 SELECT 1 FROM "Payment" p WHERE p.id="Refund"."paymentId" AND p."tenantId"="Refund"."tenantId" AND p."customerId"=(SELECT linked_customer_id())));
CREATE POLICY report_payment ON "Installment" FOR INSERT WITH CHECK (
 "tenantId"=current_vendor_id() AND "customerId"=(SELECT linked_customer_id()) AND "actorId"=current_actor_id() AND status='PENDING');
CREATE POLICY customer_reservation ON "UnitEntry" FOR INSERT WITH CHECK (
 "tenantId"=current_vendor_id() AND "customerId"=(SELECT linked_customer_id()) AND kind IN ('RESERVE','RELEASE') AND "extraPaise"=0);
CREATE POLICY customer_pause ON "SubscriptionEvent" FOR INSERT WITH CHECK (
 "tenantId"=current_vendor_id() AND action IN ('PAUSE','RESUME') AND EXISTS (
 SELECT 1 FROM "Subscription" s WHERE s.id="SubscriptionEvent"."subscriptionId" AND s."tenantId"="SubscriptionEvent"."tenantId" AND s."customerId"=(SELECT linked_customer_id())));
CREATE POLICY account_events ON "AuditLog" FOR INSERT WITH CHECK (
 "tenantId"=current_vendor_id() AND "actorId"=current_actor_id() AND "entityType"='SubscriptionAccount' AND
 ((SELECT current_vendor_role()) IN ('OWNER','MANAGER') OR
  (action IN ('SUBSCRIPTION_PAUSED','SUBSCRIPTION_RESUMED','PAYMENT_REPORTED') AND (SELECT linked_customer_id()) IS NOT NULL)));
COMMIT;

