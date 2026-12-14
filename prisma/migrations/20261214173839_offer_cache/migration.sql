-- CreateTable
CREATE TABLE "FlightOfferCache" (
    "id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FlightOfferCache_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FlightOfferCache_expiresAt_idx" ON "FlightOfferCache"("expiresAt");
