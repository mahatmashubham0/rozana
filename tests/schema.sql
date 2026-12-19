-- Disposable database only. Fixtures and test grants are rolled back.
\set ON_ERROR_STOP on
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind='r'
    AND (c.relname='Tenant' OR EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=c.oid AND attname='tenantId'))
    AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity)) THEN
    RAISE EXCEPTION 'Tenant isolation missing';
  END IF;
END $$;
-- Deterministic fixtures make it easy to follow ownership across tables.
CREATE FUNCTION pg_temp.k(int) RETURNS uuid LANGUAGE sql IMMUTABLE AS
  $$ SELECT lpad($1::text,32,'0')::uuid $$;
INSERT INTO "BusinessType"(id,"updatedAt",code,name,enabled) VALUES (pg_temp.k(1),now(),'TEST_TIFFIN','Test Tiffin',true);
INSERT INTO "Tenant"(id,"updatedAt","primaryTypeId","businessName","ownerName",phone,address,"joinCode")
 SELECT pg_temp.k(i),now(),pg_temp.k(1),'Vendor '||i,'Owner','123','Surat','CODE'||i FROM generate_series(1,2) i;
INSERT INTO "User"(id,"updatedAt",email,name)
 SELECT pg_temp.k(i),now(),i||'@example.org','User '||i FROM generate_series(1,4) i;
INSERT INTO "Membership"(id,"updatedAt","tenantId","userId",role)
 VALUES (gen_random_uuid(),now(),pg_temp.k(1),pg_temp.k(1),'OWNER'),
 (gen_random_uuid(),now(),pg_temp.k(2),pg_temp.k(1),'MANAGER'),
 (gen_random_uuid(),now(),pg_temp.k(1),pg_temp.k(3),'ACCOUNTANT'),
 (gen_random_uuid(),now(),pg_temp.k(1),pg_temp.k(4),'OWNER');
INSERT INTO "Customer"(id,"updatedAt","tenantId",name,"liveFrom")
 SELECT pg_temp.k(i),now(),pg_temp.k(least(i,2)),'Customer '||i,'2026-06-13' FROM generate_series(1,3) i;
INSERT INTO "CustomerLink"(id,"updatedAt","tenantId","userId","customerId",status)
 SELECT gen_random_uuid(),now(),pg_temp.k(i),pg_temp.k(2),pg_temp.k(i),'ACTIVE' FROM generate_series(1,2) i;

DO $$
DECLARE
 t uuid := pg_temp.k(1);
 b uuid := pg_temp.k(2);
 d date := '2026-06-13';
