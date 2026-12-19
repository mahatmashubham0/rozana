BEGIN;
-- Retain existing customer IDs, profiles, join codes and leave policies.
ALTER TABLE "Customer" ADD COLUMN "isActive" boolean NOT NULL DEFAULT true;
ALTER TABLE "Tenant" ADD COLUMN "logo" text,
  ADD CONSTRAINT logo_size CHECK (length(logo) <= 90000);
ALTER TABLE "TenantPolicy"
  ADD COLUMN "expiryNoticeDays" integer NOT NULL DEFAULT 7 CHECK ("expiryNoticeDays" BETWEEN 1 AND 90),
  ADD COLUMN "breakfastCutoff" integer CHECK ("breakfastCutoff" BETWEEN 0 AND 1439),
  ADD COLUMN "lunchCutoff" integer CHECK ("lunchCutoff" BETWEEN 0 AND 1439),
  ADD COLUMN "dinnerCutoff" integer CHECK ("dinnerCutoff" BETWEEN 0 AND 1439),
  ADD CHECK ("skipMode" <> 'DISABLED' OR
    ("breakfastCutoff" IS NULL AND "lunchCutoff" IS NULL AND "dinnerCutoff" IS NULL));

DROP POLICY vendor_scope ON "TenantPolicy";
CREATE POLICY policy_read ON "TenantPolicy" FOR SELECT USING
 ("tenantId"=current_vendor_id() AND (SELECT current_vendor_role()) IN ('OWNER','MANAGER'));
CREATE POLICY policy_owner ON "TenantPolicy" FOR ALL USING
 ("tenantId"=current_vendor_id() AND (SELECT current_vendor_role())='OWNER');
CREATE POLICY record_vendor_event ON "AuditLog" FOR INSERT WITH CHECK (
 "tenantId"=current_vendor_id() AND "actorId"=current_actor_id()
 AND (SELECT current_vendor_role())='OWNER' AND "entityId"="tenantId"::text
 AND action IN ('PROFILE_UPDATED','POLICY_UPDATED'));
-- The inbox is personal even for a manager of this tenant.
DROP POLICY vendor_scope ON "Notification";
CREATE POLICY read_own_notification ON "Notification" FOR UPDATE USING
 ("tenantId"=current_vendor_id() AND "userId"=current_actor_id());
CREATE INDEX "expiring_subscription_dashboard" ON "Subscription" ("tenantId", (coalesce("effectiveEnd","originalEnd"))) WHERE status='ACTIVE';
CREATE INDEX "pending_links_dashboard" ON "CustomerLink" ("tenantId","updatedAt" DESC) WHERE status='PENDING';
CREATE INDEX "delivery_activity_dashboard" ON "Delivery" ("tenantId","createdAt" DESC);
CREATE INDEX "payment_activity_dashboard" ON "Payment" ("tenantId","createdAt" DESC);
-- A customer cannot directly insert inbox entries for someone else.
CREATE FUNCTION public.notify_pending_join() RETURNS trigger LANGUAGE plpgsql
 SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 IF NEW.status='PENDING' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
   INSERT INTO public."Notification" (id,"tenantId","updatedAt","eventKey",type,title,message,"userId")
    SELECT gen_random_uuid(),NEW."tenantId",now(),'join-'||NEW.id||'-'||NEW."updatedAt"::text,
      'CUSTOMER_LINK','New connection request','A customer has requested to join your business.',m."userId"
    FROM public."Membership" m WHERE m."tenantId"=NEW."tenantId"
      AND m."deactivatedAt" IS NULL AND m.role IN ('OWNER','MANAGER')
    ON CONFLICT ("tenantId","userId","eventKey") DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_pending_join() FROM PUBLIC;
CREATE TRIGGER pending_join AFTER INSERT OR UPDATE OF status ON "CustomerLink"
 FOR EACH ROW EXECUTE FUNCTION public.notify_pending_join();
COMMIT;
