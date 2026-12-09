import { isMessageKey, t } from './i18n';

/** A category; subcategories carry the slug of their parent in `parentSlug`. */
export interface Category { slug: string; title: string; icon: string; sortOrder: number; parentSlug?: string }

type Tree = { slug: string; title: string; icon: string; children?: string[] }[];

const TREE: Tree = [
  { slug: 'home-garden', title: 'Home & garden', icon: '🪴', children: ['Furniture', 'Home decor', 'Kitchen & dining', 'Appliances', 'Bedding & bath', 'Lighting', 'Tools & DIY', 'Garden & outdoor'] },
  { slug: 'entertainment', title: 'Entertainment', icon: '🎬', children: ['Movies & TV', 'Music & vinyl', 'Books & magazines', 'Video games', 'Board games & puzzles', 'Tickets & events'] },
  { slug: 'clothing-accessories', title: 'Clothing & accessories', icon: '👗', children: ["Women's clothing", "Men's clothing", "Kids' clothing", 'Shoes', 'Bags & luggage', 'Jewelry & watches', 'Other accessories'] },
  { slug: 'family', title: 'Family', icon: '🧸', children: ['Baby gear', 'Toys', "Kids' furniture", 'Maternity', 'Health & beauty', 'Pet supplies'] },
  { slug: 'electronics', title: 'Electronics', icon: '💻', children: ['Phones', 'Computers & laptops', 'Tablets & e-readers', 'TV & audio', 'Cameras', 'Gaming consoles', 'Wearables', 'Parts & accessories'] },
  { slug: 'hobbies', title: 'Hobbies', icon: '🎨', children: ['Sports & fitness', 'Bicycles', 'Musical instruments', 'Arts & crafts', 'Collectibles', 'Outdoor & camping'] },
  { slug: 'classifieds', title: 'Classifieds', icon: '📰', children: ['Jobs', 'Services', 'Lessons & tutoring', 'Community', 'Lost & found', 'Wanted'] },
  { slug: 'vehicles', title: 'Vehicles', icon: '🚗' },
  { slug: 'property-rentals', title: 'Property rentals', icon: '🏠' },
  { slug: 'other', title: 'Other', icon: '📦' },
];

const childSlug = (parent: string, title: string) =>
  `${parent}-${title.toLowerCase().replace(/&/g, 'and').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;

/**
 * The built-in category tree, flattened: top-level categories, then each one's subcategories.
 * Subcategory slugs are prefixed with their parent's slug so they never collide with a top-level slug.
 * Seeds a new categories collection and is served when the collection is empty.
 */
export const defaultCategories: Category[] = TREE.flatMap((parent, index) => {
  const sortOrder = parent.slug === 'other' ? 99 : index + 1;
  return [
    { slug: parent.slug, title: parent.title, icon: parent.icon, sortOrder },
    ...(parent.children ?? []).map((title, childIndex) => ({ slug: childSlug(parent.slug, title), title, icon: '', sortOrder: childIndex + 1, parentSlug: parent.slug })),
  ];
});

const builtInTitles = new Map(defaultCategories.map((category) => [category.slug, category.title]));

/**
 * A category's name in the marketplace language. Built-in categories are stored with their
 * English names; one the admin renamed or created keeps the name they typed.
 */
export function categoryTitle(category: { slug: string; title?: string | null }): string {
  const title = category.title ?? '', key = `category.${category.slug}`;
  return (!title || builtInTitles.get(category.slug) === title) && isMessageKey(key) ? t(key) : title;
}

export const topLevelCategories = <T extends { parentSlug?: string | null }>(categories: T[]) => categories.filter((category) => !category.parentSlug);
export const subcategoriesOf = <T extends { parentSlug?: string | null }>(categories: T[], parentSlug: string | undefined) =>
  parentSlug ? categories.filter((category) => category.parentSlug === parentSlug) : [];