BEGIN
 INSERT INTO "OpeningBalance"(id,"tenantId","updatedAt","customerId","netAmount","sourceKey","liveFrom")
 VALUES(t,t,now(),t,500,'import-1',d);
 BEGIN
  INSERT INTO "OpeningBalance"(id,"tenantId","updatedAt","customerId","netAmount","sourceKey","liveFrom")
  VALUES(b,t,now(),t,500,'import-2',d);
  RAISE EXCEPTION 'opening position duplicated';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 INSERT INTO "HistoricalPayment"(id,"tenantId","updatedAt","openingId","sourceKey","paidOn",amount,"liveFrom")
 VALUES(t,t,now(),t,'legacy',d-1,2500,d);
 BEGIN
  INSERT INTO "Payment"(id,"tenantId","updatedAt","customerId","operationKey","paidOn",amount,method,"liveFrom")
  VALUES(b,b,now(),t,'cross',d,20,'CASH',d);
  RAISE EXCEPTION 'cross-vendor customer';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 INSERT INTO "Subscription"(id,"tenantId","updatedAt","customerId","originalStart",status,pricing,"billingFrequency","agreedPrice","includedUnits","billedThroughAtOpening")
 VALUES(t,t,now(),t,'2026-06-01','ACTIVE','PREPAID_UNITS','MONTHLY',3000,30,'2026-06-30'),
       (b,b,now(),b,'2026-06-01','ACTIVE','PER_DELIVERY','MONTHLY',0,NULL,NULL);
 BEGIN
  INSERT INTO "OpeningUsage"(id,"tenantId","updatedAt","subscriptionId","totalUnits","consumedUnits")
  VALUES(t,t,now(),t,30,31);
  RAISE EXCEPTION 'impossible meal count';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO "OpeningUsage"(id,"tenantId","updatedAt","subscriptionId","totalUnits","consumedUnits")
 VALUES(t,t,now(),t,30,12);
 INSERT INTO "Service"(id,"tenantId","updatedAt",name,unit,"quantityStep","baseRate","businessTypeId")
 VALUES(t,t,now(),'Thali','meal',1,100,t);
 FOR i IN 1..3 LOOP
  INSERT INTO "ServiceSlot"(id,"tenantId","updatedAt",name,"startMinute")
  VALUES(pg_temp.k(i),t,now(),(ARRAY['Breakfast','Lunch','Dinner'])[i],(ARRAY[480,750,1140])[i]);
  INSERT INTO "SubscriptionItem"(id,"tenantId","updatedAt","subscriptionId","serviceId","slotId",quantity,"unitRate")
  VALUES(pg_temp.k(i),t,now(),t,t,pg_temp.k(i),1,100);
  INSERT INTO "Occurrence"(id,"tenantId","updatedAt","subscriptionId","itemId","serviceDate","plannedQuantity",status)
  VALUES(pg_temp.k(i),t,now(),t,pg_temp.k(i),d,1,'DELIVERED');
  INSERT INTO "Delivery"(id,"tenantId","updatedAt","subscriptionId","occurrenceId","operationKey","actualQuantity","unitRate","unitsDebited","deliveredAt","serviceDate")
  VALUES(pg_temp.k(i),t,now(),t,pg_temp.k(i),'deliver-'||i,1,100,1,now(),d);
 END LOOP;
 BEGIN
  INSERT INTO "Delivery"(id,"tenantId","updatedAt","subscriptionId","occurrenceId","operationKey","actualQuantity","unitRate","deliveredAt","serviceDate")
  VALUES(gen_random_uuid(),t,now(),t,t,'second-key',1,100,now(),d);
  RAISE EXCEPTION 'same occurrence delivered twice';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
  INSERT INTO "Charge"(id,"tenantId","updatedAt","customerId","sourceKey",kind,"serviceDate",description,quantity,"unitRate",amount,"liveFrom","subscriptionId","periodEnd")
  VALUES(t,t,now(),t,'rebill','PLAN_PERIOD',d,'June',1,3000,3000,d,t,'2026-06-30');
  RAISE EXCEPTION 'rebilled imported period';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO "Invoice"(id,"tenantId","updatedAt","customerId",number,"periodStart","periodEnd","dueDate","liveFrom")
 VALUES(t,t,now(),t,'INV-1','2026-07-01','2026-07-31','2026-08-01',d);
 INSERT INTO "Charge"(id,"tenantId","updatedAt","customerId","sourceKey",kind,"serviceDate",description,quantity,"unitRate",amount,"liveFrom","subscriptionId","periodEnd","invoiceId")
 VALUES(t,t,now(),t,'july','PLAN_PERIOD','2026-07-01','July',1,3000,3000,d,t,'2026-07-31',t);
 BEGIN
  INSERT INTO "Charge"(id,"tenantId","updatedAt","customerId","sourceKey",kind,"serviceDate",description,quantity,"unitRate",amount,"liveFrom","subscriptionId","periodEnd")
  VALUES(b,t,now(),t,'overlap','PLAN_PERIOD','2026-07-31','July again',1,3000,3000,d,t,'2026-08-31');
  RAISE EXCEPTION 'overlap';
 EXCEPTION WHEN exclusion_violation THEN NULL; END;
 BEGIN
  UPDATE "Charge" SET "unitRate"=1200, amount=1200 WHERE id=t;
  RAISE EXCEPTION 'changed history';
 EXCEPTION WHEN check_violation THEN NULL; END;
 UPDATE "Invoice" SET status='ISSUED' WHERE id=t;
 INSERT INTO "Payment"(id,"tenantId","updatedAt","customerId","operationKey","paidOn",amount,method,"liveFrom")
 VALUES(t,t,now(),t,'receipt','2026-07-01',4000,'CASH',d);
 BEGIN
  INSERT INTO "Payment"(id,"tenantId","updatedAt","customerId","operationKey","paidOn",amount,method,"liveFrom")
  VALUES(b,t,now(),t,'receipt','2026-07-01',4000,'CASH',d);
  RAISE EXCEPTION 'receipt replay';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 INSERT INTO "PaymentAllocation"(id,"tenantId","updatedAt","customerId","paymentId","invoiceId",amount)
 VALUES(t,t,now(),t,t,t,1500);
 BEGIN
  INSERT INTO "Refund"(id,"tenantId","updatedAt","operationKey","paymentId",reason,amount)
  VALUES(t,t,now(),'refund',t,'test',2600);
  RAISE EXCEPTION 'payment overdrawn';
 EXCEPTION WHEN check_violation THEN NULL; END;
 -- Same business, different customer. No cross-customer invoice charge.
 INSERT INTO "Customer"(id,"tenantId","updatedAt",name,"liveFrom")
 VALUES(pg_temp.k(4),t,now(),'Another',d);
 INSERT INTO "Subscription"(id,"tenantId","updatedAt","customerId","originalStart",status,pricing,"billingFrequency","agreedPrice")
 VALUES(pg_temp.k(4),t,now(),pg_temp.k(4),d,'ACTIVE','PER_DELIVERY','MONTHLY',0);
 BEGIN
  INSERT INTO "Charge"(id,"tenantId","updatedAt","customerId","sourceKey",kind,"serviceDate",description,quantity,"unitRate",amount,"liveFrom","subscriptionId","deliveryId")
  VALUES(b,t,now(),pg_temp.k(4),'bad-owner','DELIVERY',d,'Lunch',1,100,100,d,pg_temp.k(4),t);
  RAISE EXCEPTION 'charged another customer for the first customer delivery';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN
  INSERT INTO "Payment"(id,"tenantId","updatedAt","customerId","operationKey","paidOn",amount,method,"liveFrom")
  VALUES(b,t,now(),t,'past',d-1,100,'CASH',d);
  RAISE EXCEPTION 'historical payment posted live';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO "Occurrence"(id,"tenantId","updatedAt","subscriptionId","itemId","serviceDate","plannedQuantity")
 VALUES(pg_temp.k(4),t,now(),t,t,d+1,16);
 BEGIN
  INSERT INTO "Delivery"(id,"tenantId","updatedAt","subscriptionId","occurrenceId","operationKey","actualQuantity","unitRate","unitsDebited","deliveredAt","serviceDate")
  VALUES(pg_temp.k(4),t,now(),t,pg_temp.k(4),'over-limit',16,100,16,now(),d+1);
  RAISE EXCEPTION 'overdrew meal allowance';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  INSERT INTO "PaymentAllocation"(id,"tenantId","updatedAt","customerId","paymentId","invoiceId",amount)
  VALUES(b,t,now(),t,t,t,1600);
  RAISE EXCEPTION 'invoice overpaid';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;

