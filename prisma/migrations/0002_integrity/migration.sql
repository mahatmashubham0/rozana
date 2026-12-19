BEGIN;
ALTER TABLE "OpeningUsage" ADD CONSTRAINT "valid_usage"
  CHECK ("consumedUnits" >= 0 AND "consumedUnits" <= "totalUnits");
ALTER TABLE "HistoricalPayment" ADD CONSTRAINT "positive_receipt" CHECK (amount > 0);
ALTER TABLE "Payment" ADD CONSTRAINT "live_payment"
  CHECK ("paidOn" >= "liveFrom" AND amount > 0);
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "positive_allocation" CHECK (amount > 0);
ALTER TABLE "Charge" ADD CONSTRAINT "live_charge"
  CHECK ("serviceDate" >= "liveFrom" AND quantity > 0
    AND (kind <> 'DELIVERY' OR "deliveryId" IS NOT NULL)
    AND (kind <> 'PLAN_PERIOD' OR "subscriptionId" IS NOT NULL));
ALTER TABLE "Invoice" ADD CONSTRAINT "live_period"
  CHECK ("periodEnd" >= "periodStart" AND "periodStart" >= "liveFrom");
ALTER TABLE "Subscription" ADD CONSTRAINT "valid_subscription"
  CHECK ("originalStart" <= "originalEnd" AND "originalStart" <= "effectiveEnd" AND "originalStart" <= "billedThroughAtOpening");
ALTER TABLE "CustomerLink" ADD CONSTRAINT "active_link_has_customer"
  CHECK (status <> 'ACTIVE' OR "customerId" IS NOT NULL);
ALTER TABLE "ServiceSlot" ADD CONSTRAINT "valid_slot" CHECK ("startMinute" BETWEEN 0 AND 1439);
ALTER TABLE "Schedule" ADD CONSTRAINT "iso_weekday" CHECK (weekday BETWEEN 1 AND 7);
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "valid_leave"
  CHECK ("startsOn" <= "endsOn" AND "extensionDays" >= 0);
ALTER TABLE "TenantPolicy" ADD CONSTRAINT "valid_policy" CHECK (
  ("skipMode" = 'DISABLED' AND "leadMinutes" IS NULL AND "clockMinute" IS NULL AND "daysBefore" IS NULL
   OR "skipMode" = 'BEFORE_SLOT' AND "leadMinutes" IS NOT NULL AND "leadMinutes" >= 0
     AND "clockMinute" IS NULL AND "daysBefore" IS NULL
   OR "skipMode" = 'LOCAL_CLOCK' AND "leadMinutes" IS NULL AND "clockMinute" IS NOT NULL
     AND "clockMinute" BETWEEN 0 AND 1439 AND "daysBefore" IS NOT NULL AND "daysBefore" >= 0)
  AND COALESCE("leaveNoticeHours",0) >= 0 AND COALESCE("maxLeaveDays",1) > 0
  AND COALESCE("extensionLimitDays",0) >= 0
);

-- These constraints extend what Prisma can represent. Use migrate deploy, not db push.
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE UNIQUE INDEX "email_case_insensitive" ON "User" (lower(email));
ALTER TABLE "User" ADD CHECK (email = btrim(email) AND email <> '');
ALTER TABLE "Session" ADD CHECK ("expiresAt" > "createdAt");
ALTER TABLE "PasswordResetToken" ADD CHECK ("expiresAt" > "createdAt");
ALTER TABLE "Invite" ADD CHECK ("expiresAt" > "createdAt" AND
  (status = 'CLAIMED') = ("claimedAt" IS NOT NULL AND "claimedById" IS NOT NULL)
  AND ("claimedAt" IS NULL OR "claimedAt" < "expiresAt"));
ALTER TABLE "HistoricalPayment" ADD CHECK ("paidOn" < "liveFrom");
ALTER TABLE "HistoricalDelivery" ADD CHECK ("serviceDate" < "liveFrom" AND quantity > 0 AND "unitRate" >= 0);
ALTER TABLE "Service" ADD CHECK ("quantityStep" > 0 AND "baseRate" >= 0);
ALTER TABLE "Plan" ADD CHECK (price >= 0 AND "includedUnits" > 0 AND
  (pricing <> 'PREPAID_UNITS' OR "includedUnits" IS NOT NULL));
ALTER TABLE "PlanItem" ADD CHECK (quantity > 0 AND "unitRate" >= 0);
ALTER TABLE "Subscription" ADD CHECK ("agreedPrice" >= 0 AND "includedUnits" > 0
  AND (pricing <> 'PREPAID_UNITS' OR "includedUnits" IS NOT NULL)
  AND "renewedFromId" <> id);
