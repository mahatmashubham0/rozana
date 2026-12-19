BEGIN;
-- AlterTable
ALTER TABLE "Storefront" ADD COLUMN     "hours" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "menuIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];

-- CreateTable
CREATE TABLE "StoreImage" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "bytes" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreFavorite" (
    "tenantId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreFavorite_pkey" PRIMARY KEY ("userId","tenantId")
);

-- CreateTable
CREATE TABLE "MarketRequest" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "localityId" UUID NOT NULL,
    "startDate" DATE NOT NULL,
    "weekdays" INTEGER[] NOT NULL,
    "address" TEXT NOT NULL,
    "payment" TEXT NOT NULL,
    "price" DECIMAL(16,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "planName" TEXT NOT NULL,
    "vendorName" TEXT NOT NULL,
    "revision" TIMESTAMPTZ(3) NOT NULL,
    "status" "RequestState" NOT NULL DEFAULT 'PENDING',
    "subscriptionId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMPTZ(3),

    CONSTRAINT "MarketRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StoreImage_tenantId_createdAt_idx" ON "StoreImage"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "StoreFavorite_tenantId_idx" ON "StoreFavorite"("tenantId");

-- CreateIndex
CREATE INDEX "MarketRequest_tenantId_status_createdAt_idx" ON "MarketRequest"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "MarketRequest_userId_createdAt_idx" ON "MarketRequest"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "MarketRequest_tenantId_planId_idx" ON "MarketRequest"("tenantId", "planId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketRequest_tenantId_subscriptionId_key" ON "MarketRequest"("tenantId", "subscriptionId");

-- AddForeignKey
ALTER TABLE "StoreImage" ADD CONSTRAINT "StoreImage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "StoreFavorite" ADD CONSTRAINT "StoreFavorite_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "StoreFavorite" ADD CONSTRAINT "StoreFavorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MarketRequest" ADD CONSTRAINT "MarketRequest_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "CustomerLink"("tenantId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MarketRequest" ADD CONSTRAINT "MarketRequest_tenantId_planId_fkey" FOREIGN KEY ("tenantId", "planId") REFERENCES "Plan"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MarketRequest" ADD CONSTRAINT "MarketRequest_localityId_fkey" FOREIGN KEY ("localityId") REFERENCES "Locality"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MarketRequest" ADD CONSTRAINT "MarketRequest_tenantId_subscriptionId_fkey" FOREIGN KEY ("tenantId", "subscriptionId") REFERENCES "Subscription"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;


CREATE OR REPLACE VIEW "PublicStore" WITH (security_barrier=true) AS
 SELECT s."tenantId" AS "storeKey", s.slug,s.name,b."publicSlug" AS category,
 c.slug AS city,c.name AS "cityName", l.slug AS area,l.name AS "areaName",
 s.description,t.currency,s.cover,s.logo,s.gallery,s.cuisines,s."searchTerms",
 s."paymentOptions",s.policies,s.menu,s.faqs,s.accepting,s.featured,s."isDemo",
 r.rating,r.n AS "reviewCount",s.hours,s."approvedAt" AS revision
 FROM "Storefront" s
 JOIN "Tenant" t ON s."tenantId"=t.id
 JOIN "BusinessType" b ON b.id=t."primaryTypeId"
 JOIN "Locality" l ON l.id=s."localityId"
 JOIN "City" c ON c.id=l."cityId"
 CROSS JOIN LATERAL (
   SELECT round(avg(rating),1)::double precision AS rating,count(*)::int AS n
   FROM "StoreReview" WHERE "tenantId"=s."tenantId" AND "approvedAt" <= now()
 ) r
 WHERE t."archivedAt" IS NULL AND s.status='PUBLISHED' AND s."approvedAt" <= now()
 AND b.enabled AND b."publicSlug" IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM "TenantSubscription" ts WHERE ts."tenantId"=t.id
   AND ts."startsAt"<=now() AND (ts."endsAt" IS NULL OR ts."endsAt">now())
   AND ts.status IN ('SUSPENDED','CANCELLED'));

ALTER TABLE "StoreImage" ADD CHECK (octet_length(bytes) BETWEEN 1 AND 1500000);
ALTER TABLE "MarketRequest" ADD CHECK (
  cardinality(weekdays) BETWEEN 1 AND 7 AND weekdays <@ ARRAY[1,2,3,4,5,6,7]
  AND price>=0 AND btrim(address)<>'' AND btrim(payment)<>''
  AND (status='APPROVED')=("subscriptionId" IS NOT NULL)
  AND (status='PENDING')=("decidedAt" IS NULL));
CREATE UNIQUE INDEX pending_market_plan ON "MarketRequest" ("tenantId","userId","planId") WHERE status='PENDING';

CREATE VIEW "PublicImage" WITH (security_barrier=true) AS
 SELECT i.id,i.bytes,v."isDemo" FROM "StoreImage" i
 JOIN "PublicStore" v ON v."storeKey"=i."tenantId"
 WHERE (('asset-'||i.id::text) IN (v.cover,v.logo) OR ('asset-'||i.id::text)=ANY(v.gallery))
 AND EXISTS (SELECT 1 FROM "PublicOffer" o WHERE o."storeKey"=v."storeKey")
 AND EXISTS (SELECT 1 FROM "PublicArea" a WHERE a."storeKey"=v."storeKey");

DO $$
DECLARE n text;
BEGIN
 FOREACH n IN ARRAY ARRAY['StoreImage','StoreFavorite','MarketRequest'] LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',n);
   EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',n);
 END LOOP;
 FOREACH n IN ARRAY ARRAY['StoreCoverage','ListedPlan','StoreImage'] LOOP
   EXECUTE format('CREATE POLICY owner_edit ON %I USING ("tenantId"=current_vendor_id() AND (SELECT current_vendor_role())=''OWNER'')',n);
 END LOOP;
END $$;
CREATE POLICY storefront_owner_read ON "Storefront" FOR SELECT USING ("tenantId"=current_vendor_id() AND (SELECT current_vendor_role())='OWNER');
CREATE POLICY storefront_owner_edit ON "Storefront" USING (
 "tenantId"=current_vendor_id() AND (SELECT current_vendor_role())='OWNER' AND status<>'SUSPENDED' AND NOT "isDemo");
CREATE POLICY favorite_actor ON "StoreFavorite" USING ("userId"=current_actor_id())
 WITH CHECK ("userId"=current_actor_id() AND EXISTS (SELECT 1 FROM "PublicStore" WHERE "storeKey"="StoreFavorite"."tenantId"));
CREATE POLICY market_request_vendor ON "MarketRequest" FOR SELECT USING (
 "tenantId"=current_vendor_id() AND (SELECT current_vendor_role()) IN ('OWNER','MANAGER'));
CREATE POLICY market_request_decision ON "MarketRequest" FOR UPDATE USING (
 "tenantId"=current_vendor_id() AND (SELECT current_vendor_role()) IN ('OWNER','MANAGER') AND status='PENDING')
 WITH CHECK ("tenantId"=current_vendor_id() AND status IN ('APPROVED','REJECTED'));
CREATE POLICY market_request_customer ON "MarketRequest" FOR SELECT USING ("userId"=current_actor_id());
CREATE POLICY market_request_submit ON "MarketRequest" FOR INSERT WITH CHECK (
 "tenantId"=current_vendor_id() AND "userId"=current_actor_id() AND status='PENDING'
 AND EXISTS (SELECT 1 FROM "CustomerLink" l WHERE l."tenantId"="MarketRequest"."tenantId" AND l."userId"=current_actor_id() AND l.status IN ('PENDING','ACTIVE'))
 AND EXISTS (SELECT 1 FROM "PublicStore" v WHERE v."storeKey"=current_vendor_id() AND v.accepting AND v.revision="MarketRequest".revision));
CREATE POLICY marketplace_join ON "CustomerLink" FOR INSERT WITH CHECK (
 "tenantId"=current_vendor_id() AND "userId"=current_actor_id() AND status='PENDING' AND "customerId" IS NULL
 AND EXISTS (SELECT 1 FROM "PublicStore" v WHERE v."storeKey"=current_vendor_id() AND v.accepting));
CREATE POLICY marketplace_reapply ON "CustomerLink" FOR UPDATE USING (
 "tenantId"=current_vendor_id() AND "userId"=current_actor_id() AND status IN ('REJECTED','UNLINKED'))
 WITH CHECK ("tenantId"=current_vendor_id() AND "userId"=current_actor_id() AND status='PENDING'
 AND EXISTS (SELECT 1 FROM "PublicStore" v WHERE v."storeKey"=current_vendor_id() AND v.accepting));

-- A declined or disconnected relationship cannot leave an approvable order behind.
CREATE FUNCTION public.market_close_requests() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path=pg_catalog,public,pg_temp AS $$
 BEGIN
  UPDATE public."MarketRequest" SET status='REJECTED',"decidedAt"=now()
  WHERE "tenantId"=NEW."tenantId" AND "userId"=NEW."userId" AND status='PENDING';
  RETURN NEW;
 END $$;
REVOKE ALL ON FUNCTION public.market_close_requests() FROM PUBLIC;
CREATE TRIGGER close_market_requests AFTER UPDATE OF status ON "CustomerLink"
 FOR EACH ROW WHEN (NEW.status IN ('REJECTED','UNLINKED')) EXECUTE FUNCTION public.market_close_requests();
COMMIT;
