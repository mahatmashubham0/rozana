-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "MemberRole" AS ENUM ('OWNER', 'MANAGER', 'ACCOUNTANT', 'DELIVERY');

-- CreateEnum
CREATE TYPE "LeavePolicy" AS ENUM ('DISABLED', 'AUTOMATIC', 'APPROVAL_REQUIRED');

-- CreateEnum
CREATE TYPE "ExtensionRule" AS ENUM ('NONE', 'PER_LEAVE_DAY', 'PER_SKIPPED_SLOT');

-- CreateEnum
CREATE TYPE "CutoffMode" AS ENUM ('DISABLED', 'BEFORE_SLOT', 'LOCAL_CLOCK');

-- CreateEnum
CREATE TYPE "Pricing" AS ENUM ('PER_DELIVERY', 'FIXED_PERIOD', 'PREPAID_UNITS');

-- CreateEnum
CREATE TYPE "Frequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'ONE_TIME');

-- CreateEnum
CREATE TYPE "RequestState" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SubscriptionState" AS ENUM ('SCHEDULED', 'ACTIVE', 'PAUSED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "ServiceState" AS ENUM ('SCHEDULED', 'SKIPPED', 'ON_LEAVE', 'CANCELLED', 'FAILED', 'DELIVERED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'OTHER');

-- CreateEnum
CREATE TYPE "InvoiceState" AS ENUM ('DRAFT', 'ISSUED', 'PARTIAL', 'PAID', 'VOID');

-- CreateEnum
CREATE TYPE "ChargeKind" AS ENUM ('DELIVERY', 'PLAN_PERIOD', 'EXTRA', 'DISCOUNT');

-- CreateEnum
CREATE TYPE "TicketState" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED');

-- CreateEnum
CREATE TYPE "LinkState" AS ENUM ('PENDING', 'ACTIVE', 'REJECTED', 'UNLINKED');