ALTER TABLE "SubscriptionItem" ADD CHECK (quantity > 0 AND "unitRate" >= 0);
ALTER TABLE "SubscriptionEvent" ADD CHECK ((action = 'SKIP') = ("occurrenceId" IS NOT NULL));
ALTER TABLE "Occurrence" ADD CHECK ("plannedQuantity" > 0);
ALTER TABLE "QuantityRequest" ADD CHECK ("requestedQuantity" > "originalQuantity" AND "originalQuantity" > 0);
CREATE UNIQUE INDEX "one_pending_quantity_request" ON "QuantityRequest" ("tenantId","occurrenceId") WHERE status = 'PENDING';
ALTER TABLE "RouteStop" ADD CHECK (position >= 0);
ALTER TABLE "Delivery" ADD CHECK ("actualQuantity" > 0 AND "unitRate" >= 0
  AND "unitsDebited" BETWEEN 0 AND "actualQuantity" AND btrim("operationKey") <> '');
ALTER TABLE "Charge" ADD CHECK (
  btrim("sourceKey") <> '' AND "unitRate" >= 0
  AND amount = CASE WHEN kind = 'DISCOUNT' THEN -round(quantity * "unitRate", 2) ELSE round(quantity * "unitRate", 2) END
  AND ("deliveryId" IS NULL OR ("subscriptionId" IS NOT NULL AND kind IN ('DELIVERY','EXTRA')))
  AND (kind = 'PLAN_PERIOD') = ("periodEnd" IS NOT NULL)
  AND "periodEnd" >= "serviceDate"
);
-- Adjacent billing periods are allowed. Overlapping periods, even with different import keys, are not.
ALTER TABLE "Charge" ADD CONSTRAINT "no_overlapping_periods" EXCLUDE USING gist (
  "tenantId" WITH =, "subscriptionId" WITH =, daterange("serviceDate","periodEnd",'[]') WITH &&
) WHERE (kind = 'PLAN_PERIOD');
ALTER TABLE "Payment" ADD CHECK (btrim("operationKey") <> '' AND btrim("externalTransactionId") <> '');
ALTER TABLE "Refund" ADD CHECK (amount > 0 AND btrim("operationKey") <> '');
ALTER TABLE "Expense" ADD CHECK (amount > 0);
ALTER TABLE "SaasPlan" ADD CHECK (price >= 0);
ALTER TABLE "TenantSubscription" ADD CHECK ("endsAt" > "startsAt");
ALTER TABLE "SaasInvoice" ADD CHECK (amount >= 0);
ALTER TABLE "SaasPayment" ADD CHECK (amount > 0);

-- Freeze historical evidence. Corrections are new financial entries, never silent rewrites.
CREATE FUNCTION protect_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND TG_NARGS > 0 THEN
    IF (to_jsonb(NEW) - TG_ARGV) = (to_jsonb(OLD) - TG_ARGV) THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'Protected historical record: %', TG_TABLE_NAME USING ERRCODE = '23514';
END $$;
DO $$
DECLARE n text;
BEGIN
  FOREACH n IN ARRAY ARRAY['OpeningBalance','OpeningUsage','HistoricalPayment','HistoricalDelivery',
      'Delivery','Payment','Refund','PaymentAllocation','AuditLog','SubscriptionEvent','SaasPayment']
  LOOP
    EXECUTE format('CREATE TRIGGER protect_row BEFORE DELETE OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION protect_history()',n);
  END LOOP;
END $$;
CREATE TRIGGER protect_row BEFORE DELETE OR UPDATE ON "Charge" FOR EACH ROW
  EXECUTE FUNCTION protect_history('invoiceId','updatedAt');
CREATE TRIGGER protect_row BEFORE DELETE OR UPDATE ON "Invoice" FOR EACH ROW
  EXECUTE FUNCTION protect_history('status','pdfUrl','updatedAt');
CREATE TRIGGER protect_row BEFORE DELETE OR UPDATE ON "Subscription" FOR EACH ROW
  EXECUTE FUNCTION protect_history('status','effectiveEnd','updatedAt');
CREATE TRIGGER protect_row BEFORE UPDATE OF "liveFrom" ON "Customer" FOR EACH ROW
  WHEN (OLD."liveFrom" IS DISTINCT FROM NEW."liveFrom") EXECUTE FUNCTION protect_history();

CREATE FUNCTION check_cutover() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE contract "Subscription"%ROWTYPE;
DECLARE boundary date;
BEGIN
  IF NEW."subscriptionId" IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO STRICT contract FROM "Subscription"
    WHERE "tenantId" = NEW."tenantId" AND id = NEW."subscriptionId";
  SELECT "liveFrom" INTO STRICT boundary FROM "Customer"
    WHERE "tenantId" = NEW."tenantId" AND id = contract."customerId";
  IF NEW."serviceDate" < greatest(boundary, contract."originalStart") THEN
    RAISE EXCEPTION 'Use historical records before activation' USING ERRCODE = '23514';
  END IF;
  IF TG_TABLE_NAME = 'Charge' THEN
    IF (NEW.kind IN ('PLAN_PERIOD','DELIVERY') AND NEW."serviceDate" <= contract."billedThroughAtOpening")
      OR (NEW.kind = 'DELIVERY' AND contract.pricing <> 'PER_DELIVERY')
      OR (NEW.kind = 'PLAN_PERIOD' AND contract.pricing = 'PER_DELIVERY') THEN
      RAISE EXCEPTION 'Covered period or incompatible pricing' USING ERRCODE = '23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'Delivery' THEN
    IF NEW."stopId" IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM "RouteStop" WHERE "tenantId" = NEW."tenantId" AND id = NEW."stopId"
        AND "customerId" = contract."customerId") THEN
      RAISE EXCEPTION 'Wrong route customer' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cutover BEFORE INSERT ON "Charge" FOR EACH ROW EXECUTE FUNCTION check_cutover();
