import { z } from 'zod';

const text = (max: number) => z.string().trim().min(1).max(max);

export const listingDetailsSchema = z.object({
  title: text(120),
  description: text(5000),
  price: z.number().finite().nonnegative(),
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/, 'Currency must be a 3-letter code').transform((value) => value.toUpperCase()),
  categoryId: text(100).transform((value) => value.toLowerCase().replace(/\s+/g, '-')),
  subcategoryId: z.string().trim().max(100).optional(),
  condition: z.enum(['NEW', 'LIKE_NEW', 'GOOD', 'FAIR', 'FOR_PARTS']),
  deliveryMethod: z.enum(['PICKUP', 'SHIPPING', 'BOTH']).optional(),
  location: text(200),
  city: text(100),
  country: text(100),
});

export const listingInputSchema = listingDetailsSchema.extend({
  images: z.array(z.string().url().max(2048)).min(1, 'Add at least one image').max(12, 'Add no more than 12 images'),
  coverImage: z.string().url().max(2048).optional(),
});

export const reviewInputSchema = z.object({
  sellerId: text(100),
  listingId: z.string().trim().max(100).optional(),
  rating: z.number().int().min(1, 'Choose a rating from 1 to 5').max(5, 'Choose a rating from 1 to 5'),
  comment: z.string().trim().max(1000).default(''),
});

export const reportReasons = ['SCAM', 'PROHIBITED_ITEM', 'MISLEADING', 'WRONG_CATEGORY', 'DUPLICATE', 'OFFENSIVE', 'OTHER'] as const;

export type ValidatedListingInput = z.infer<typeof listingInputSchema>;
