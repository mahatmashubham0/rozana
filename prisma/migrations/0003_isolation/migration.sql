BEGIN;
-- The future trusted API sets both verified UUIDs with SET LOCAL inside each transaction.
-- No context means no tenant rows. Never use the migration user in application traffic.
CREATE FUNCTION current_vendor_id() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.tenant_id',true),'')::uuid
$$;
CREATE FUNCTION current_actor_id() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.user_id',true),'')::uuid
$$;
ALTER TABLE "Membership" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Membership" FORCE ROW LEVEL SECURITY;
CREATE POLICY own_membership ON "Membership" FOR SELECT USING (
  "tenantId" = current_vendor_id() AND "userId" = current_actor_id() AND "deactivatedAt" IS NULL
);
-- SECURITY INVOKER keeps the membership policy active and prevents cross-vendor role reuse.
CREATE FUNCTION current_vendor_role() RETURNS "MemberRole" LANGUAGE sql STABLE AS $$
  SELECT role FROM public."Membership" WHERE "tenantId" = current_vendor_id()
    AND "userId" = current_actor_id() AND "deactivatedAt" IS NULL
$$;
ALTER TABLE "Tenant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Tenant" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_profile ON "Tenant" FOR SELECT USING (
  id = current_vendor_id() AND (SELECT current_vendor_role()) IS NOT NULL
);
CREATE POLICY owner_profile ON "Tenant" FOR UPDATE USING (
  id = current_vendor_id() AND (SELECT current_vendor_role()) = 'OWNER'
);
-- Explicitly scope only the tables from this baseline. No grants to PUBLIC.
DO $$
DECLARE n text;
DECLARE predicate text;
BEGIN
  FOREACH n IN ARRAY ARRAY[
    'TenantPolicy','Customer','CustomerLink','Invite','OpeningBalance','HistoricalPayment',
    'HistoricalDelivery','Service','ServiceSlot','Plan','PlanItem','Subscription','OpeningUsage',
    'SubscriptionItem','Schedule','LeaveRequest','Occurrence','QuantityRequest','Route','RouteStop',
    'Delivery','Menu','MenuItem','Attendance','Invoice','Charge','Payment','PaymentAllocation','Refund',
    'Expense','Ticket','TicketMessage','Notification','AuditLog','TenantSubscription','SaasInvoice',
    'SaasPayment','SubscriptionEvent'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',n);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',n);
    predicate := '"tenantId" = current_vendor_id() AND (SELECT current_vendor_role()) IN (''OWNER'',''MANAGER'')';
    IF n IN ('TenantSubscription','SaasInvoice','SaasPayment','AuditLog') THEN
      EXECUTE format('CREATE POLICY vendor_read ON %I FOR SELECT USING (%s)',n,predicate);
    ELSE
      EXECUTE format('CREATE POLICY vendor_scope ON %I USING (%s) WITH CHECK (%s)',n,predicate,predicate);
    END IF;
    IF n IN ('Customer','Invoice','Charge','Payment','PaymentAllocation','Refund','Expense','OpeningBalance') THEN
      EXECUTE format('CREATE POLICY finance_read ON %I FOR SELECT USING
        ("tenantId" = current_vendor_id() AND (SELECT current_vendor_role()) = ''ACCOUNTANT'')',n);
    END IF;
  END LOOP;
END $$;
-- Self-service read foundation. Additional projections/write access await authorization review.
CREATE POLICY own_link ON "CustomerLink" FOR SELECT USING (
  "tenantId" = current_vendor_id() AND "userId" = current_actor_id()
);
CREATE FUNCTION linked_customer_id() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT "customerId" FROM public."CustomerLink" WHERE "tenantId" = current_vendor_id()
    AND "userId" = current_actor_id() AND status = 'ACTIVE'
$$;
CREATE POLICY own_subscription ON "Subscription" FOR SELECT USING
  ("tenantId" = current_vendor_id() AND "customerId" = (SELECT linked_customer_id()));
CREATE POLICY own_invoice ON "Invoice" FOR SELECT USING
  ("tenantId" = current_vendor_id() AND "customerId" = (SELECT linked_customer_id()));
CREATE POLICY own_alert ON "Notification" FOR SELECT USING
  ("tenantId" = current_vendor_id() AND "userId" = current_actor_id());
COMMIT;

-- Catalog only, without demo vendors or users. Registration must offer enabled types.
INSERT INTO "BusinessType" (id,code,name,enabled,"updatedAt") VALUES
  (gen_random_uuid(),'TIFFIN','Tiffin',true,now()),
  (gen_random_uuid(),'RO_WATER','RO Water',false,now()),
  (gen_random_uuid(),'MILK','Milk',false,now());
