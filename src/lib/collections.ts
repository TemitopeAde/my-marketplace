/** Fully scoped IDs of the app's data collections. Safe to import from browser and server code. */
export const COLLECTIONS = {
  listings: '@admin14744/my-marketplace/listings', categories: '@admin14744/my-marketplace/categories',
  profiles: '@admin14744/my-marketplace/seller-profiles', favorites: '@admin14744/my-marketplace/favorites',
  conversations: '@admin14744/my-marketplace/conversations', messages: '@admin14744/my-marketplace/messages',
  reports: '@admin14744/my-marketplace/reports', settings: '@admin14744/my-marketplace/marketplace-settings',
  translations: '@admin14744/my-marketplace/translations', reviews: '@admin14744/my-marketplace/reviews',
  auditLog: '@admin14744/my-marketplace/audit-log', notifications: '@admin14744/my-marketplace/notifications',
  listingStatsDaily: '@admin14744/my-marketplace/listing-stats-daily',
  vendorApplications: '@admin14744/my-marketplace/vendor-applications',
  paymentSettings: '@admin14744/my-marketplace/payment-settings',
  stripeAccounts: '@admin14744/my-marketplace/stripe-accounts',
  cartItems: '@admin14744/my-marketplace/cart-items',
  orders: '@admin14744/my-marketplace/orders',
  offers: '@admin14744/my-marketplace/offers',
  savedSearches: '@admin14744/my-marketplace/saved-searches',
  promotions: '@admin14744/my-marketplace/promotions',
  discountCodes: '@admin14744/my-marketplace/discount-codes',
} as const;
