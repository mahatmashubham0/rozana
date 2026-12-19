-- Called only by the disposable integration suite. Tenant and manager are test accounts.
BEGIN;
\if :{?manager}
INSERT INTO "Membership"(id,"updatedAt","tenantId","userId",role)
VALUES(gen_random_uuid(),now(),:'tenant',:'manager','MANAGER');
\endif
SELECT set_config('test.vendor',:'tenant',true);
DO $$
DECLARE
 t uuid := current_setting('test.vendor')::uuid;
 b uuid := gen_random_uuid();
 d date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
 slot uuid;
BEGIN
 INSERT INTO "Customer"(id,"updatedAt","tenantId",name,"liveFrom","isActive","onVacation","archivedAt") VALUES
 (t,now(),t,'Regular',d,true,false,NULL),(b,now(),t,'Paused',d,false,false,NULL),
 (gen_random_uuid(),now(),t,'Away',d,true,true,NULL),(gen_random_uuid(),now(),t,'Former',d,false,false,now());
 INSERT INTO "OpeningBalance"(id,"tenantId","updatedAt","customerId","netAmount","sourceKey","liveFrom")
 VALUES(t,t,now(),t,500,'import-1',d);
 INSERT INTO "HistoricalPayment"(id,"tenantId","updatedAt","openingId","sourceKey","paidOn",amount,"liveFrom")
 VALUES(t,t,now(),t,'legacy',d-1,2500,d);
 INSERT INTO "Subscription"(id,"tenantId","updatedAt","customerId","originalStart","originalEnd",status,pricing,"billingFrequency","agreedPrice")
 VALUES(t,t,now(),t,d,d+4,'ACTIVE','FIXED_PERIOD','MONTHLY',3000);
 INSERT INTO "Service"(id,"tenantId","updatedAt",name,unit,"quantityStep","baseRate","businessTypeId")
 SELECT t,t,now(),'Thali','meal',1,100,"primaryTypeId" FROM "Tenant" WHERE id=t;
 FOR i IN 1..3 LOOP
  slot:=gen_random_uuid();
  INSERT INTO "ServiceSlot"(id,"tenantId","updatedAt",name,"startMinute")
  VALUES(slot,t,now(),(ARRAY['Breakfast','Lunch','Dinner'])[i],(ARRAY[480,750,1140])[i]);
  INSERT INTO "SubscriptionItem"(id,"tenantId","updatedAt","subscriptionId","serviceId","slotId",quantity,"unitRate")
  VALUES(slot,t,now(),t,t,slot,i,100);
  INSERT INTO "Occurrence"(id,"tenantId","updatedAt","subscriptionId","itemId","serviceDate","plannedQuantity",status)
  VALUES(slot,t,now(),t,slot,d,i,(CASE WHEN i=1 THEN 'DELIVERED' ELSE 'SCHEDULED' END)::"ServiceState");
 END LOOP;
 INSERT INTO "Charge"(id,"tenantId","updatedAt","customerId","sourceKey",kind,"serviceDate",description,quantity,"unitRate",amount,"liveFrom","subscriptionId","periodEnd")
 VALUES(t,t,now(),t,'today','PLAN_PERIOD',d,'Plan',1,3000,3000,d,t,d+4);
 INSERT INTO "Payment"(id,"tenantId","updatedAt","customerId","operationKey","paidOn",amount,method,"liveFrom")
 VALUES(t,t,now(),t,'partial',d,1000,'CASH',d),(b,t,now(),b,'advance',d,4000,'CASH',d);
 INSERT INTO "Refund"(id,"tenantId","updatedAt","operationKey","paymentId",reason,amount)
 VALUES(t,t,now(),'refund',t,'test',200);
END $$;
COMMIT;
