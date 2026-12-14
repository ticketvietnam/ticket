-- CreateTable
CREATE TABLE "FeatureFlag" (
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeatureFlag_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "TripotaCallLog" (
    "id" TEXT NOT NULL,
    "command" TEXT NOT NULL,
    "bookingCode" TEXT,
    "ok" BOOLEAN NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripotaCallLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TripotaCallLog_createdAt_idx" ON "TripotaCallLog"("createdAt");

-- CreateIndex
CREATE INDEX "TripotaCallLog_bookingCode_idx" ON "TripotaCallLog"("bookingCode");
