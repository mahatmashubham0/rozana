BEGIN;
ALTER TABLE "BusinessType" ADD COLUMN "publicSlug" text,
 ADD COLUMN "publicName" text, ADD COLUMN "publicSummary" text, ADD COLUMN "imageKey" text,
 ADD COLUMN "displayOrder" integer NOT NULL DEFAULT 100,
 ADD CONSTRAINT "public_category_slug" CHECK ("publicSlug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 ADD CONSTRAINT "public_image_key" CHECK ("imageKey" ~ '^[a-z0-9-]+$');
CREATE UNIQUE INDEX "BusinessType_publicSlug_key" ON "BusinessType"("publicSlug");
UPDATE "BusinessType" SET "publicSlug"='tiffin',"publicName"='Tiffin services',"publicSummary"='Home-style meals',"imageKey"='tiffin',"displayOrder"=1 WHERE code='TIFFIN';
UPDATE "BusinessType" SET "publicSlug"='water-can',"publicName"='RO water cans',"publicSummary"='Purified drinking water',"imageKey"='water-can',"displayOrder"=2 WHERE code='RO_WATER';
UPDATE "BusinessType" SET "publicSlug"='milk',"publicName"='Milk delivery',"publicSummary"='Fresh milk every morning',"imageKey"='milk',"displayOrder"=3 WHERE code='MILK';

CREATE TABLE "City" (
 id uuid PRIMARY KEY, slug text NOT NULL, name text NOT NULL, state text NOT NULL
);
CREATE UNIQUE INDEX "City_slug_key" ON "City"(slug);
CREATE UNIQUE INDEX "City_state_name_key" ON "City"(state,name);
CREATE TABLE "Locality" (
 id uuid PRIMARY KEY, "cityId" uuid NOT NULL, slug text NOT NULL, name text NOT NULL,
 pincode varchar(6) NOT NULL CHECK (pincode ~ '^[1-9][0-9]{5}$'),
 latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
 longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
 CONSTRAINT "Locality_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"(id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "Locality_cityId_slug_key" ON "Locality"("cityId",slug);
CREATE INDEX "Locality_pincode_idx" ON "Locality"(pincode);
CREATE INDEX "Locality_latitude_longitude_idx" ON "Locality"(latitude,longitude);

-- Directory reference points, independent of business addresses or personal data.
INSERT INTO "City"(id,slug,name,state) VALUES
 (gen_random_uuid(),'indore','Indore','Madhya Pradesh'),(gen_random_uuid(),'surat','Surat','Gujarat');
INSERT INTO "Locality"(id,"cityId",slug,name,pincode,latitude,longitude)
 SELECT gen_random_uuid(),c.id,l.slug,l.name,l.pin,l.lat,l.lng FROM
 (VALUES ('indore','vijay-nagar','Vijay Nagar','452010',22.7567,75.8969),
 ('surat','adajan','Adajan','395009',21.1956,72.7965),
 ('surat','vesu','Vesu','395007',21.13953,72.77069)) AS l(city,slug,name,pin,lat,lng)
 JOIN "City" c ON c.slug=l.city;
COMMIT;
