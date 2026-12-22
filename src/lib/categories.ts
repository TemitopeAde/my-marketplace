
/** A category; subcategories carry the slug of their parent in `parentSlug`. */
export interface Category { slug: string; title: string; icon: string; sortOrder: number; parentSlug?: string }

/** Returns the category name entered by the marketplace administrator. */
export function categoryTitle(category: { slug: string; title?: string | null }): string {
  return category.title ?? '';
}

export const topLevelCategories = <T extends { parentSlug?: string | null }>(categories: T[]) => categories.filter((category) => !category.parentSlug);
export const subcategoriesOf = <T extends { parentSlug?: string | null }>(categories: T[], parentSlug: string | undefined) =>
  parentSlug ? categories.filter((category) => category.parentSlug === parentSlug) : [];
