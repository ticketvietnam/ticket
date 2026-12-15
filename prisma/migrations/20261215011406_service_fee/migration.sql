-- AlterTable
ALTER TABLE "FlightOrder" ADD COLUMN     "feeRule" JSONB,
ADD COLUMN     "netAmount" INTEGER,
ADD COLUMN     "serviceFee" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ServiceFeeRule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "airline" TEXT,
    "scope" TEXT NOT NULL DEFAULT 'ALL',
    "adt" INTEGER NOT NULL,
    "chd" INTEGER NOT NULL,
    "inf" INTEGER NOT NULL,
    "validFrom" TIMESTAMP(3),
    "validTo" TIMESTAMP(3),
    "priority" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceFeeRule_pkey" PRIMARY KEY ("id")
);

-- Đơn cũ bán đúng giá nhập: phí 0.
UPDATE "FlightOrder" SET "netAmount" = "totalAmount" WHERE "netAmount" IS NULL;
