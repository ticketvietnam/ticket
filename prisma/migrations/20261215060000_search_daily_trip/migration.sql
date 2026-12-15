-- Lượt tìm khứ hồi và số khách, cho số liệu góc tìm kiếm.
ALTER TABLE "SearchDaily" ADD COLUMN "roundTrip" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SearchDaily" ADD COLUMN "pax" INTEGER NOT NULL DEFAULT 0;