CREATE ROLE foundation_probe NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT SELECT,INSERT,UPDATE ON "Membership","Tenant","CustomerLink","Customer","Payment","Subscription" TO foundation_probe;
SET LOCAL ROLE foundation_probe;
DO $$
BEGIN
 IF EXISTS (SELECT FROM "Customer") THEN RAISE EXCEPTION 'no context leakage'; END IF;
 PERFORM set_config('app.tenant_id',pg_temp.k(1)::text,true);
 PERFORM set_config('app.user_id',pg_temp.k(1)::text,true);
 IF (SELECT count(*) FROM "Customer") <> 2 OR EXISTS (SELECT FROM "Customer" WHERE "tenantId" <> pg_temp.k(1)) THEN RAISE EXCEPTION 'wrong scope'; END IF;
 BEGIN
  INSERT INTO "Customer"(id,"tenantId","updatedAt",name,"liveFrom") VALUES(gen_random_uuid(),pg_temp.k(2),now(),'outside',current_date);
  RAISE EXCEPTION 'cross-tenant write';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('app.tenant_id',pg_temp.k(2)::text,true);
 IF (SELECT count(*) FROM "Customer") <> 2 THEN RAISE EXCEPTION 'second vendor unavailable'; END IF;
 PERFORM set_config('app.user_id',pg_temp.k(4)::text,true);
 IF EXISTS (SELECT FROM "Customer") THEN RAISE EXCEPTION 'non-member access'; END IF;
 PERFORM set_config('app.user_id',pg_temp.k(2)::text,true);
 FOR i IN 1..2 LOOP
  PERFORM set_config('app.tenant_id',pg_temp.k(i)::text,true);
  IF linked_customer_id() IS DISTINCT FROM pg_temp.k(i) OR (SELECT count(*) FROM "Subscription") <> 1
    OR EXISTS (SELECT FROM "Customer") THEN RAISE EXCEPTION 'customer scope'; END IF;
 END LOOP;
 PERFORM set_config('app.tenant_id',pg_temp.k(1)::text,true);
 PERFORM set_config('app.user_id',pg_temp.k(3)::text,true);
 IF (SELECT count(*) FROM "Payment") <> 1 THEN RAISE EXCEPTION 'accountant read'; END IF;
 UPDATE "Customer" SET name='unexpected';
 IF FOUND THEN RAISE EXCEPTION 'accountant write'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