CREATE TRIGGER cutover BEFORE INSERT ON "Delivery" FOR EACH ROW EXECUTE FUNCTION check_cutover();
CREATE TRIGGER cutover BEFORE INSERT OR UPDATE ON "Occurrence" FOR EACH ROW EXECUTE FUNCTION check_cutover();

-- Do not allow concurrent allocations/refunds to overdraw a payment or overpay an invoice.
CREATE FUNCTION check_allocation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE available numeric;
DECLARE due numeric;
BEGIN
  SELECT amount INTO STRICT available FROM "Payment"
    WHERE "tenantId" = NEW."tenantId" AND id = NEW."paymentId" FOR UPDATE;
  IF NEW.amount + (SELECT coalesce(sum(amount),0) FROM "PaymentAllocation"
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
    IF NEW.amount + (SELECT coalesce(sum(amount),0) FROM "PaymentAllocation"
      WHERE "tenantId" = NEW."tenantId" AND "customerId" = NEW."customerId" AND "invoiceId" = NEW."invoiceId") > due THEN
      RAISE EXCEPTION 'Allocation exceeds invoice' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER balance BEFORE INSERT ON "PaymentAllocation" FOR EACH ROW EXECUTE FUNCTION check_allocation();
CREATE TRIGGER balance BEFORE INSERT ON "Refund" FOR EACH ROW EXECUTE FUNCTION check_allocation();

-- A posted line may be attached to one draft exactly once. Issued statements retain their lines.
CREATE FUNCTION guard_invoice_line() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."invoiceId" IS NOT NULL
     AND NEW."invoiceId" IS DISTINCT FROM OLD."invoiceId" THEN
    RAISE EXCEPTION 'Cannot move a posted invoice line' USING ERRCODE = '23514';
  END IF;
  IF NEW."invoiceId" IS NOT NULL THEN
    PERFORM 1 FROM "Invoice" WHERE "tenantId" = NEW."tenantId" AND id = NEW."invoiceId"
      AND "customerId" = NEW."customerId" AND status = 'DRAFT'
      AND NEW."serviceDate" BETWEEN "periodStart" AND "periodEnd" FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Line must belong to this draft period' USING ERRCODE = '23514'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER draft_line BEFORE INSERT OR UPDATE OF "invoiceId" ON "Charge"
  FOR EACH ROW EXECUTE FUNCTION guard_invoice_line();

-- Credit consumption is serialized on the contract. A skipped meal creates no debit.
CREATE FUNCTION check_opening_or_debit() RETURNS trigger LANGUAGE plpgsql AS $$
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
    SELECT coalesce(sum("unitsDebited"),0) INTO used FROM "Delivery"
      WHERE "tenantId" = NEW."tenantId" AND "subscriptionId" = NEW."subscriptionId";
    IF allowance IS NULL OR used + NEW."unitsDebited" + coalesce((
      SELECT "consumedUnits" FROM "OpeningUsage" WHERE "tenantId" = NEW."tenantId" AND "subscriptionId" = NEW."subscriptionId"
    ),0) > allowance THEN
      RAISE EXCEPTION 'Insufficient included units' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER unit_limit BEFORE INSERT ON "Delivery" FOR EACH ROW
  WHEN (NEW."unitsDebited" > 0) EXECUTE FUNCTION check_opening_or_debit();
CREATE TRIGGER opening_limit BEFORE INSERT ON "OpeningUsage" FOR EACH ROW
  EXECUTE FUNCTION check_opening_or_debit();

-- Block PostgreSQL numeric NaN, which would otherwise pass some positive-value checks.
DO $$
DECLARE col record;
BEGIN
  FOR col IN SELECT table_name,column_name FROM information_schema.columns
    WHERE table_schema='public' AND data_type='numeric' AND table_name IN
      ('Service','Plan','PlanItem','Subscription','SubscriptionItem','OpeningUsage','Occurrence',
       'QuantityRequest','Delivery','Charge','Payment','PaymentAllocation','OpeningBalance',
       'HistoricalPayment','HistoricalDelivery','Refund','Expense','SaasPlan','SaasInvoice','SaasPayment')
  LOOP
    EXECUTE format('ALTER TABLE %I ADD CHECK (%I <> ''NaN''::numeric)',col.table_name,col.column_name);
  END LOOP;
END $$;
COMMIT;
