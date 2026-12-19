BEGIN;
CREATE TYPE "SignupIntent" AS ENUM ('VENDOR','CUSTOMER');
ALTER TABLE "User"
  ADD COLUMN "signupIntent" "SignupIntent",
  ADD COLUMN "customerAddress" text,
  ADD COLUMN "customerCity" text,
  ADD COLUMN "customerReadyAt" timestamptz(3);
ALTER TABLE "Session"
  ADD COLUMN "accessHash" text,
  ADD COLUMN "accessExpiresAt" timestamptz(3),
  ADD COLUMN "lastUsedAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "userAgent" varchar(240);
CREATE UNIQUE INDEX "Session_accessHash_key" ON "Session" ("accessHash");

-- Only these narrowly scoped operations need discovery across RLS boundaries.
-- Owned by the migration role. No dynamic SQL or caller-supplied actor ID.
CREATE FUNCTION public.my_workspaces() RETURNS TABLE (
  id uuid, name text, kind text, status text
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT t.id,t."businessName",'VENDOR',m.role::text
    FROM public."Membership" m JOIN public."Tenant" t ON m."tenantId"=t.id
    WHERE m."userId"=public.current_actor_id() AND m."deactivatedAt" IS NULL
      AND t."archivedAt" IS NULL
  UNION ALL
  SELECT t.id,t."businessName",'CUSTOMER',c.status::text
    FROM public."CustomerLink" c JOIN public."Tenant" t ON c."tenantId"=t.id
    WHERE c."userId"=public.current_actor_id() AND c.status IN ('ACTIVE','PENDING')
      AND t."archivedAt" IS NULL
  ORDER BY 2,1
$$;

CREATE FUNCTION public.open_tiffin_business(business text, owner_name text, phone_number text,
  street text, locality text, town text, gst text, upi text, join_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  actor uuid := public.current_actor_id();
  vendor uuid := gen_random_uuid();
  category uuid;
  contact text;
BEGIN
  SELECT email INTO contact FROM public."User" WHERE id=actor AND "disabledAt" IS NULL
    AND "signupIntent"='VENDOR' FOR UPDATE;
  SELECT id INTO category FROM public."BusinessType" WHERE enabled AND code='TIFFIN';
  IF contact IS NULL OR category IS NULL THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public."Membership" WHERE "userId"=actor AND role='OWNER') THEN
    RETURN NULL;
  END IF;
  INSERT INTO public."Tenant" (id,"updatedAt","businessName","ownerName",phone,email,address,area,city,
    "gstNumber","upiId","joinCode","primaryTypeId")
    VALUES(vendor,now(),business,owner_name,phone_number,contact,street,locality,town,gst,upi,join_key,category);
  INSERT INTO public."Membership" (id,"updatedAt","tenantId","userId",role)
    VALUES(gen_random_uuid(),now(),vendor,actor,'OWNER');
  UPDATE public."User" SET name=owner_name,phone=phone_number,"updatedAt"=now() WHERE id=actor;
  RETURN vendor;
END $$;

-- Onboarding creates pending relationships only. It never creates CRM records or grants approval.
CREATE FUNCTION public.request_vendor_link(join_code text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  actor uuid := public.current_actor_id();
  vendor uuid;
BEGIN
  SELECT id INTO vendor FROM public."Tenant" WHERE "joinCode"=join_code AND "archivedAt" IS NULL;
  IF vendor IS NULL OR NOT EXISTS (SELECT 1 FROM public."User" WHERE id=actor
    AND "customerReadyAt" IS NOT NULL AND "disabledAt" IS NULL) THEN RETURN false; END IF;
  INSERT INTO public."CustomerLink" (id,"updatedAt","tenantId","userId",status)
    VALUES(gen_random_uuid(),now(),vendor,actor,'PENDING')
    ON CONFLICT ("tenantId","userId") DO UPDATE SET status='PENDING',"respondedAt"=NULL,"updatedAt"=now()
    WHERE "CustomerLink".status IN ('REJECTED','UNLINKED');
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.my_workspaces(),
 public.open_tiffin_business(text,text,text,text,text,text,text,text,text),
 public.request_vendor_link(text) FROM PUBLIC;
COMMIT;
