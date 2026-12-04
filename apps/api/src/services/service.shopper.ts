// Reviews and the wishlist.
import type { ReviewBody } from "../dtos/dto.shopper.js";
import { AppError, NotFoundError } from "../errors/error.app.js";
import * as adminRepo from "../repos/repo.admin.js";
import * as shopperRepo from "../repos/repo.shopper.js";

const WISHLIST_MAX = 100;

async function productId(number: number): Promise<string> {
  const product = await shopperRepo.findProduct(number);
  if (!product) throw new NotFoundError("No such product.");
  return product.id;
}

export async function reviews(number: number) {
  const id = await productId(number);
  const [rows, rating] = await Promise.all([shopperRepo.approvedReviews(id), shopperRepo.ratingOf(id)]);
  return {
    average: rating._avg.rating === null ? null : Math.round(rating._avg.rating * 10) / 10,
    count: rating._count,
    // only the first name of the writer is shown
    reviews: rows.map((r) => ({ id: r.id, rating: r.rating, body: r.body, author: r.app_user.name.split(" ")[0]!, at: r.created_at.toISOString() })),
  };
}

export async function addReview(userId: string, number: number, body: ReviewBody): Promise<void> {
  const id = await productId(number);
  if (!(await shopperRepo.hasReceived(userId, id))) throw new AppError(403, "NOT_A_BUYER", "You can review a product after it has been delivered to you.");
  try {
    await shopperRepo.createReview(id, userId, body.rating, body.body);
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") throw new AppError(409, "ALREADY_REVIEWED", "You have already reviewed this product.");
    throw error;
  }
}

export async function pending() {
  return (await shopperRepo.pendingReviews()).map((r) => ({ id: r.id, rating: r.rating, body: r.body, author: r.app_user.name, product: r.product.name, productNumber: Number(r.product.number) }));
}

// A rejected review is removed, so the buyer may write a new one.
export async function moderate(id: string, approve: boolean, staffId: string): Promise<void> {
  if (!(await shopperRepo.findReview(id))) throw new NotFoundError("There is no such review.");
  await adminRepo.transaction(async (tx) => {
    if (approve) await tx.review.update({ where: { id }, data: { approved: true } });
    else await tx.review.delete({ where: { id } });
    await adminRepo.audit(tx, staffId, approve ? "review.approve" : "review.reject", "review", id);
  });
}

export async function wishlist(userId: string) {
  return {
    items: (await shopperRepo.wishlist(userId)).map(({ variant }) => ({
      sku: variant.sku,
      color: variant.color_name,
      name: variant.product.name,
      productNumber: Number(variant.product.number),
      slug: variant.product.slug,
      priceMinor: Number(variant.price_minor),
      currency: variant.currency,
    })),
  };
}

export async function addWish(userId: string, sku: string) {
  const variant = await shopperRepo.findVariant(sku);
  if (!variant) throw new NotFoundError("No such product.");
  if ((await shopperRepo.wishlistCount(userId)) >= WISHLIST_MAX) throw new AppError(409, "WISHLIST_FULL", "The wishlist is full.");
  await shopperRepo.addWish(userId, variant.id);
  return wishlist(userId);
}

export async function removeWish(userId: string, sku: string) {
  await shopperRepo.removeWish(userId, sku);
  return wishlist(userId);
}
