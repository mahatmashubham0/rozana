BEGIN;

CREATE TYPE "PlanCadence" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM');
CREATE TYPE "MealPreference" AS ENUM ('VEG', 'NON_VEG', 'CUSTOM');

ALTER TABLE "Plan"
  ADD COLUMN "description" text,
  ADD COLUMN "cadence" "PlanCadence" NOT NULL DEFAULT 'MONTHLY',
  ADD COLUMN "validityDays" integer,
  ADD COLUMN "deliveryDays" integer[] NOT NULL DEFAULT ARRAY[1,2,3,4,5,6,7],
  ADD COLUMN "mealPreference" "MealPreference" NOT NULL DEFAULT 'VEG',
  ADD COLUMN "customPreference" text,
  ADD COLUMN "businessTypeId" uuid,
  ADD CONSTRAINT "Plan_businessTypeId_fkey" FOREIGN KEY ("businessTypeId") REFERENCES "BusinessType"(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT "Plan_validityDays_check" CHECK ("validityDays" IS NULL OR "validityDays" > 0),
  ADD CONSTRAINT "Plan_deliveryDays_check" CHECK (cardinality("deliveryDays") > 0 AND "deliveryDays" <@ ARRAY[1,2,3,4,5,6,7]),
  ADD CONSTRAINT "Plan_preference_check" CHECK ("mealPreference" <> 'CUSTOM' OR ("customPreference" IS NOT NULL AND btrim("customPreference") <> ''));

CREATE INDEX "Plan_tenantId_archivedAt_createdAt_idx" ON "Plan" ("tenantId", "archivedAt", "createdAt");
CREATE INDEX "Plan_businessTypeId_idx" ON "Plan" ("businessTypeId");

ALTER TABLE "Subscription"
  ADD COLUMN "mealPreference" "MealPreference" NOT NULL DEFAULT 'VEG',
  ADD COLUMN "customPreference" text,
  ADD COLUMN "notes" text,
  ADD COLUMN "pausedOn" date,
  ADD CONSTRAINT "Subscription_preference_check" CHECK ("mealPreference" <> 'CUSTOM' OR ("customPreference" IS NOT NULL AND btrim("customPreference") <> ''));

DROP TRIGGER protect_row ON "Subscription";
CREATE TRIGGER protect_row BEFORE DELETE OR UPDATE ON "Subscription" FOR EACH ROW
  EXECUTE FUNCTION protect_history('status','effectiveEnd','pausedOn','updatedAt');

ALTER TABLE "MenuItem"
  ADD COLUMN "preference" "MealPreference" NOT NULL DEFAULT 'VEG',
  ADD COLUMN "customLabel" text,
  ADD COLUMN "sortOrder" integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT "MenuItem_name_check" CHECK (btrim(name) <> ''),
  ADD CONSTRAINT "MenuItem_preference_check" CHECK (preference <> 'CUSTOM' OR ("customLabel" IS NOT NULL AND btrim("customLabel") <> ''));

CREATE TABLE "WeeklyMenu" (
  "id" uuid NOT NULL,
  "tenantId" uuid NOT NULL,
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  "weekday" integer NOT NULL,
  "name" text NOT NULL,
  "slotId" uuid NOT NULL,
  CONSTRAINT "WeeklyMenu_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WeeklyMenu_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "WeeklyMenu_slot_fkey" FOREIGN KEY ("tenantId", "slotId") REFERENCES "ServiceSlot"("tenantId", id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "WeeklyMenu_weekday_check" CHECK (weekday BETWEEN 1 AND 7 AND btrim(name) <> '')
);
CREATE UNIQUE INDEX "WeeklyMenu_tenantId_id_key" ON "WeeklyMenu" ("tenantId", id);
CREATE UNIQUE INDEX "WeeklyMenu_tenantId_slotId_weekday_key" ON "WeeklyMenu" ("tenantId", "slotId", weekday);
CREATE INDEX "WeeklyMenu_tenantId_weekday_idx" ON "WeeklyMenu" ("tenantId", weekday);

CREATE TABLE "WeeklyMenuItem" (
  "id" uuid NOT NULL,
  "tenantId" uuid NOT NULL,
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "preference" "MealPreference" NOT NULL DEFAULT 'VEG',
  "customLabel" text,
  "sortOrder" integer NOT NULL DEFAULT 0,
  "weeklyMenuId" uuid NOT NULL,
  CONSTRAINT "WeeklyMenuItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WeeklyMenuItem_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "WeeklyMenuItem_menu_fkey" FOREIGN KEY ("tenantId", "weeklyMenuId") REFERENCES "WeeklyMenu"("tenantId", id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "WeeklyMenuItem_name_check" CHECK (btrim(name) <> ''),
  CONSTRAINT "WeeklyMenuItem_preference_check" CHECK (preference <> 'CUSTOM' OR ("customLabel" IS NOT NULL AND btrim("customLabel") <> ''))
);
CREATE INDEX "WeeklyMenuItem_tenantId_weeklyMenuId_idx" ON "WeeklyMenuItem" ("tenantId", "weeklyMenuId");

CREATE TABLE "VendorHoliday" (
  "id" uuid NOT NULL,
  "tenantId" uuid NOT NULL,
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  "holidayDate" date NOT NULL,
  "slotId" uuid,
  "name" text NOT NULL,
  "extendExpiry" boolean NOT NULL DEFAULT true,
  CONSTRAINT "VendorHoliday_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VendorHoliday_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "VendorHoliday_slot_fkey" FOREIGN KEY ("tenantId", "slotId") REFERENCES "ServiceSlot"("tenantId", id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "VendorHoliday_name_check" CHECK (btrim(name) <> '')
);
CREATE UNIQUE INDEX "VendorHoliday_tenantId_holidayDate_slot_key"
  ON "VendorHoliday" ("tenantId", "holidayDate", COALESCE("slotId", '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX "VendorHoliday_tenantId_holidayDate_idx" ON "VendorHoliday" ("tenantId", "holidayDate");
CREATE INDEX "VendorHoliday_tenantId_slotId_idx" ON "VendorHoliday" ("tenantId", "slotId");

-- Enforce row-level security on new tenant tables
DO $$
DECLARE n text;
DECLARE predicate text;
BEGIN
  FOREACH n IN ARRAY ARRAY['WeeklyMenu','WeeklyMenuItem','VendorHoliday'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', n);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', n);
    predicate := '"tenantId" = current_vendor_id() AND (SELECT current_vendor_role()) IN (''OWNER'',''MANAGER'')';
    EXECUTE format('CREATE POLICY vendor_scope ON %I USING (%s) WITH CHECK (%s)', n, predicate, predicate);
  END LOOP;
END $$;

-- Customer read policies for active linked customers
DO $$
DECLARE n text;
BEGIN
  FOREACH n IN ARRAY ARRAY[
    'TenantPolicy','Service','ServiceSlot','Plan','PlanItem',
    'Menu','MenuItem','WeeklyMenu','WeeklyMenuItem','VendorHoliday'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY customer_read ON %I FOR SELECT USING ("tenantId" = current_vendor_id() AND (SELECT linked_customer_id()) IS NOT NULL)',
      n
    );
  END LOOP;
END $$;

CREATE POLICY own_subscription_extend ON "Subscription" FOR UPDATE
  USING ("tenantId" = current_vendor_id() AND "customerId" = (SELECT linked_customer_id()))
  WITH CHECK ("tenantId" = current_vendor_id() AND "customerId" = (SELECT linked_customer_id()));

CREATE POLICY own_opening_usage ON "OpeningUsage" FOR SELECT USING (
  "tenantId" = current_vendor_id() AND EXISTS (
    SELECT 1 FROM public."Subscription" s
    WHERE s."tenantId" = "OpeningUsage"."tenantId" AND s.id = "OpeningUsage"."subscriptionId"
      AND s."customerId" = (SELECT linked_customer_id())
  )
);

CREATE POLICY own_subscription_item ON "SubscriptionItem" FOR SELECT USING (
  "tenantId" = current_vendor_id() AND EXISTS (
    SELECT 1 FROM public."Subscription" s
    WHERE s."tenantId" = "SubscriptionItem"."tenantId" AND s.id = "SubscriptionItem"."subscriptionId"
      AND s."customerId" = (SELECT linked_customer_id())
  )
);

CREATE POLICY own_schedule ON "Schedule" FOR SELECT USING (
  "tenantId" = current_vendor_id() AND EXISTS (
    SELECT 1 FROM public."SubscriptionItem" si
    JOIN public."Subscription" s ON s."tenantId" = si."tenantId" AND s.id = si."subscriptionId"
    WHERE si."tenantId" = "Schedule"."tenantId" AND si.id = "Schedule"."itemId"
      AND s."customerId" = (SELECT linked_customer_id())
  )
);

CREATE POLICY own_delivery ON "Delivery" FOR SELECT USING (
  "tenantId" = current_vendor_id() AND EXISTS (
    SELECT 1 FROM public."Subscription" s
    WHERE s."tenantId" = "Delivery"."tenantId" AND s.id = "Delivery"."subscriptionId"
      AND s."customerId" = (SELECT linked_customer_id())
  )
);

CREATE POLICY own_subscription_event_read ON "SubscriptionEvent" FOR SELECT USING (
  "tenantId" = current_vendor_id() AND EXISTS (
    SELECT 1 FROM public."Subscription" s
    WHERE s."tenantId" = "SubscriptionEvent"."tenantId" AND s.id = "SubscriptionEvent"."subscriptionId"
      AND s."customerId" = (SELECT linked_customer_id())
  )
);

CREATE POLICY own_subscription_event_insert ON "SubscriptionEvent" FOR INSERT WITH CHECK (
  "tenantId" = current_vendor_id() AND action IN ('SKIP', 'EXTEND') AND EXISTS (
    SELECT 1 FROM public."Subscription" s
    WHERE s."tenantId" = "SubscriptionEvent"."tenantId" AND s.id = "SubscriptionEvent"."subscriptionId"
      AND s."customerId" = (SELECT linked_customer_id())
  )
);

CREATE POLICY own_occurrence_scope ON "Occurrence" USING (
  "tenantId" = current_vendor_id() AND EXISTS (
    SELECT 1 FROM public."Subscription" s
    WHERE s."tenantId" = "Occurrence"."tenantId" AND s.id = "Occurrence"."subscriptionId"
      AND s."customerId" = (SELECT linked_customer_id())
  )
) WITH CHECK (
  "tenantId" = current_vendor_id() AND EXISTS (
    SELECT 1 FROM public."Subscription" s
    WHERE s."tenantId" = "Occurrence"."tenantId" AND s.id = "Occurrence"."subscriptionId"
      AND s."customerId" = (SELECT linked_customer_id())
  )
);

CREATE POLICY own_leave_scope ON "LeaveRequest" USING (
  "tenantId" = current_vendor_id() AND EXISTS (
    SELECT 1 FROM public."Subscription" s
    WHERE s."tenantId" = "LeaveRequest"."tenantId" AND s.id = "LeaveRequest"."subscriptionId"
      AND s."customerId" = (SELECT linked_customer_id())
  )
) WITH CHECK (
  "tenantId" = current_vendor_id() AND EXISTS (
    SELECT 1 FROM public."Subscription" s
    WHERE s."tenantId" = "LeaveRequest"."tenantId" AND s.id = "LeaveRequest"."subscriptionId"
      AND s."customerId" = (SELECT linked_customer_id())
  )
);

CREATE POLICY own_quantity_scope ON "QuantityRequest" USING (
  "tenantId" = current_vendor_id() AND EXISTS (
    SELECT 1 FROM public."Occurrence" o
    JOIN public."Subscription" s ON s."tenantId" = o."tenantId" AND s.id = o."subscriptionId"
    WHERE o."tenantId" = "QuantityRequest"."tenantId" AND o.id = "QuantityRequest"."occurrenceId"
      AND s."customerId" = (SELECT linked_customer_id())
  )
) WITH CHECK (
  "tenantId" = current_vendor_id() AND EXISTS (
    SELECT 1 FROM public."Occurrence" o
    JOIN public."Subscription" s ON s."tenantId" = o."tenantId" AND s.id = o."subscriptionId"
    WHERE o."tenantId" = "QuantityRequest"."tenantId" AND o.id = "QuantityRequest"."occurrenceId"
      AND s."customerId" = (SELECT linked_customer_id())
  )
);

-- Audit log policies for vendor and customer subscription actions
CREATE POLICY record_subscription_event ON "AuditLog" FOR INSERT WITH CHECK (
  "tenantId" = current_vendor_id() AND "actorId" = current_actor_id()
  AND (SELECT current_vendor_role()) IN ('OWNER','MANAGER')
  AND "entityType" IN ('Plan','Subscription','Menu','LeaveRequest','QuantityRequest','VendorHoliday','Service','ServiceSlot')
  AND action IN (
    'PLAN_CREATED','PLAN_UPDATED','PLAN_ARCHIVED','PLAN_RESTORED',
    'SUBSCRIPTION_CREATED','SUBSCRIPTION_ACTIVATED','SUBSCRIPTION_PAUSED','SUBSCRIPTION_RESUMED',
    'SUBSCRIPTION_CANCELLED','SUBSCRIPTION_RENEWED','SUBSCRIPTION_EXTENDED','MEAL_SKIPPED',
    'LEAVE_REQUESTED','LEAVE_APPROVED','LEAVE_REJECTED','LEAVE_CANCELLED',
    'EXTRA_MEAL_REQUESTED','EXTRA_MEAL_APPROVED','EXTRA_MEAL_REJECTED',
    'MENU_SAVED','WEEKLY_MENU_SAVED','HOLIDAY_ADDED','HOLIDAY_REMOVED',
    'CATALOG_UPDATED'
  )
);

CREATE POLICY record_customer_subscription_event ON "AuditLog" FOR INSERT WITH CHECK (
  "tenantId" = current_vendor_id() AND "actorId" = current_actor_id()
  AND (SELECT linked_customer_id()) IS NOT NULL
  AND "entityType" IN ('Subscription','LeaveRequest','QuantityRequest')
  AND action IN ('MEAL_SKIPPED','LEAVE_REQUESTED','LEAVE_APPROVED','LEAVE_CANCELLED','EXTRA_MEAL_REQUESTED')
);

CREATE POLICY own_audit_read ON "AuditLog" FOR SELECT USING (
  "tenantId" = current_vendor_id() AND "actorId" = current_actor_id()
  AND (SELECT linked_customer_id()) IS NOT NULL
);

-- Notification triggers for leave and extra meal requests
CREATE FUNCTION public.notify_leave_request() RETURNS trigger LANGUAGE plpgsql
  SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  cust_name text;
  cust_id uuid;
  cust_user uuid;
BEGIN
  SELECT c.id, c.name INTO cust_id, cust_name
    FROM public."Subscription" s
    JOIN public."Customer" c ON c."tenantId" = s."tenantId" AND c.id = s."customerId"
    WHERE s."tenantId" = NEW."tenantId" AND s.id = NEW."subscriptionId";

  IF TG_OP = 'INSERT' AND NEW.status = 'PENDING' THEN
    INSERT INTO public."Notification" (id,"tenantId","updatedAt","eventKey",type,title,message,"userId")
    SELECT gen_random_uuid(), NEW."tenantId", now(),
      'leave-req-' || NEW.id || '-' || NEW."updatedAt"::text,
      'LEAVE_REQUEST',
      'New leave request',
      coalesce(cust_name, 'A customer') || ' requested leave from ' || NEW."startsOn"::text || ' to ' || NEW."endsOn"::text || '.',
      m."userId"
    FROM public."Membership" m
    WHERE m."tenantId" = NEW."tenantId" AND m."deactivatedAt" IS NULL AND m.role IN ('OWNER','MANAGER')
    ON CONFLICT ("tenantId","userId","eventKey") DO NOTHING;
  ELSIF TG_OP = 'UPDATE' AND OLD.status = 'PENDING' AND NEW.status IN ('APPROVED','REJECTED') THEN
    SELECT cl."userId" INTO cust_user
      FROM public."CustomerLink" cl
      WHERE cl."tenantId" = NEW."tenantId" AND cl."customerId" = cust_id AND cl.status = 'ACTIVE';
    IF cust_user IS NOT NULL THEN
      INSERT INTO public."Notification" (id,"tenantId","updatedAt","eventKey",type,title,message,"userId")
      VALUES (
        gen_random_uuid(), NEW."tenantId", now(),
        'leave-resp-' || NEW.id || '-' || NEW.status,
        'LEAVE_RESPONSE',
        CASE WHEN NEW.status = 'APPROVED' THEN 'Leave request approved' ELSE 'Leave request rejected' END,
        'Your leave request for ' || NEW."startsOn"::text || ' to ' || NEW."endsOn"::text || ' was ' || lower(NEW.status::text) || '.',
        cust_user
      )
      ON CONFLICT ("tenantId","userId","eventKey") DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.notify_leave_request() FROM PUBLIC;
CREATE TRIGGER leave_request_notify AFTER INSERT OR UPDATE OF status ON "LeaveRequest"
  FOR EACH ROW EXECUTE FUNCTION public.notify_leave_request();

CREATE FUNCTION public.notify_quantity_request() RETURNS trigger LANGUAGE plpgsql
  SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  cust_name text;
  cust_id uuid;
  cust_user uuid;
  svc_date date;
  slot_name text;
BEGIN
  SELECT c.id, c.name, o."serviceDate", sl.name
    INTO cust_id, cust_name, svc_date, slot_name
    FROM public."Occurrence" o
    JOIN public."SubscriptionItem" si ON si."tenantId" = o."tenantId" AND si.id = o."itemId"
    JOIN public."ServiceSlot" sl ON sl."tenantId" = si."tenantId" AND sl.id = si."slotId"
    JOIN public."Subscription" s ON s."tenantId" = o."tenantId" AND s.id = o."subscriptionId"
    JOIN public."Customer" c ON c."tenantId" = s."tenantId" AND c.id = s."customerId"
    WHERE o."tenantId" = NEW."tenantId" AND o.id = NEW."occurrenceId";

  IF TG_OP = 'INSERT' AND NEW.status = 'PENDING' THEN
    INSERT INTO public."Notification" (id,"tenantId","updatedAt","eventKey",type,title,message,"userId")
    SELECT gen_random_uuid(), NEW."tenantId", now(),
      'qty-req-' || NEW.id || '-' || NEW."updatedAt"::text,
      'QUANTITY_REQUEST',
      'Extra meal request',
      coalesce(cust_name, 'A customer') || ' requested ' || trim(trailing '.' from trim(trailing '0' from NEW."requestedQuantity"::text)) || ' ' || coalesce(slot_name, 'meal') || '(s) on ' || coalesce(svc_date::text, '') || '.',
      m."userId"
    FROM public."Membership" m
    WHERE m."tenantId" = NEW."tenantId" AND m."deactivatedAt" IS NULL AND m.role IN ('OWNER','MANAGER')
    ON CONFLICT ("tenantId","userId","eventKey") DO NOTHING;
  ELSIF TG_OP = 'UPDATE' AND OLD.status = 'PENDING' AND NEW.status IN ('APPROVED','REJECTED') THEN
    SELECT cl."userId" INTO cust_user
      FROM public."CustomerLink" cl
      WHERE cl."tenantId" = NEW."tenantId" AND cl."customerId" = cust_id AND cl.status = 'ACTIVE';
    IF cust_user IS NOT NULL THEN
      INSERT INTO public."Notification" (id,"tenantId","updatedAt","eventKey",type,title,message,"userId")
      VALUES (
        gen_random_uuid(), NEW."tenantId", now(),
        'qty-resp-' || NEW.id || '-' || NEW.status,
        'QUANTITY_RESPONSE',
        CASE WHEN NEW.status = 'APPROVED' THEN 'Extra meal request approved' ELSE 'Extra meal request rejected' END,
        'Your extra ' || coalesce(slot_name, 'meal') || ' request for ' || coalesce(svc_date::text, '') || ' was ' || lower(NEW.status::text) || '.',
        cust_user
      )
      ON CONFLICT ("tenantId","userId","eventKey") DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.notify_quantity_request() FROM PUBLIC;
CREATE TRIGGER quantity_request_notify AFTER INSERT OR UPDATE OF status ON "QuantityRequest"
  FOR EACH ROW EXECUTE FUNCTION public.notify_quantity_request();

CREATE FUNCTION public.customer_tenant_summary() RETURNS TABLE (
  id uuid,
  "businessName" text,
  timezone text,
  currency char(3)
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT t.id, t."businessName", t.timezone, t.currency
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

-- Allow integrity trigger check_cutover() to read Customer."liveFrom" when customer RLS updates occurrences.
ALTER FUNCTION public.check_cutover() SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp;

COMMIT;

