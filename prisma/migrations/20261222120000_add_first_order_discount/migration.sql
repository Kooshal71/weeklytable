-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "contactPhoneKey" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "discountGbp" INTEGER NOT NULL DEFAULT 0;

-- Backfill contactPhoneKey for existing orders. Mirrors normalizePhone in
-- src/lib/promo.ts: digits only, "0044…" -> "44…", then "44…" (12+ digits)
-- -> national "0…".
UPDATE "Order" SET "contactPhoneKey" = regexp_replace("contactPhone", '\D', '', 'g');
UPDATE "Order" SET "contactPhoneKey" = substring("contactPhoneKey" from 3)
  WHERE "contactPhoneKey" LIKE '0044%';
UPDATE "Order" SET "contactPhoneKey" = '0' || regexp_replace(substring("contactPhoneKey" from 3), '^0+', '')
  WHERE "contactPhoneKey" LIKE '44%' AND length("contactPhoneKey") >= 12;

-- CreateIndex
CREATE INDEX "Order_contactPhoneKey_idx" ON "Order"("contactPhoneKey");
