// Reviews and wishlists.
import { db } from "./repo.client.js";

export const findProduct = (number: number) => db.product.findFirst({ where: { number, status: "PUBLISHED" }, select: { id: true } });

export const approvedReviews = (productId: string) =>
  db.review.findMany({ where: { product_id: productId, approved: true }, orderBy: { created_at: "desc" }, take: 50, include: { app_user: { select: { name: true } } } });
export const ratingOf = (productId: string) => db.review.aggregate({ where: { product_id: productId, approved: true }, _avg: { rating: true }, _count: true });

// Only somebody who received the product may review it.
export const hasReceived = async (userId: string, productId: string) =>
  (await db.order_item.count({
    where: { variant: { product_id: productId }, customer_order: { user_id: userId }, shipment_item: { some: { shipment: { delivered_at: { not: null } } } } },
  })) > 0;

export const createReview = (productId: string, userId: string, rating: number, body: string) =>
  db.review.create({ data: { product_id: productId, user_id: userId, rating, body } });

export const pendingReviews = () =>
  db.review.findMany({ where: { approved: false }, orderBy: { created_at: "asc" }, take: 100, include: { product: { select: { name: true, number: true } }, app_user: { select: { name: true } } } });
export const findReview = (id: string) => db.review.findUnique({ where: { id } });

export const wishlist = (userId: string) =>
  db.wishlist_item.findMany({ where: { user_id: userId, variant: { active: true, product: { status: "PUBLISHED" } } }, orderBy: { added_at: "desc" }, include: { variant: { include: { product: true } } } });
export const findVariant = (sku: string) => db.variant.findFirst({ where: { sku, active: true, product: { status: "PUBLISHED" } }, select: { id: true } });
export const wishlistCount = (userId: string) => db.wishlist_item.count({ where: { user_id: userId } });
export const addWish = (userId: string, variantId: string) => db.wishlist_item.createMany({ data: [{ user_id: userId, variant_id: variantId }], skipDuplicates: true });
export const removeWish = (userId: string, sku: string) => db.wishlist_item.deleteMany({ where: { user_id: userId, variant: { sku } } });
