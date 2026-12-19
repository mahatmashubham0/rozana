-- Run as the database owner after migrations. Never grant the runtime role to public users.
GRANT USAGE ON SCHEMA public TO razona_runtime;
GRANT SELECT,INSERT,UPDATE ON "AuthAccount","Session","PasswordResetToken" TO razona_runtime;
GRANT SELECT, INSERT (id,email,name,"signupIntent","emailVerifiedAt","updatedAt"),
  UPDATE (name,phone,"customerAddress","customerCity","customerReadyAt","updatedAt","emailVerifiedAt") ON "User" TO razona_runtime;
GRANT SELECT ON "Membership","Tenant","CustomerLink","BusinessType" TO razona_runtime;
GRANT EXECUTE ON FUNCTION public.my_workspaces(),
 public.open_tiffin_business(text,text,text,text,text,text,text,text,text),
 public.request_vendor_link(text) TO razona_runtime;

-- Read-only dashboard projections. Writes are limited to the profile, policy and personal inbox.
GRANT SELECT ON "TenantPolicy","Customer","Occurrence","Subscription","SubscriptionItem",
  "ServiceSlot","Delivery","QuantityRequest","LeaveRequest","Charge","OpeningBalance",
  "Payment","Refund","Notification","AuditLog" TO razona_runtime;
GRANT UPDATE ("businessName","ownerName","address","email","phone","area","city",
 "gstNumber","upiId","notes","logo","timezone","updatedAt") ON "Tenant" TO razona_runtime;
GRANT INSERT,UPDATE ON "TenantPolicy" TO razona_runtime;
GRANT UPDATE ("readAt","updatedAt") ON "Notification" TO razona_runtime;
GRANT INSERT ON "AuditLog" TO razona_runtime;

-- CRM. Existing forced vendor RLS remains in effect. No financial updates or deletes.
GRANT INSERT ON "Customer","Subscription","OpeningUsage","OpeningBalance","HistoricalPayment" TO razona_runtime;
GRANT SELECT ON "OpeningUsage","HistoricalPayment","HistoricalDelivery" TO razona_runtime;
GRANT UPDATE (name,phone,email,address,area,notes,"unitRate","defaultQuantity","isActive",
  "onVacation","archivedAt","updatedAt") ON "Customer" TO razona_runtime;
GRANT UPDATE (status,"customerId","respondedAt","updatedAt") ON "CustomerLink" TO razona_runtime;
-- The existing opening_limit trigger locks the subscription FOR UPDATE.
-- Column-level grants protect contract pricing and dates while allowing lifecycle updates.
GRANT UPDATE (status,"effectiveEnd","pausedOn","updatedAt") ON "Subscription" TO razona_runtime;

-- Phase 6: Catalog, Plans, Subscriptions, Lifecycle, and Menus (protected by forced RLS and triggers).
GRANT SELECT,INSERT,UPDATE ON "Service","ServiceSlot","Plan","SubscriptionItem","LeaveRequest","Occurrence","QuantityRequest" TO razona_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON "PlanItem","Schedule","Menu","MenuItem","WeeklyMenu","WeeklyMenuItem","VendorHoliday" TO razona_runtime;
GRANT SELECT,INSERT ON "SubscriptionEvent" TO razona_runtime;
GRANT EXECUTE ON FUNCTION public.customer_tenant_summary() TO razona_runtime;

-- Subscription accounts. The allocation guard locks the payment before a refund.
GRANT SELECT, INSERT ON "Installment","UnitEntry" TO razona_runtime;
GRANT UPDATE (status,"paymentId","decidedAt") ON "Installment" TO razona_runtime;
GRANT INSERT ON "Payment","Refund","Charge","Delivery" TO razona_runtime;
GRANT SELECT ON "PaymentAllocation" TO razona_runtime;
GRANT UPDATE ("updatedAt") ON "Payment" TO razona_runtime;

GRANT SELECT, INSERT, UPDATE ON "Route","RouteStop" TO razona_runtime;
GRANT SELECT,INSERT ON "Invoice" TO razona_runtime;
GRANT UPDATE ("status","appliedCredit","updatedAt") ON "Invoice" TO razona_runtime;
GRANT INSERT ON "PaymentAllocation","Notification" TO razona_runtime;
GRANT UPDATE ("released","updatedAt") ON "PaymentAllocation" TO razona_runtime;
GRANT UPDATE ("invoiceId","updatedAt") ON "Charge" TO razona_runtime;
GRANT UPDATE ("customerPreferences") ON "User" TO razona_runtime;
GRANT SELECT,INSERT ON "Ticket","TicketMessage" TO razona_runtime;
GRANT UPDATE (status,decision,"resolvedAt","updatedAt") ON "Ticket" TO razona_runtime;
GRANT UPDATE ("mealPreference","customPreference") ON "Subscription" TO razona_runtime;
-- Public geographic directory. The runtime role cannot change reference data.
GRANT SELECT ON "City","Locality" TO razona_runtime;
-- Marketplace discovery. No direct privileges on drafts or write access to views.
GRANT SELECT ON "PublicStore","PublicArea","PublicOffer","PublicReview" TO razona_runtime;
-- Marketplace settings, saved vendors and subscription requests.
GRANT SELECT, INSERT ON "Storefront","StoreImage","MarketRequest" TO razona_runtime;
GRANT UPDATE (status,"approvedAt",name,description,cover,logo,gallery,cuisines,"searchTerms","localityId",latitude,longitude,"radiusMeters","paymentOptions",policies,menu,faqs,accepting,hours,"menuIds") ON "Storefront" TO razona_runtime;
GRANT SELECT,INSERT,DELETE ON "StoreCoverage","ListedPlan","StoreFavorite" TO razona_runtime;
GRANT UPDATE (status,"decidedAt","subscriptionId") ON "MarketRequest" TO razona_runtime;
GRANT INSERT (id,"tenantId","userId",status,"createdAt","updatedAt") ON "CustomerLink" TO razona_runtime;
GRANT SELECT ON "PublicImage" TO razona_runtime;
