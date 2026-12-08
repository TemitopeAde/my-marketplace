export interface Category { slug: string; title: string; icon: string; sortOrder: number }

// Used when the categories collection is empty (initialData only seeds a brand-new collection).
export const defaultCategories: Category[] = [
  { slug: 'vehicles', title: 'Vehicles', icon: '🚗', sortOrder: 1 },
  { slug: 'property-rentals', title: 'Property rentals', icon: '🏠', sortOrder: 2 },
  { slug: 'electronics', title: 'Electronics', icon: '💻', sortOrder: 3 },
  { slug: 'furniture', title: 'Furniture', icon: '🛋️', sortOrder: 4 },
  { slug: 'home-garden', title: 'Home & garden', icon: '🪴', sortOrder: 5 },
  { slug: 'fashion', title: 'Clothing & shoes', icon: '👟', sortOrder: 6 },
  { slug: 'accessories', title: 'Accessories', icon: '⌚', sortOrder: 7 },
  { slug: 'family', title: 'Family & baby', icon: '🧸', sortOrder: 8 },
  { slug: 'hobbies', title: 'Hobbies', icon: '🎨', sortOrder: 9 },
  { slug: 'sports', title: 'Sports & outdoors', icon: '⚽', sortOrder: 10 },
  { slug: 'musical-instruments', title: 'Musical instruments', icon: '🎸', sortOrder: 11 },
  { slug: 'pet-supplies', title: 'Pet supplies', icon: '🐾', sortOrder: 12 },
  { slug: 'food-drink', title: 'Food & drink', icon: '☕', sortOrder: 13 },
  { slug: 'other', title: 'Other', icon: '📦', sortOrder: 99 },
];
