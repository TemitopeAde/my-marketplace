import { z } from 'zod';
import { richTextToPlain, sanitizeRichText } from './rich-text';
import { MAX_OPTION_TEXT, MAX_OPTION_VALUES, MAX_STOCK_QUANTITY } from './inventory';

/** Messages are i18n keys (see catalog/en/site.ts): the widgets and dashboard translate them, the API returns them. */
const text = (max: number) => z.string().trim().min(1, 'validation.required').max(max, 'validation.tooLong');

const stock = z.number({ error: 'validation.stockQuantity' }).int('validation.stockQuantity').min(0, 'validation.stockQuantity').max(MAX_STOCK_QUANTITY, 'validation.stockQuantity');

/** One choice buyers make (e.g. Size: S, M, L), each value with its own stock. */
export const listingOptionsSchema = z.object({
  name: z.string().trim().min(1, 'validation.optionName').max(MAX_OPTION_TEXT, 'validation.tooLong'),
  values: z.array(z.object({
    label: z.string().trim().min(1, 'validation.optionValue').max(MAX_OPTION_TEXT, 'validation.tooLong'),
    stock,
  })).min(2, 'validation.optionValues').max(MAX_OPTION_VALUES, 'validation.optionTooMany'),
}).refine((options) => new Set(options.values.map((value) => value.label.toLowerCase())).size === options.values.length, 'validation.optionDuplicate');

export const listingDetailsSchema = z.object({
  title: z.string().trim().min(1, 'validation.titleRequired').max(120, 'validation.titleTooLong'),
  /** Rich-text HTML from the description editor; sanitized here, limits apply to the visible text. */
  description: z.string().max(30000, 'validation.descriptionTooLong').transform(sanitizeRichText)
    .refine((html) => richTextToPlain(html).length > 0, 'validation.descriptionRequired')
    .refine((html) => richTextToPlain(html).length <= 5000, 'validation.descriptionTooLong'),
  price: z.number({ error: 'validation.price' }).finite('validation.price').nonnegative('validation.price'),
  /** Set by the server from the marketplace currency (the site currency unless the admin chose another). */
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/, 'validation.currency').transform((value) => value.toUpperCase()).optional().or(z.literal('').transform(() => undefined)),
  categoryId: z.string().trim().min(1, 'validation.categoryRequired').max(100, 'validation.tooLong').transform((value) => value.toLowerCase().replace(/\s+/g, '-')),
  subcategoryId: z.string().trim().max(100).optional(),
  condition: z.enum(['NEW', 'LIKE_NEW', 'GOOD', 'FAIR', 'FOR_PARTS'], { error: 'validation.chooseOption' }),
  deliveryMethod: z.enum(['PICKUP', 'SHIPPING', 'BOTH'], { error: 'validation.chooseOption' }).optional(),
  /** What the seller charges to ship, in the listing's currency; only used when the item can be shipped. */
  shippingFee: z.number({ error: 'validation.shippingFee' }).finite('validation.shippingFee').nonnegative('validation.shippingFee').optional().nullable(),
  stockQuantity: stock.optional(),
  /** With options, `stockQuantity` is the sum of the values' stock. */
  options: listingOptionsSchema.nullable().optional(),
  location: text(200),
  city: text(100),
  state: z.string().trim().max(100, 'validation.tooLong').optional().default(''),
  country: text(100),
});

export const listingInputSchema = listingDetailsSchema.extend({
  images: z.array(z.string().url('validation.imageUrl').max(2048)).min(1, 'validation.imagesRequired').max(12, 'validation.imagesTooMany'),
  coverImage: z.string().url().max(2048).optional(),
});

export const reviewInputSchema = z.object({
  sellerId: text(100),
  listingId: z.string().trim().max(100).optional(),
  rating: z.number({ error: 'validation.rating' }).int('validation.rating').min(1, 'validation.rating').max(5, 'validation.rating'),
  comment: z.string().trim().max(1000).default(''),
});

export const reportReasons = ['SCAM', 'PROHIBITED_ITEM', 'MISLEADING', 'WRONG_CATEGORY', 'DUPLICATE', 'OFFENSIVE', 'OTHER'] as const;

export type ValidatedListingInput = z.infer<typeof listingInputSchema>;
