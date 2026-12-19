BEGIN;
-- CreateEnum
CREATE TYPE "StoreStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'PAUSED', 'SUSPENDED');

-- CreateTable
CREATE TABLE "Storefront" (
    "tenantId" UUID NOT NULL,
    "status" "StoreStatus" NOT NULL DEFAULT 'DRAFT',
    "approvedAt" TIMESTAMPTZ(3),
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "cover" TEXT,
    "logo" TEXT,
    "gallery" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cuisines" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "searchTerms" TEXT NOT NULL DEFAULT '',
    "localityId" UUID NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "radiusMeters" INTEGER NOT NULL,
    "paymentOptions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "policies" JSONB NOT NULL DEFAULT '{}',
    "menu" JSONB NOT NULL DEFAULT '[]',
    "faqs" JSONB NOT NULL DEFAULT '[]',
    "accepting" BOOLEAN NOT NULL DEFAULT false,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Storefront_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "StoreCoverage" (
    "tenantId" UUID NOT NULL,
    "localityId" UUID NOT NULL,

    CONSTRAINT "StoreCoverage_pkey" PRIMARY KEY ("tenantId","localityId")
);

-- CreateTable
CREATE TABLE "ListedPlan" (
    "tenantId" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "approvedAt" TIMESTAMPTZ(3),
    "product" TEXT NOT NULL,

    CONSTRAINT "ListedPlan_pkey" PRIMARY KEY ("tenantId","planId")
);

-- CreateTable
CREATE TABLE "StoreReview" (
    "tenantId" UUID NOT NULL,
    "deliveryId" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "approvedAt" TIMESTAMPTZ(3),

    CONSTRAINT "StoreReview_pkey" PRIMARY KEY ("tenantId","deliveryId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Storefront_slug_key" ON "Storefront"("slug");

-- CreateIndex
CREATE INDEX "Storefront_localityId_status_idx" ON "Storefront"("localityId", "status");

-- CreateIndex
CREATE INDEX "StoreCoverage_localityId_tenantId_idx" ON "StoreCoverage"("localityId", "tenantId");

-- CreateIndex
CREATE INDEX "StoreReview_tenantId_approvedAt_idx" ON "StoreReview"("tenantId", "approvedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_tenantId_id_key" ON "Delivery"("tenantId", "id");

-- AddForeignKey
ALTER TABLE "Storefront" ADD CONSTRAINT "Storefront_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Storefront" ADD CONSTRAINT "Storefront_localityId_fkey" FOREIGN KEY ("localityId") REFERENCES "Locality"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "StoreCoverage" ADD CONSTRAINT "StoreCoverage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Storefront"("tenantId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "StoreCoverage" ADD CONSTRAINT "StoreCoverage_localityId_fkey" FOREIGN KEY ("localityId") REFERENCES "Locality"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ListedPlan" ADD CONSTRAINT "ListedPlan_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Storefront"("tenantId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ListedPlan" ADD CONSTRAINT "ListedPlan_tenantId_planId_fkey" FOREIGN KEY ("tenantId", "planId") REFERENCES "Plan"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "StoreReview" ADD CONSTRAINT "StoreReview_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Storefront"("tenantId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "StoreReview" ADD CONSTRAINT "StoreReview_tenantId_deliveryId_fkey" FOREIGN KEY ("tenantId", "deliveryId") REFERENCES "Delivery"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- The API role never reads publication drafts. The owner of these fixed, read-only
-- projections is the trusted migration role used for the other cross-tenant policies.
ALTER TABLE "Storefront"
 ADD CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 100),
 ADD CHECK (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180),
 ADD CHECK ("radiusMeters" BETWEEN 1 AND 200000 AND btrim(name) <> ''),
 ADD CHECK (jsonb_typeof(menu)='array' AND jsonb_typeof(faqs)='array' AND jsonb_typeof(policies)='object');
ALTER TABLE "StoreReview" ADD CHECK (rating BETWEEN 1 AND 5 AND btrim(body) <> '');
ALTER TABLE "ListedPlan" ADD CHECK (btrim(product) <> '');
DO $$
DECLARE n text;
BEGIN
 FOREACH n IN ARRAY ARRAY['Storefront','StoreCoverage','ListedPlan','StoreReview'] LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',n);
   EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',n);
 END LOOP;
END $$;

-- No CRM contact, user, payment, invite or address data is part of a public projection.
CREATE VIEW "PublicStore" WITH (security_barrier=true) AS
 SELECT s."tenantId" AS "storeKey", s.slug,s.name,b."publicSlug" AS category,
 c.slug AS city,c.name AS "cityName", l.slug AS area,l.name AS "areaName",
 s.description,t.currency,s.cover,s.logo,s.gallery,s.cuisines,s."searchTerms",
 s."paymentOptions",s.policies,s.menu,s.faqs,s.accepting,s.featured,s."isDemo",
 r.rating,r.n AS "reviewCount"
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

-- Only explicitly assigned localities inside the radius qualify. Compare unrounded
-- great-circle distance to the radius before projecting integer metres.
CREATE VIEW "PublicArea" WITH (security_barrier=true) AS
 SELECT a."tenantId" AS "storeKey",l.slug AS area,c.slug AS city,l.name AS "areaName",c.name AS "cityName",
 ceil(d.meters)::int AS meters
 FROM "StoreCoverage" a
 JOIN "PublicStore" v ON v."storeKey"=a."tenantId"
 JOIN "Storefront" s ON s."tenantId"=a."tenantId"
 JOIN "Locality" l ON l.id=a."localityId"
 JOIN "City" c ON c.id=l."cityId"
 CROSS JOIN LATERAL (SELECT 12742000 * asin(sqrt(least(1,
 power(sin(radians(l.latitude - s.latitude)/2),2)
 +cos(radians(s.latitude))*cos(radians(l.latitude))*power(sin(radians(l.longitude-s.longitude)/2),2)
 ))) AS meters) d
 WHERE d.meters <= s."radiusMeters";

-- A changed or archived plan must be reviewed again. Only approved meal slots
-- are displayed, never internal service names, rates or credit-policy documents.
CREATE VIEW "PublicOffer" WITH (security_barrier=true) AS
 SELECT lp."tenantId" AS "storeKey", p.id AS "offerKey",p.name,lp.product,p.price,p.pricing,p.cadence,
 p."billingFrequency",p."includedUnits",p."validityDays",p."mealPreference" AS preference,p."deliveryDays",
 meals.slots, meals.items
 FROM "ListedPlan" lp
 JOIN "PublicStore" v ON v."storeKey"=lp."tenantId"
 JOIN "Plan" p ON p."tenantId"=lp."tenantId" AND p.id=lp."planId"
 JOIN "BusinessType" b ON b.id=p."businessTypeId" AND b."publicSlug"=v.category
 CROSS JOIN LATERAL (
 SELECT array_agg(DISTINCT lower(sl.name)) AS slots,
 jsonb_agg(jsonb_build_object('slot',lower(sl.name),'minute',sl."startMinute",
 'quantity',pi.quantity,'credits',pi.credits) ORDER BY sl."startMinute",pi.id) AS items,
 bool_and(s."archivedAt" IS NULL AND s."businessTypeId"=b.id AND
 greatest(pi."updatedAt",sl."updatedAt")<=lp."approvedAt") AS valid
 FROM "PlanItem" pi
 JOIN "ServiceSlot" sl ON sl."tenantId"=pi."tenantId" AND sl.id=pi."slotId"
 JOIN "Service" s ON s."tenantId"=pi."tenantId" AND s.id=pi."serviceId"
 WHERE pi."tenantId"=lp."tenantId" AND pi."planId"=p.id
 ) meals
 WHERE meals.valid AND p."archivedAt" IS NULL AND p."updatedAt"<=lp."approvedAt" AND lp."approvedAt"<=now();

CREATE VIEW "PublicReview" WITH (security_barrier=true) AS
 SELECT r."tenantId" AS "storeKey", r.rating,r.body,r."approvedAt" AS "publishedAt"
 FROM "StoreReview" r JOIN "PublicStore" s ON s."storeKey"=r."tenantId"
 WHERE r."approvedAt"<=now();
COMMIT;
