/**
 * Listing import from a spreadsheet saved as CSV. Column names are a fixed format (in English, like
 * a file format), listed in the template sellers download. Photos are links to images already
 * online (https); each row becomes one listing through the same API as the listing form.
 */
import { listingInputSchema } from '../validation';
import { MAX_OPTION_VALUES } from '../inventory';
import { CONDITIONS, DELIVERY_METHODS, type Category } from '../site-client';
import { t, translateKey } from '../i18n';
import type { ListingInput } from '../types';

export const MAX_IMPORT_ROWS = 200;

export const CSV_COLUMNS = [
  'title', 'description', 'price', 'category', 'subcategory', 'condition', 'delivery', 'shippingFee', 'quantity',
  'area', 'city', 'country', 'images', 'optionName', 'optionValues',
] as const;
type Column = typeof CSV_COLUMNS[number];

const EXAMPLE: Record<Column, string> = {
  title: 'Road bike, 54 cm', description: 'Lightly used, serviced last month.', price: '350', category: 'sports', subcategory: '',
  condition: 'GOOD', delivery: 'BOTH', shippingFee: '25', quantity: '1', area: 'Downtown', city: 'Lisbon', country: 'Portugal',
  images: 'https://example.com/bike-1.jpg | https://example.com/bike-2.jpg', optionName: '', optionValues: '',
};

const quote = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/** A template with the columns and one example row. */
export function templateCsv(): string {
  return `${CSV_COLUMNS.join(',')}\r\n${CSV_COLUMNS.map((column) => quote(EXAMPLE[column])).join(',')}\r\n`;
}

/** Rows of a CSV file. Handles quoted values, and files saved with ";" or tabs instead of commas. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^﻿/, '');
  const firstLine = source.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = [',', ';', '\t'].map((mark) => ({ mark, count: firstLine.split(mark).length })).sort((a, b) => b.count - a.count)[0].mark;
  const rows: string[][] = [];
  let row: string[] = [], value = '', quoted = false;
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') { value += '"'; index++; }
      else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"' && !value) quoted = true;
    else if (char === delimiter) { row.push(value); value = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index++;
      row.push(value); value = '';
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
    } else value += char;
  }
  row.push(value);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

export interface ImportRow { line: number; title: string; input: (ListingInput & { options?: ListingInput['options'] }) | null; error: string }

const simplify = (value: string) => value.trim().toLowerCase().replace(/[\s_-]+/g, '');
const enumValue = <T extends string>(value: string, allowed: readonly T[], fallback: T): T | null => {
  const wanted = value.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (!wanted) return fallback;
  return allowed.find((entry) => entry === wanted) ?? null;
};
/** "12.50", "12,50" or "1,250.00": a number, or NaN. */
const amount = (value: string): number => {
  const text = value.trim().replace(/[^\d.,-]/g, '');
  if (!text) return Number.NaN;
  const normalized = text.includes('.') ? text.replace(/,/g, '') : text.replace(',', '.');
  return Number(normalized);
};
const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Plain text as the rich-text description the listing form saves: one paragraph per line. */
const paragraphs = (value: string) => value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => `<p>${escape(line)}</p>`).join('');

function findCategory(value: string, categories: Category[], parent?: string): string {
  const wanted = simplify(value);
  if (!wanted) return '';
  const match = categories.find((category) => (parent === undefined ? !category.parentSlug : category.parentSlug === parent) && (simplify(category.slug) === wanted || simplify(category.title) === wanted));
  return match?.slug ?? '';
}

/** Turns the file's rows into listings to create, each checked like the listing form checks it. */
export function rowsToListings(rows: string[][], categories: Category[]): ImportRow[] {
  const [header = [], ...body] = rows;
  const columns = new Map<Column, number>();
  header.forEach((name, index) => {
    const column = CSV_COLUMNS.find((entry) => simplify(entry) === simplify(name));
    if (column && !columns.has(column)) columns.set(column, index);
  });
  if (!columns.has('title') || !columns.has('price')) return [{ line: 1, title: '', input: null, error: t('import.missingColumns') }];
  return body.slice(0, MAX_IMPORT_ROWS).map((cells, index): ImportRow => {
    const cell = (column: Column) => (columns.has(column) ? String(cells[columns.get(column) ?? -1] ?? '').trim() : '');
    const line = index + 2, title = cell('title');
    const fail = (message: string): ImportRow => ({ line, title, input: null, error: message });
    const condition = enumValue(cell('condition'), CONDITIONS, 'GOOD');
    if (!condition) return fail(t('import.badValue', { column: 'condition' }));
    const delivery = enumValue(cell('delivery'), DELIVERY_METHODS, 'PICKUP');
    if (!delivery) return fail(t('import.badValue', { column: 'delivery' }));
    const categoryId = findCategory(cell('category'), categories);
    if (!categoryId) return fail(t('import.unknownCategory', { category: cell('category') }));
    const subcategoryId = cell('subcategory') ? findCategory(cell('subcategory'), categories, categoryId) : '';
    if (cell('subcategory') && !subcategoryId) return fail(t('import.unknownCategory', { category: cell('subcategory') }));
    const images = cell('images').split(/[\s|]+/).map((url) => url.trim()).filter(Boolean);
    if (images.some((url) => !/^https:\/\//i.test(url))) return fail(t('import.imageLinks'));
    let options: ListingInput['options'] = null;
    if (cell('optionName') || cell('optionValues')) {
      const values = cell('optionValues').split('|').map((entry) => entry.trim()).filter(Boolean).map((entry) => {
        const [label = '', stock = '0'] = entry.split(':');
        return { label: label.trim(), stock: Number(stock.trim()) };
      });
      if (values.length > MAX_OPTION_VALUES) return fail(t('validation.optionTooMany'));
      options = { name: cell('optionName'), values };
    }
    const city = cell('city'), area = cell('area');
    const quantity = cell('quantity') ? Number(cell('quantity')) : 1;
    const input = {
      title, description: paragraphs(cell('description')), price: amount(cell('price')), categoryId, subcategoryId, condition,
      deliveryMethod: delivery, shippingFee: delivery === 'PICKUP' ? 0 : (cell('shippingFee') ? amount(cell('shippingFee')) : 0),
      stockQuantity: options ? options.values.reduce((total, value) => total + (Number.isFinite(value.stock) ? value.stock : 0), 0) : quantity,
      location: area ? `${area}, ${city}` : city, city, country: cell('country'), images, coverImage: images[0], options,
    };
    const parsed = listingInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return fail(t('import.fieldError', { field: String(issue?.path[0] ?? ''), message: issue?.message ? translateKey(issue.message) : t('sell.checkDetails') }));
    }
    return { line, title, input: parsed.data as ImportRow['input'], error: '' };
  });
}
