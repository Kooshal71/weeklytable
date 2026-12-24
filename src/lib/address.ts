// Standard UK postcode format (not a real-postcode lookup — just shape
// validation, same spirit as the email/time regexes elsewhere).
export const UK_POSTCODE_RE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

// Postcode districts we deliver to. A postcode matches on its whole
// outward code (the part before the space), so SS1 2AB is in but SS11 2AB
// (Wickford) and SS8 (Canvey Island) are not.
export const DELIVERY_POSTCODE_DISTRICTS = ["SS0", "SS1", "SS2", "SS3", "SS4", "SS5", "SS6", "SS7", "SS9"] as const;

export const DELIVERY_AREA_TEXT = "postcodes SS0 to SS7 and SS9";

/** "ss1 2ab" -> "SS1". Assumes the postcode already passed UK_POSTCODE_RE. */
export function postcodeDistrict(postcode: string): string {
  const compact = postcode.replace(/\s+/g, "").toUpperCase();
  return compact.slice(0, -3);
}

export function isDeliverablePostcode(postcode: string): boolean {
  return (DELIVERY_POSTCODE_DISTRICTS as readonly string[]).includes(postcodeDistrict(postcode));
}

export function outsideDeliveryAreaMessage(postcode: string): string {
  return `Sorry, we don't deliver to ${postcodeDistrict(postcode)} yet. We deliver to ${DELIVERY_AREA_TEXT}.`;
}

export type AddressParts = {
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  postcode: string;
};

// Single source of truth for how the four stored fields render as one
// line — every display context (confirmation page, admin pages, email)
// calls this instead of re-joining the parts itself.
export function formatDeliveryAddress({
  addressLine1,
  addressLine2,
  city,
  postcode,
}: AddressParts): string {
  return [addressLine1, addressLine2, city, postcode].filter(Boolean).join(", ");
}
