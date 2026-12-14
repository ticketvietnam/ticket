-- CreateTable
CREATE TABLE "SearchDaily" (
    "day" DATE NOT NULL,
    "route" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "found" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SearchDaily_pkey" PRIMARY KEY ("day","route")
);

-- CreateIndex
CREATE INDEX "SearchDaily_day_idx" ON "SearchDaily"("day");
