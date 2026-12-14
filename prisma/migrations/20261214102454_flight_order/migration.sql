-- CreateTable
CREATE TABLE "FlightOrder" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "system" TEXT NOT NULL,
    "bookingCode" TEXT,
    "holdExpiresAt" TIMESTAMP(3),
    "totalAmount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "itinerary" JSONB NOT NULL,
    "contactName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "passengers" JSONB NOT NULL,
    "isInternal" BOOLEAN NOT NULL DEFAULT false,
    "accessHash" TEXT NOT NULL,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FlightOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FlightOrder_code_key" ON "FlightOrder"("code");

-- CreateIndex
CREATE INDEX "FlightOrder_status_holdExpiresAt_idx" ON "FlightOrder"("status", "holdExpiresAt");

-- CreateIndex
CREATE INDEX "FlightOrder_createdAt_idx" ON "FlightOrder"("createdAt");
