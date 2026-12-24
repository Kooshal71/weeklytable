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


-- One discount per household: normalised delivery address (postcode plus
-- every house/flat number in the address lines, or the letters when there
-- are no numbers). Must match normalizeAddress() in src/lib/promo.ts.
ALTER TABLE "Order" ADD COLUMN "contactAddressKey" TEXT NOT NULL DEFAULT '';
UPDATE "Order" SET "contactAddressKey" =
  upper(regexp_replace("postcode", '\s+', '', 'g')) || '|' || COALESCE(
    (SELECT string_agg(m[1], '-' ORDER BY m[1] COLLATE "C")
       FROM regexp_matches(lower("addressLine1" || ' ' || coalesce("addressLine2", '')), '(\d+[a-z]?)\M', 'g') AS m),
    regexp_replace(lower("addressLine1" || ' ' || coalesce("addressLine2", '')), '[^a-z]', '', 'g')
  );
CREATE INDEX "Order_contactAddressKey_idx" ON "Order"("contactAddressKey");