-- CreateEnum
CREATE TYPE "InviteState" AS ENUM ('PENDING', 'CLAIMED', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "PlatformPlanState" AS ENUM ('TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SubscriptionAction" AS ENUM ('PAUSE', 'RESUME', 'SKIP', 'CANCEL', 'RENEW', 'EXTEND');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "isPlatformAdmin" BOOLEAN NOT NULL DEFAULT false,
    "disabledAt" TIMESTAMPTZ(3),
    "emailVerifiedAt" TIMESTAMPTZ(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthAccount" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "provider" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "passwordHash" TEXT,
    "userId" UUID NOT NULL,

    CONSTRAINT "AuthAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "userId" UUID NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessType" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "BusinessType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tenant" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "businessName" TEXT NOT NULL,
    "ownerName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "address" TEXT NOT NULL,
    "area" TEXT,
    "city" TEXT,
    "gstNumber" TEXT,
    "upiId" TEXT,
    "notes" TEXT,
    "joinCode" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "archivedAt" TIMESTAMPTZ(3),
    "primaryTypeId" UUID NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "role" "MemberRole" NOT NULL,
    "deactivatedAt" TIMESTAMPTZ(3),
    "userId" UUID NOT NULL,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantPolicy" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "skipMode" "CutoffMode" NOT NULL,
    "leadMinutes" INTEGER,
    "clockMinute" INTEGER,
    "daysBefore" INTEGER,
    "leavePolicy" "LeavePolicy" NOT NULL,
    "leaveNoticeHours" INTEGER,
    "maxLeaveDays" INTEGER,
    "extensionRule" "ExtensionRule" NOT NULL,
    "extensionLimitDays" INTEGER,

    CONSTRAINT "TenantPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "area" TEXT,
    "notes" TEXT,
    "onVacation" BOOLEAN NOT NULL DEFAULT false,
    "archivedAt" TIMESTAMPTZ(3),
    "externalKey" TEXT,
    "liveFrom" DATE NOT NULL,
    "serviceStart" DATE,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerLink" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "LinkState" NOT NULL DEFAULT 'PENDING',
    "respondedAt" TIMESTAMPTZ(3),
    "customerId" UUID,
    "userId" UUID NOT NULL,

    CONSTRAINT "CustomerLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invite" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "InviteState" NOT NULL DEFAULT 'PENDING',
    "claimedAt" TIMESTAMPTZ(3),
    "customerId" UUID NOT NULL,
    "claimedById" UUID,

    CONSTRAINT "Invite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpeningBalance" (
    "liveFrom" DATE NOT NULL,
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "netAmount" DECIMAL(16,2) NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "customerId" UUID NOT NULL,

    CONSTRAINT "OpeningBalance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistoricalPayment" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "paidOn" DATE,
    "amount" DECIMAL(16,2) NOT NULL,
    "method" "PaymentMethod",
    "reference" TEXT,
    "openingId" UUID NOT NULL,
    "liveFrom" DATE NOT NULL,

    CONSTRAINT "HistoricalPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Service" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantityStep" DECIMAL(12,3) NOT NULL,
    "baseRate" DECIMAL(16,2) NOT NULL,
    "archivedAt" TIMESTAMPTZ(3),
    "businessTypeId" UUID NOT NULL,

    CONSTRAINT "Service_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceSlot" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "startMinute" INTEGER NOT NULL,

    CONSTRAINT "ServiceSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "pricing" "Pricing" NOT NULL,
    "billingFrequency" "Frequency" NOT NULL,
    "price" DECIMAL(16,2) NOT NULL,
    "includedUnits" DECIMAL(12,3),
    "archivedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanItem" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unitRate" DECIMAL(16,2) NOT NULL,
    "planId" UUID NOT NULL,
    "serviceId" UUID NOT NULL,
    "slotId" UUID NOT NULL,

    CONSTRAINT "PlanItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "billedThroughAtOpening" DATE,
    "includedUnits" DECIMAL(12,3),
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "sourceKey" TEXT,
    "originalStart" DATE NOT NULL,
    "originalEnd" DATE,
    "effectiveEnd" DATE,
    "status" "SubscriptionState" NOT NULL,
    "pricing" "Pricing" NOT NULL,
    "billingFrequency" "Frequency" NOT NULL,
    "agreedPrice" DECIMAL(16,2) NOT NULL,
    "customerId" UUID NOT NULL,
    "planId" UUID,
    "renewedFromId" UUID,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpeningUsage" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "totalUnits" DECIMAL(12,3) NOT NULL,
    "consumedUnits" DECIMAL(12,3) NOT NULL,
    "subscriptionId" UUID NOT NULL,

    CONSTRAINT "OpeningUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionItem" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unitRate" DECIMAL(16,2) NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "serviceId" UUID NOT NULL,
    "slotId" UUID NOT NULL,

    CONSTRAINT "SubscriptionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Schedule" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "weekday" INTEGER NOT NULL,
    "itemId" UUID NOT NULL,

    CONSTRAINT "Schedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaveRequest" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "reason" TEXT,
    "status" "RequestState" NOT NULL DEFAULT 'PENDING',
    "extensionDays" INTEGER NOT NULL DEFAULT 0,
    "respondedAt" TIMESTAMPTZ(3),
    "subscriptionId" UUID NOT NULL,
    "slotId" UUID,

    CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Occurrence" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "serviceDate" DATE NOT NULL,
    "plannedQuantity" DECIMAL(12,3) NOT NULL,
    "status" "ServiceState" NOT NULL DEFAULT 'SCHEDULED',
    "itemId" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,

    CONSTRAINT "Occurrence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuantityRequest" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "originalQuantity" DECIMAL(12,3) NOT NULL,
    "requestedQuantity" DECIMAL(12,3) NOT NULL,
    "status" "RequestState" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "respondedAt" TIMESTAMPTZ(3),
    "occurrenceId" UUID NOT NULL,

    CONSTRAINT "QuantityRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Route" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "area" TEXT,
    "assignedToId" UUID,

    CONSTRAINT "Route_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RouteStop" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "position" INTEGER NOT NULL,
    "routeId" UUID NOT NULL,
    "customerId" UUID NOT NULL,

    CONSTRAINT "RouteStop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Delivery" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "operationKey" TEXT NOT NULL,
    "actualQuantity" DECIMAL(12,3) NOT NULL,
    "unitRate" DECIMAL(16,2) NOT NULL,
    "deliveredAt" TIMESTAMPTZ(3) NOT NULL,
    "notes" TEXT,
    "proofUrl" TEXT,
    "occurrenceId" UUID NOT NULL,
    "staffId" UUID,
    "stopId" UUID,
    "unitsDebited" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "subscriptionId" UUID NOT NULL,
    "serviceDate" DATE NOT NULL,

    CONSTRAINT "Delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Menu" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "serviceDate" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "slotId" UUID NOT NULL,

    CONSTRAINT "Menu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuItem" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "menuId" UUID NOT NULL,

    CONSTRAINT "MenuItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attendance" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "recordedAt" TIMESTAMPTZ(3) NOT NULL,
    "viaQr" BOOLEAN NOT NULL DEFAULT false,
    "occurrenceId" UUID NOT NULL,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "number" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "dueDate" DATE NOT NULL,
    "status" "InvoiceState" NOT NULL DEFAULT 'DRAFT',
    "pdfUrl" TEXT,
    "customerId" UUID NOT NULL,
    "liveFrom" DATE NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Charge" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "kind" "ChargeKind" NOT NULL,
    "serviceDate" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unitRate" DECIMAL(16,2) NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "customerId" UUID NOT NULL,
    "subscriptionId" UUID,
    "deliveryId" UUID,
    "invoiceId" UUID,
    "liveFrom" DATE NOT NULL,
    "periodEnd" DATE,

    CONSTRAINT "Charge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "operationKey" TEXT NOT NULL,
    "paidOn" DATE NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT,
    "notes" TEXT,
    "customerId" UUID NOT NULL,
    "liveFrom" DATE NOT NULL,
    "externalTransactionId" TEXT,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAllocation" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "customerId" UUID NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "paymentId" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,

    CONSTRAINT "PaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Refund" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "operationKey" TEXT NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "paymentId" UUID NOT NULL,

    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "incurredOn" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "notes" TEXT,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ticket" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "category" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "TicketState" NOT NULL DEFAULT 'OPEN',
    "resolvedAt" TIMESTAMPTZ(3),
    "customerId" UUID NOT NULL,

    CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketMessage" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "body" TEXT NOT NULL,
    "attachmentUrl" TEXT,
    "ticketId" UUID NOT NULL,
    "authorId" UUID NOT NULL,

    CONSTRAINT "TicketMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "eventKey" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "readAt" TIMESTAMPTZ(3),
    "userId" UUID NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserDevice" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "token" TEXT NOT NULL,
    "userId" UUID NOT NULL,

    CONSTRAINT "UserDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "details" JSONB,
    "actorId" UUID,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaasPlan" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "price" DECIMAL(16,2) NOT NULL,
    "billingFrequency" "Frequency" NOT NULL,
    "features" JSONB NOT NULL,

    CONSTRAINT "SaasPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantSubscription" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3),
    "status" "PlatformPlanState" NOT NULL,
    "planId" UUID NOT NULL,

    CONSTRAINT "TenantSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaasInvoice" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "number" TEXT NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "dueOn" DATE NOT NULL,
    "status" "InvoiceState" NOT NULL,
    "subscriptionId" UUID NOT NULL,

    CONSTRAINT "SaasInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaasPayment" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "gatewayReference" TEXT NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "paidAt" TIMESTAMPTZ(3) NOT NULL,
    "invoiceId" UUID NOT NULL,

    CONSTRAINT "SaasPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionEvent" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "occurrenceId" UUID,
    "action" "SubscriptionAction" NOT NULL,
    "effectiveOn" DATE NOT NULL,
    "operationKey" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistoricalDelivery" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "openingId" UUID NOT NULL,
    "liveFrom" DATE NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "serviceDate" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unitRate" DECIMAL(16,2) NOT NULL,
    "delivered" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HistoricalDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "usedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "AuthAccount_userId_idx" ON "AuthAccount"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AuthAccount_provider_subject_key" ON "AuthAccount"("provider", "subject");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessType_code_key" ON "BusinessType"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_joinCode_key" ON "Tenant"("joinCode");

-- CreateIndex
CREATE INDEX "Tenant_primaryTypeId_idx" ON "Tenant"("primaryTypeId");

-- CreateIndex
CREATE INDEX "Membership_userId_deactivatedAt_idx" ON "Membership"("userId", "deactivatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_tenantId_id_key" ON "Membership"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_tenantId_userId_key" ON "Membership"("tenantId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantPolicy_tenantId_key" ON "TenantPolicy"("tenantId");

-- CreateIndex
CREATE INDEX "Customer_tenantId_name_idx" ON "Customer"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_tenantId_id_key" ON "Customer"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_tenantId_externalKey_key" ON "Customer"("tenantId", "externalKey");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_tenantId_id_liveFrom_key" ON "Customer"("tenantId", "id", "liveFrom");

-- CreateIndex
CREATE INDEX "CustomerLink_userId_status_idx" ON "CustomerLink"("userId", "status");

-- CreateIndex
CREATE INDEX "CustomerLink_tenantId_status_createdAt_idx" ON "CustomerLink"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerLink_tenantId_userId_key" ON "CustomerLink"("tenantId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerLink_tenantId_customerId_key" ON "CustomerLink"("tenantId", "customerId");

-- CreateIndex
CREATE UNIQUE INDEX "Invite_tokenHash_key" ON "Invite"("tokenHash");

-- CreateIndex
CREATE INDEX "Invite_tenantId_customerId_status_idx" ON "Invite"("tenantId", "customerId", "status");

-- CreateIndex
CREATE INDEX "Invite_claimedById_idx" ON "Invite"("claimedById");

-- CreateIndex
CREATE UNIQUE INDEX "OpeningBalance_tenantId_customerId_key" ON "OpeningBalance"("tenantId", "customerId");

-- CreateIndex
CREATE UNIQUE INDEX "OpeningBalance_tenantId_customerId_liveFrom_key" ON "OpeningBalance"("tenantId", "customerId", "liveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "OpeningBalance_tenantId_sourceKey_key" ON "OpeningBalance"("tenantId", "sourceKey");

-- CreateIndex
CREATE UNIQUE INDEX "OpeningBalance_tenantId_id_liveFrom_key" ON "OpeningBalance"("tenantId", "id", "liveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "HistoricalPayment_tenantId_openingId_sourceKey_key" ON "HistoricalPayment"("tenantId", "openingId", "sourceKey");

-- CreateIndex
CREATE INDEX "Service_businessTypeId_idx" ON "Service"("businessTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "Service_tenantId_id_key" ON "Service"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Service_tenantId_name_key" ON "Service"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceSlot_tenantId_id_key" ON "ServiceSlot"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceSlot_tenantId_name_key" ON "ServiceSlot"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Plan_tenantId_id_key" ON "Plan"("tenantId", "id");

-- CreateIndex
CREATE INDEX "PlanItem_tenantId_serviceId_idx" ON "PlanItem"("tenantId", "serviceId");

-- CreateIndex
CREATE INDEX "PlanItem_tenantId_slotId_idx" ON "PlanItem"("tenantId", "slotId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanItem_tenantId_planId_serviceId_slotId_key" ON "PlanItem"("tenantId", "planId", "serviceId", "slotId");

-- CreateIndex
CREATE INDEX "Subscription_tenantId_status_effectiveEnd_idx" ON "Subscription"("tenantId", "status", "effectiveEnd");

-- CreateIndex
CREATE INDEX "Subscription_tenantId_planId_idx" ON "Subscription"("tenantId", "planId");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_tenantId_id_key" ON "Subscription"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_tenantId_customerId_sourceKey_key" ON "Subscription"("tenantId", "customerId", "sourceKey");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_tenantId_customerId_id_key" ON "Subscription"("tenantId", "customerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_tenantId_customerId_renewedFromId_key" ON "Subscription"("tenantId", "customerId", "renewedFromId");

-- CreateIndex
CREATE UNIQUE INDEX "OpeningUsage_tenantId_subscriptionId_key" ON "OpeningUsage"("tenantId", "subscriptionId");

-- CreateIndex
CREATE INDEX "SubscriptionItem_tenantId_serviceId_idx" ON "SubscriptionItem"("tenantId", "serviceId");

-- CreateIndex
CREATE INDEX "SubscriptionItem_tenantId_slotId_idx" ON "SubscriptionItem"("tenantId", "slotId");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionItem_tenantId_id_key" ON "SubscriptionItem"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionItem_tenantId_subscriptionId_serviceId_slotId_key" ON "SubscriptionItem"("tenantId", "subscriptionId", "serviceId", "slotId");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionItem_tenantId_subscriptionId_id_key" ON "SubscriptionItem"("tenantId", "subscriptionId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Schedule_tenantId_itemId_weekday_key" ON "Schedule"("tenantId", "itemId", "weekday");

-- CreateIndex
CREATE INDEX "LeaveRequest_tenantId_status_startsOn_idx" ON "LeaveRequest"("tenantId", "status", "startsOn");

-- CreateIndex
CREATE INDEX "LeaveRequest_tenantId_subscriptionId_startsOn_idx" ON "LeaveRequest"("tenantId", "subscriptionId", "startsOn");

-- CreateIndex
CREATE INDEX "LeaveRequest_tenantId_slotId_idx" ON "LeaveRequest"("tenantId", "slotId");

-- CreateIndex
CREATE INDEX "Occurrence_tenantId_serviceDate_status_idx" ON "Occurrence"("tenantId", "serviceDate", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Occurrence_tenantId_id_key" ON "Occurrence"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Occurrence_tenantId_itemId_serviceDate_key" ON "Occurrence"("tenantId", "itemId", "serviceDate");

-- CreateIndex
CREATE UNIQUE INDEX "Occurrence_tenantId_subscriptionId_id_key" ON "Occurrence"("tenantId", "subscriptionId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Occurrence_tenantId_subscriptionId_serviceDate_id_key" ON "Occurrence"("tenantId", "subscriptionId", "serviceDate", "id");

-- CreateIndex
CREATE INDEX "QuantityRequest_tenantId_status_createdAt_idx" ON "QuantityRequest"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "QuantityRequest_tenantId_occurrenceId_idx" ON "QuantityRequest"("tenantId", "occurrenceId");

-- CreateIndex
CREATE INDEX "Route_tenantId_assignedToId_idx" ON "Route"("tenantId", "assignedToId");

-- CreateIndex
CREATE UNIQUE INDEX "Route_tenantId_id_key" ON "Route"("tenantId", "id");

-- CreateIndex
CREATE INDEX "RouteStop_tenantId_customerId_idx" ON "RouteStop"("tenantId", "customerId");

-- CreateIndex
CREATE UNIQUE INDEX "RouteStop_tenantId_id_key" ON "RouteStop"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "RouteStop_tenantId_routeId_position_key" ON "RouteStop"("tenantId", "routeId", "position");

-- CreateIndex
CREATE INDEX "Delivery_tenantId_deliveredAt_idx" ON "Delivery"("tenantId", "deliveredAt");

-- CreateIndex
CREATE INDEX "Delivery_tenantId_staffId_idx" ON "Delivery"("tenantId", "staffId");

-- CreateIndex
CREATE INDEX "Delivery_tenantId_stopId_idx" ON "Delivery"("tenantId", "stopId");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_tenantId_operationKey_key" ON "Delivery"("tenantId", "operationKey");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_tenantId_subscriptionId_serviceDate_id_key" ON "Delivery"("tenantId", "subscriptionId", "serviceDate", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_tenantId_subscriptionId_serviceDate_occurrenceId_key" ON "Delivery"("tenantId", "subscriptionId", "serviceDate", "occurrenceId");

-- CreateIndex
CREATE INDEX "Menu_tenantId_serviceDate_idx" ON "Menu"("tenantId", "serviceDate");

-- CreateIndex
CREATE UNIQUE INDEX "Menu_tenantId_id_key" ON "Menu"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Menu_tenantId_slotId_serviceDate_key" ON "Menu"("tenantId", "slotId", "serviceDate");

-- CreateIndex
CREATE INDEX "MenuItem_tenantId_menuId_idx" ON "MenuItem"("tenantId", "menuId");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_tenantId_occurrenceId_key" ON "Attendance"("tenantId", "occurrenceId");

-- CreateIndex
CREATE INDEX "Invoice_tenantId_customerId_periodStart_idx" ON "Invoice"("tenantId", "customerId", "periodStart");

-- CreateIndex
CREATE INDEX "Invoice_tenantId_status_dueDate_idx" ON "Invoice"("tenantId", "status", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_tenantId_number_key" ON "Invoice"("tenantId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_tenantId_customerId_id_key" ON "Invoice"("tenantId", "customerId", "id");

-- CreateIndex
CREATE INDEX "Charge_tenantId_customerId_serviceDate_idx" ON "Charge"("tenantId", "customerId", "serviceDate");

-- CreateIndex
CREATE INDEX "Charge_tenantId_serviceDate_idx" ON "Charge"("tenantId", "serviceDate");

-- CreateIndex
CREATE INDEX "Charge_tenantId_customerId_invoiceId_idx" ON "Charge"("tenantId", "customerId", "invoiceId");

-- CreateIndex
CREATE INDEX "Charge_tenantId_customerId_subscriptionId_idx" ON "Charge"("tenantId", "customerId", "subscriptionId");

-- CreateIndex
CREATE UNIQUE INDEX "Charge_tenantId_sourceKey_key" ON "Charge"("tenantId", "sourceKey");

-- CreateIndex
CREATE UNIQUE INDEX "Charge_tenantId_subscriptionId_serviceDate_deliveryId_key" ON "Charge"("tenantId", "subscriptionId", "serviceDate", "deliveryId");

-- CreateIndex
CREATE INDEX "Payment_tenantId_customerId_paidOn_idx" ON "Payment"("tenantId", "customerId", "paidOn");

-- CreateIndex
CREATE INDEX "Payment_tenantId_paidOn_idx" ON "Payment"("tenantId", "paidOn");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_tenantId_id_key" ON "Payment"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_tenantId_operationKey_key" ON "Payment"("tenantId", "operationKey");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_tenantId_customerId_id_key" ON "Payment"("tenantId", "customerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_tenantId_method_externalTransactionId_key" ON "Payment"("tenantId", "method", "externalTransactionId");

-- CreateIndex
CREATE INDEX "PaymentAllocation_tenantId_customerId_invoiceId_idx" ON "PaymentAllocation"("tenantId", "customerId", "invoiceId");

-- CreateIndex
CREATE INDEX "PaymentAllocation_tenantId_customerId_paymentId_idx" ON "PaymentAllocation"("tenantId", "customerId", "paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAllocation_tenantId_paymentId_invoiceId_key" ON "PaymentAllocation"("tenantId", "paymentId", "invoiceId");

-- CreateIndex
CREATE INDEX "Refund_tenantId_paymentId_idx" ON "Refund"("tenantId", "paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "Refund_tenantId_operationKey_key" ON "Refund"("tenantId", "operationKey");

-- CreateIndex
CREATE INDEX "Expense_tenantId_incurredOn_idx" ON "Expense"("tenantId", "incurredOn");

-- CreateIndex
CREATE INDEX "Ticket_tenantId_status_createdAt_idx" ON "Ticket"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Ticket_tenantId_customerId_createdAt_idx" ON "Ticket"("tenantId", "customerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_tenantId_id_key" ON "Ticket"("tenantId", "id");

-- CreateIndex
CREATE INDEX "TicketMessage_tenantId_ticketId_createdAt_idx" ON "TicketMessage"("tenantId", "ticketId", "createdAt");

-- CreateIndex
CREATE INDEX "TicketMessage_authorId_idx" ON "TicketMessage"("authorId");

-- CreateIndex
CREATE INDEX "Notification_tenantId_userId_createdAt_idx" ON "Notification"("tenantId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_idx" ON "Notification"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_tenantId_userId_eventKey_key" ON "Notification"("tenantId", "userId", "eventKey");

-- CreateIndex
CREATE UNIQUE INDEX "UserDevice_token_key" ON "UserDevice"("token");

-- CreateIndex
CREATE INDEX "UserDevice_userId_idx" ON "UserDevice"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_tenantId_createdAt_idx" ON "AuditLog"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_idx" ON "AuditLog"("actorId");

-- CreateIndex
CREATE UNIQUE INDEX "SaasPlan_name_key" ON "SaasPlan"("name");

-- CreateIndex
CREATE INDEX "TenantSubscription_tenantId_status_idx" ON "TenantSubscription"("tenantId", "status");

-- CreateIndex
CREATE INDEX "TenantSubscription_planId_idx" ON "TenantSubscription"("planId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantSubscription_tenantId_id_key" ON "TenantSubscription"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SaasInvoice_number_key" ON "SaasInvoice"("number");

-- CreateIndex
CREATE INDEX "SaasInvoice_tenantId_subscriptionId_idx" ON "SaasInvoice"("tenantId", "subscriptionId");

-- CreateIndex
CREATE UNIQUE INDEX "SaasInvoice_tenantId_id_key" ON "SaasInvoice"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SaasPayment_gatewayReference_key" ON "SaasPayment"("gatewayReference");

-- CreateIndex
CREATE INDEX "SaasPayment_tenantId_invoiceId_idx" ON "SaasPayment"("tenantId", "invoiceId");

-- CreateIndex
CREATE INDEX "SubscriptionEvent_tenantId_subscriptionId_effectiveOn_idx" ON "SubscriptionEvent"("tenantId", "subscriptionId", "effectiveOn");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionEvent_tenantId_operationKey_key" ON "SubscriptionEvent"("tenantId", "operationKey");

-- CreateIndex
CREATE INDEX "HistoricalDelivery_tenantId_openingId_serviceDate_idx" ON "HistoricalDelivery"("tenantId", "openingId", "serviceDate");

-- CreateIndex
CREATE UNIQUE INDEX "HistoricalDelivery_tenantId_openingId_sourceKey_key" ON "HistoricalDelivery"("tenantId", "openingId", "sourceKey");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_expiresAt_idx" ON "PasswordResetToken"("userId", "expiresAt");

-- AddForeignKey
ALTER TABLE "AuthAccount" ADD CONSTRAINT "AuthAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_primaryTypeId_fkey" FOREIGN KEY ("primaryTypeId") REFERENCES "BusinessType"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TenantPolicy" ADD CONSTRAINT "TenantPolicy_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CustomerLink" ADD CONSTRAINT "CustomerLink_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CustomerLink" ADD CONSTRAINT "CustomerLink_tenantId_customerId_fkey" FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CustomerLink" ADD CONSTRAINT "CustomerLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Invite" ADD CONSTRAINT "Invite_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Invite" ADD CONSTRAINT "Invite_tenantId_customerId_fkey" FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Invite" ADD CONSTRAINT "Invite_claimedById_fkey" FOREIGN KEY ("claimedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "OpeningBalance" ADD CONSTRAINT "OpeningBalance_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "OpeningBalance" ADD CONSTRAINT "OpeningBalance_tenantId_customerId_liveFrom_fkey" FOREIGN KEY ("tenantId", "customerId", "liveFrom") REFERENCES "Customer"("tenantId", "id", "liveFrom") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "HistoricalPayment" ADD CONSTRAINT "HistoricalPayment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "HistoricalPayment" ADD CONSTRAINT "HistoricalPayment_tenantId_openingId_liveFrom_fkey" FOREIGN KEY ("tenantId", "openingId", "liveFrom") REFERENCES "OpeningBalance"("tenantId", "id", "liveFrom") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Service" ADD CONSTRAINT "Service_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Service" ADD CONSTRAINT "Service_businessTypeId_fkey" FOREIGN KEY ("businessTypeId") REFERENCES "BusinessType"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ServiceSlot" ADD CONSTRAINT "ServiceSlot_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PlanItem" ADD CONSTRAINT "PlanItem_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PlanItem" ADD CONSTRAINT "PlanItem_tenantId_planId_fkey" FOREIGN KEY ("tenantId", "planId") REFERENCES "Plan"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PlanItem" ADD CONSTRAINT "PlanItem_tenantId_serviceId_fkey" FOREIGN KEY ("tenantId", "serviceId") REFERENCES "Service"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PlanItem" ADD CONSTRAINT "PlanItem_tenantId_slotId_fkey" FOREIGN KEY ("tenantId", "slotId") REFERENCES "ServiceSlot"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_tenantId_customerId_fkey" FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_tenantId_planId_fkey" FOREIGN KEY ("tenantId", "planId") REFERENCES "Plan"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_tenantId_customerId_renewedFromId_fkey" FOREIGN KEY ("tenantId", "customerId", "renewedFromId") REFERENCES "Subscription"("tenantId", "customerId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "OpeningUsage" ADD CONSTRAINT "OpeningUsage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "OpeningUsage" ADD CONSTRAINT "OpeningUsage_tenantId_subscriptionId_fkey" FOREIGN KEY ("tenantId", "subscriptionId") REFERENCES "Subscription"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SubscriptionItem" ADD CONSTRAINT "SubscriptionItem_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SubscriptionItem" ADD CONSTRAINT "SubscriptionItem_tenantId_subscriptionId_fkey" FOREIGN KEY ("tenantId", "subscriptionId") REFERENCES "Subscription"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SubscriptionItem" ADD CONSTRAINT "SubscriptionItem_tenantId_serviceId_fkey" FOREIGN KEY ("tenantId", "serviceId") REFERENCES "Service"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SubscriptionItem" ADD CONSTRAINT "SubscriptionItem_tenantId_slotId_fkey" FOREIGN KEY ("tenantId", "slotId") REFERENCES "ServiceSlot"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Schedule" ADD CONSTRAINT "Schedule_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Schedule" ADD CONSTRAINT "Schedule_tenantId_itemId_fkey" FOREIGN KEY ("tenantId", "itemId") REFERENCES "SubscriptionItem"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_tenantId_subscriptionId_fkey" FOREIGN KEY ("tenantId", "subscriptionId") REFERENCES "Subscription"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_tenantId_slotId_fkey" FOREIGN KEY ("tenantId", "slotId") REFERENCES "ServiceSlot"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Occurrence" ADD CONSTRAINT "Occurrence_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Occurrence" ADD CONSTRAINT "Occurrence_tenantId_subscriptionId_itemId_fkey" FOREIGN KEY ("tenantId", "subscriptionId", "itemId") REFERENCES "SubscriptionItem"("tenantId", "subscriptionId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "QuantityRequest" ADD CONSTRAINT "QuantityRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "QuantityRequest" ADD CONSTRAINT "QuantityRequest_tenantId_occurrenceId_fkey" FOREIGN KEY ("tenantId", "occurrenceId") REFERENCES "Occurrence"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Route" ADD CONSTRAINT "Route_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Route" ADD CONSTRAINT "Route_tenantId_assignedToId_fkey" FOREIGN KEY ("tenantId", "assignedToId") REFERENCES "Membership"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "RouteStop" ADD CONSTRAINT "RouteStop_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "RouteStop" ADD CONSTRAINT "RouteStop_tenantId_routeId_fkey" FOREIGN KEY ("tenantId", "routeId") REFERENCES "Route"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "RouteStop" ADD CONSTRAINT "RouteStop_tenantId_customerId_fkey" FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_tenantId_subscriptionId_serviceDate_occurrenceId_fkey" FOREIGN KEY ("tenantId", "subscriptionId", "serviceDate", "occurrenceId") REFERENCES "Occurrence"("tenantId", "subscriptionId", "serviceDate", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_tenantId_staffId_fkey" FOREIGN KEY ("tenantId", "staffId") REFERENCES "Membership"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_tenantId_stopId_fkey" FOREIGN KEY ("tenantId", "stopId") REFERENCES "RouteStop"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Menu" ADD CONSTRAINT "Menu_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Menu" ADD CONSTRAINT "Menu_tenantId_slotId_fkey" FOREIGN KEY ("tenantId", "slotId") REFERENCES "ServiceSlot"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_tenantId_menuId_fkey" FOREIGN KEY ("tenantId", "menuId") REFERENCES "Menu"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_tenantId_occurrenceId_fkey" FOREIGN KEY ("tenantId", "occurrenceId") REFERENCES "Occurrence"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_tenantId_customerId_liveFrom_fkey" FOREIGN KEY ("tenantId", "customerId", "liveFrom") REFERENCES "Customer"("tenantId", "id", "liveFrom") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_tenantId_customerId_liveFrom_fkey" FOREIGN KEY ("tenantId", "customerId", "liveFrom") REFERENCES "Customer"("tenantId", "id", "liveFrom") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_tenantId_customerId_subscriptionId_fkey" FOREIGN KEY ("tenantId", "customerId", "subscriptionId") REFERENCES "Subscription"("tenantId", "customerId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_tenantId_subscriptionId_serviceDate_deliveryId_fkey" FOREIGN KEY ("tenantId", "subscriptionId", "serviceDate", "deliveryId") REFERENCES "Delivery"("tenantId", "subscriptionId", "serviceDate", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_tenantId_customerId_invoiceId_fkey" FOREIGN KEY ("tenantId", "customerId", "invoiceId") REFERENCES "Invoice"("tenantId", "customerId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tenantId_customerId_liveFrom_fkey" FOREIGN KEY ("tenantId", "customerId", "liveFrom") REFERENCES "Customer"("tenantId", "id", "liveFrom") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_tenantId_customerId_paymentId_fkey" FOREIGN KEY ("tenantId", "customerId", "paymentId") REFERENCES "Payment"("tenantId", "customerId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_tenantId_customerId_invoiceId_fkey" FOREIGN KEY ("tenantId", "customerId", "invoiceId") REFERENCES "Invoice"("tenantId", "customerId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_tenantId_paymentId_fkey" FOREIGN KEY ("tenantId", "paymentId") REFERENCES "Payment"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_tenantId_customerId_fkey" FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TicketMessage" ADD CONSTRAINT "TicketMessage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TicketMessage" ADD CONSTRAINT "TicketMessage_tenantId_ticketId_fkey" FOREIGN KEY ("tenantId", "ticketId") REFERENCES "Ticket"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TicketMessage" ADD CONSTRAINT "TicketMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "UserDevice" ADD CONSTRAINT "UserDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TenantSubscription" ADD CONSTRAINT "TenantSubscription_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TenantSubscription" ADD CONSTRAINT "TenantSubscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SaasPlan"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SaasInvoice" ADD CONSTRAINT "SaasInvoice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SaasInvoice" ADD CONSTRAINT "SaasInvoice_tenantId_subscriptionId_fkey" FOREIGN KEY ("tenantId", "subscriptionId") REFERENCES "TenantSubscription"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SaasPayment" ADD CONSTRAINT "SaasPayment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SaasPayment" ADD CONSTRAINT "SaasPayment_tenantId_invoiceId_fkey" FOREIGN KEY ("tenantId", "invoiceId") REFERENCES "SaasInvoice"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SubscriptionEvent" ADD CONSTRAINT "SubscriptionEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SubscriptionEvent" ADD CONSTRAINT "SubscriptionEvent_tenantId_subscriptionId_fkey" FOREIGN KEY ("tenantId", "subscriptionId") REFERENCES "Subscription"("tenantId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SubscriptionEvent" ADD CONSTRAINT "SubscriptionEvent_tenantId_subscriptionId_occurrenceId_fkey" FOREIGN KEY ("tenantId", "subscriptionId", "occurrenceId") REFERENCES "Occurrence"("tenantId", "subscriptionId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "HistoricalDelivery" ADD CONSTRAINT "HistoricalDelivery_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "HistoricalDelivery" ADD CONSTRAINT "HistoricalDelivery_tenantId_openingId_liveFrom_fkey" FOREIGN KEY ("tenantId", "openingId", "liveFrom") REFERENCES "OpeningBalance"("tenantId", "id", "liveFrom") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

