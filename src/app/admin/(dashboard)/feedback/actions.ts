"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/dal";

const STATUSES = ["pending", "approved", "hidden"] as const;
type Status = (typeof STATUSES)[number];

export async function setFoodReviewStatus(reviewId: string, status: Status) {
  await requireRole(["owner"]);
  if (!(STATUSES as readonly string[]).includes(status)) throw new Error("Unknown status.");
  const review = await prisma.foodReview.findUniqueOrThrow({
    where: { id: reviewId },
    select: { consentToPublish: true, comment: true },
  });
  // Never publish without the customer's consent, or without words to show.
  if (status === "approved" && (!review.consentToPublish || !review.comment)) {
    throw new Error("Only reviews with a comment and the customer's consent can be shown.");
  }
  await prisma.foodReview.update({ where: { id: reviewId }, data: { status } });
  revalidatePath("/admin/feedback");
}

export async function deleteDishSuggestion(id: string) {
  await requireRole(["owner"]);
  await prisma.dishSuggestion.delete({ where: { id } });
  revalidatePath("/admin/feedback");
}
