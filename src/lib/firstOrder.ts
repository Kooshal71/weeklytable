// Who can have the first-order discount (server only). It's one per
// household: the delivery address and the phone number must both be new to
// us, and the phone must look like a real UK mobile. There's no texted
// code, by choice: the address limit does the real work, and the number
// check costs nothing.

import "server-only";

import { prisma } from "@/lib/prisma";

/** True for a normalizePhone() key that is a real-looking UK mobile:
 * 07 + 9 digits in the ranges Ofcom gives to mobiles (071-075, 077-079 and
 * 07624), and not in Ofcom's 07700 900000-900999 block, which is set
 * aside for TV and films and never belongs to a real person. */
export function isUkMobileKey(phoneKey: string): boolean {
  if (!/^07\d{9}$/.test(phoneKey)) return false;
  if (/^07700900\d{3}$/.test(phoneKey)) return false;
  if (/^0(7[1-57-9])/.test(phoneKey)) return true;
  return phoneKey.startsWith("07624");
}

/** True once this number is on an order that went through: paid or
 * fulfilled, or a cash order that hasn't been cancelled (cash stays
 * pending_payment until it's collected). Abandoned card checkouts don't
 * count, so they don't use up the first-order discount. */
export async function phoneHasOrdered(phoneKey: string): Promise<boolean> {
  return hasLiveOrder({ contactPhoneKey: phoneKey });
}

/** Same rule for a delivery address (normalizeAddress() form). */
export async function addressHasOrdered(addressKey: string): Promise<boolean> {
  return hasLiveOrder({ contactAddressKey: addressKey });
}

async function hasLiveOrder(
  match: { contactPhoneKey: string } | { contactAddressKey: string },
): Promise<boolean> {
  const previous = await prisma.order.findFirst({
    where: {
      ...match,
      OR: [
        { status: { in: ["paid", "fulfilled"] } },
        { paymentMethod: "cash", status: "pending_payment" },
      ],
    },
    select: { id: true },
  });
  return previous !== null;
}
