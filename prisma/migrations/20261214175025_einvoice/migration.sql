-- CreateTable
CREATE TABLE "EInvoice" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "buyerType" TEXT NOT NULL DEFAULT 'PERSONAL',
    "buyerName" TEXT NOT NULL,
    "buyerTaxCode" TEXT,
    "buyerAddress" TEXT,
    "buyerEmail" TEXT NOT NULL,
    "buyerIdNumber" TEXT,
    "lines" JSONB NOT NULL,
    "totalAmount" INTEGER NOT NULL,
    "provider" TEXT,
    "providerInvoiceNo" TEXT,
    "lookupCode" TEXT,
    "lookupUrl" TEXT,
    "needsAdjustment" BOOLEAN NOT NULL DEFAULT false,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "issuedAt" TIMESTAMP(3),

    CONSTRAINT "EInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EInvoice_orderId_key" ON "EInvoice"("orderId");

-- CreateIndex
CREATE INDEX "EInvoice_status_createdAt_idx" ON "EInvoice"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "EInvoice" ADD CONSTRAINT "EInvoice_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "FlightOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
