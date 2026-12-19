BEGIN;
ALTER TABLE "User" ADD COLUMN "customerPreferences" jsonb;
ALTER TABLE "Ticket" ADD COLUMN request jsonb, ADD COLUMN decision text CHECK (decision IN ('APPROVED','REJECTED'));
CREATE UNIQUE INDEX one_open_service_request ON "Ticket" ("tenantId","customerId",category, (request->>'target')) WHERE request IS NOT NULL AND status <> 'RESOLVED';
ALTER TABLE "QuantityRequest" DROP CONSTRAINT "QuantityRequest_check";
ALTER TABLE "QuantityRequest" ADD CHECK ("requestedQuantity" > 0 AND "originalQuantity" > 0 AND "requestedQuantity" <> "originalQuantity");
CREATE POLICY customer_ticket_read ON "Ticket" FOR SELECT USING ("tenantId"=current_vendor_id() AND "customerId"=(SELECT linked_customer_id()));
CREATE POLICY customer_ticket_new ON "Ticket" FOR INSERT WITH CHECK ("tenantId"=current_vendor_id() AND "customerId"=(SELECT linked_customer_id()) AND status='OPEN' AND decision IS NULL);
CREATE POLICY customer_thread_read ON "TicketMessage" FOR SELECT USING ("tenantId"=current_vendor_id() AND EXISTS (
 SELECT 1 FROM "Ticket" t WHERE t."tenantId"="TicketMessage"."tenantId" AND t.id="TicketMessage"."ticketId" AND t."customerId"=(SELECT linked_customer_id())));
CREATE POLICY customer_thread_new ON "TicketMessage" FOR INSERT WITH CHECK ("tenantId"=current_vendor_id() AND "authorId"=current_actor_id() AND EXISTS (
 SELECT 1 FROM "Ticket" t WHERE t."tenantId"="TicketMessage"."tenantId" AND t.id="TicketMessage"."ticketId" AND t."customerId"=(SELECT linked_customer_id()) AND t.status <> 'RESOLVED'));
CREATE POLICY disconnect ON "CustomerLink" FOR UPDATE USING ("tenantId"=current_vendor_id() AND "userId"=current_actor_id() AND status='ACTIVE')
 WITH CHECK ("tenantId"=current_vendor_id() AND "userId"=current_actor_id() AND status='UNLINKED');
CREATE TRIGGER retain_customer BEFORE UPDATE ON "CustomerLink" FOR EACH ROW WHEN (NEW.status='UNLINKED' AND NEW."customerId" IS DISTINCT FROM OLD."customerId") EXECUTE FUNCTION protect_history();
CREATE POLICY service_audit ON "AuditLog" FOR INSERT WITH CHECK ("tenantId"=current_vendor_id() AND "actorId"=current_actor_id() AND "entityType"='CustomerPortal'
 AND ((SELECT current_vendor_role()) IN ('OWNER','MANAGER') OR (SELECT linked_customer_id()) IS NOT NULL));
CREATE OR REPLACE FUNCTION public.my_workspaces() RETURNS TABLE (
  id uuid, name text, kind text, status text
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT t.id,t."businessName",'VENDOR',m.role::text
    FROM public."Membership" m JOIN public."Tenant" t ON m."tenantId"=t.id
    WHERE m."userId"=public.current_actor_id() AND m."deactivatedAt" IS NULL
      AND t."archivedAt" IS NULL
  UNION ALL
  SELECT t.id,t."businessName",'CUSTOMER',c.status::text
    FROM public."CustomerLink" c JOIN public."Tenant" t ON c."tenantId"=t.id
    WHERE c."userId"=public.current_actor_id() AND c.status IN ('ACTIVE','PENDING','REJECTED','UNLINKED')
      AND t."archivedAt" IS NULL
  ORDER BY 2,1
$$;


-- Replace the restricted projection atomically so the existing active-link check also protects payment details.
DROP FUNCTION public.customer_tenant_summary();
CREATE FUNCTION public.customer_tenant_summary() RETURNS TABLE (
  id uuid,
  "businessName" text,
  timezone text,
  currency char(3), "upiId" text
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT t.id, t."businessName", t.timezone, t.currency,t."upiId"
    FROM public."Tenant" t
    JOIN public."CustomerLink" cl ON cl."tenantId" = t.id
    JOIN public."User" u ON u.id = cl."userId"
    WHERE t.id = public.current_vendor_id()
      AND t."archivedAt" IS NULL
      AND cl."userId" = public.current_actor_id()
      AND cl.status = 'ACTIVE'
      AND cl."customerId" IS NOT NULL
      AND u."disabledAt" IS NULL
      AND u."customerReadyAt" IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.customer_tenant_summary() FROM PUBLIC;


DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='razona_runtime') THEN GRANT EXECUTE ON FUNCTION public.customer_tenant_summary() TO razona_runtime; END IF; END $$;
COMMIT;