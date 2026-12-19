BEGIN;
-- Only vendor-side approval can revise current meal preferences. Prices and contract history stay protected.
DROP TRIGGER protect_row ON "Subscription";
CREATE TRIGGER protect_row BEFORE DELETE OR UPDATE ON "Subscription" FOR EACH ROW EXECUTE FUNCTION protect_history('status','effectiveEnd','pausedOn','updatedAt','mealPreference','customPreference');
CREATE FUNCTION vendor_preference_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF coalesce(current_vendor_role()::text,'') NOT IN ('OWNER','MANAGER') THEN
 RAISE EXCEPTION 'Vendor approval required' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_preference BEFORE UPDATE OF "mealPreference","customPreference" ON "Subscription" FOR EACH ROW EXECUTE FUNCTION vendor_preference_only();
CREATE FUNCTION public.notify_customer_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 IF NEW."authorId"=public.current_actor_id() AND EXISTS (
  SELECT 1 FROM public."CustomerLink" c WHERE c."tenantId"=NEW."tenantId" AND c."userId"=NEW."authorId" AND c.status='ACTIVE'
 ) THEN
 INSERT INTO public."Notification" (id,"tenantId","updatedAt","eventKey",type,title,message,"userId")
 SELECT gen_random_uuid(),NEW."tenantId",now(),'ticket:'||NEW.id,'SUPPORT','Customer support',t.subject,m."userId"
 FROM public."Membership" m JOIN public."Ticket" t ON t."tenantId"=m."tenantId" AND t.id=NEW."ticketId"
 WHERE m."tenantId"=NEW."tenantId" AND m."deactivatedAt" IS NULL AND m.role IN ('OWNER','MANAGER');
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_customer_message() FROM PUBLIC;
CREATE TRIGGER customer_response AFTER INSERT ON "TicketMessage" FOR EACH ROW EXECUTE FUNCTION public.notify_customer_message();
COMMIT;
