BEGIN;
ALTER TABLE "TenantPolicy" ADD COLUMN "autoBilling" "Frequency" CHECK ("autoBilling" <> 'ONE_TIME');
ALTER TABLE "Invoice" ADD COLUMN "appliedCredit" numeric(16,2) NOT NULL DEFAULT 0 CHECK ("appliedCredit" >= 0);
ALTER TABLE "PaymentAllocation" ADD COLUMN released numeric(16,2) NOT NULL DEFAULT 0 CHECK (released BETWEEN 0 AND amount);
-- The original allocated sum and posting remain immutable. Refunds release funds with an audit entry.
DROP TRIGGER protect_row ON "PaymentAllocation";
CREATE TRIGGER protect_row BEFORE DELETE OR UPDATE ON "PaymentAllocation" FOR EACH ROW
 EXECUTE FUNCTION protect_history('released','updatedAt');
CREATE TRIGGER monotone_release BEFORE UPDATE ON "PaymentAllocation" FOR EACH ROW WHEN (NEW.released < OLD.released) EXECUTE FUNCTION protect_history();
DROP TRIGGER protect_row ON "Invoice";
CREATE TRIGGER protect_row BEFORE DELETE OR UPDATE ON "Invoice" FOR EACH ROW
 EXECUTE FUNCTION protect_history('status','pdfUrl','appliedCredit','updatedAt');
CREATE OR REPLACE FUNCTION check_allocation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE available numeric;
DECLARE due numeric;
BEGIN
  SELECT amount INTO STRICT available FROM "Payment"
    WHERE "tenantId" = NEW."tenantId" AND id = NEW."paymentId" FOR UPDATE;
  IF NEW.amount + (SELECT coalesce(sum(amount-released),0) FROM "PaymentAllocation"
      WHERE "tenantId" = NEW."tenantId" AND "paymentId" = NEW."paymentId")
    + (SELECT coalesce(sum(amount),0) FROM "Refund"
      WHERE "tenantId" = NEW."tenantId" AND "paymentId" = NEW."paymentId") > available THEN
    RAISE EXCEPTION 'Payment already allocated or refunded' USING ERRCODE = '23514';
  END IF;
  IF TG_TABLE_NAME = 'PaymentAllocation' THEN
    PERFORM 1 FROM "Invoice" WHERE "tenantId" = NEW."tenantId" AND id = NEW."invoiceId"
      AND status IN ('ISSUED','PARTIAL') FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not payable' USING ERRCODE = '23514'; END IF;
    SELECT coalesce(sum(amount),0) INTO due FROM "Charge"
      WHERE "tenantId" = NEW."tenantId" AND "customerId" = NEW."customerId" AND "invoiceId" = NEW."invoiceId";
    IF NEW.amount + (SELECT coalesce(sum(amount-released),0) FROM "PaymentAllocation"
      WHERE "tenantId" = NEW."tenantId" AND "customerId" = NEW."customerId" AND "invoiceId" = NEW."invoiceId") > due THEN
      RAISE EXCEPTION 'Allocation exceeds invoice' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE POLICY own_allocation ON "PaymentAllocation" FOR SELECT USING ("tenantId"=current_vendor_id() AND "customerId"=(SELECT linked_customer_id()));
CREATE POLICY own_opening ON "OpeningBalance" FOR SELECT USING ("tenantId"=current_vendor_id() AND "customerId"=(SELECT linked_customer_id()));
CREATE POLICY own_previous ON "HistoricalPayment" FOR SELECT USING ("tenantId"=current_vendor_id() AND EXISTS (
 SELECT 1 FROM "OpeningBalance" o WHERE o.id="HistoricalPayment"."openingId" AND o."tenantId"="HistoricalPayment"."tenantId" AND o."customerId"=(SELECT linked_customer_id())));
CREATE POLICY billing_audit ON "AuditLog" FOR INSERT WITH CHECK (
 "tenantId"=current_vendor_id() AND "actorId"=current_actor_id() AND (SELECT current_vendor_role()) IN ('OWNER','MANAGER') AND "entityType"='Billing');
CREATE POLICY notify_connected ON "Notification" FOR INSERT WITH CHECK (
 "tenantId"=current_vendor_id() AND (SELECT current_vendor_role()) IN ('OWNER','MANAGER')
 AND EXISTS (SELECT 1 FROM "CustomerLink" c WHERE c."tenantId"="Notification"."tenantId" AND c."userId"="Notification"."userId" AND c.status='ACTIVE'));
COMMIT;
