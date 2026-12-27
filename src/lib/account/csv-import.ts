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
  title: 'Road bike, 54 cm', description: 'Lightly used, serviced last month.', price: '350', category: '', subcategory: '',
  condition: 'GOOD', delivery: 'BOTH', shippingFee: '25', quantity: '1', area: 'Downtown', city: 'Lisbon', country: 'Portugal',
  images: 'https://example.com/bike-1.jpg | https://example.com/bike-2.jpg', optionName: '', optionValues: '',
};

const quote = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/**
 * A template with the columns and one example row, in a category this marketplace has. It starts
 * with a byte order mark: without it, Excel misreads accents and non-Latin text.
 */
export function templateCsv(categories: Category[]): string {
  const parents = categories.filter((category) => !category.parentSlug);
  const category = parents.find((entry) => entry.slug === 'hobbies') ?? parents[0];
  const example = { ...EXAMPLE, category: category?.title ?? '' };
  return `\uFEFF${CSV_COLUMNS.join(',')}\r\n${CSV_COLUMNS.map((column) => quote(example[column])).join(',')}\r\n`;
}

/** What Excel's plain "CSV" format uses on a computer in each language; Western European otherwise. */
const LEGACY_ENCODINGS: Record<string, string> = {
  ru: 'windows-1251', tr: 'windows-1254', ar: 'windows-1256', ur: 'windows-1256', vi: 'windows-1258', ja: 'shift_jis', ko: 'euc-kr', zh: 'gbk',
};

/** The file's text. Files that aren't Unicode are read in the encoding usual for `locale`. */
export function decodeCsv(bytes: ArrayBuffer, locale: string): string {
  const [first, second] = new Uint8Array(bytes);
  if (first === 0xff && second === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (first === 0xfe && second === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* not Unicode */ }
  return new TextDecoder(LEGACY_ENCODINGS[locale] ?? 'windows-1252').decode(bytes);
}

/** What separates the file's cells: spreadsheets save ";" where the comma is the decimal mark. */
export function csvDelimiter(text: string): string {
  const header = text.split(/\r?\n|\r/).find((line) => line.trim()) ?? '';
  return [',', ';', '\t'].map((mark) => ({ mark, count: header.split(mark).length })).sort((a, b) => b.count - a.count)[0].mark;
}

/** Rows of a CSV file, blank ones included so that row numbers match the spreadsheet. Handles quoted values. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, ''), delimiter = csvDelimiter(source);
  const rows: string[][] = [];
  let row: string[] = [], value = '', quoted = false;
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') { value += '"'; index++; }
      else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"' && !value.trim()) { quoted = true; value = ''; }
    else if (char === delimiter) { row.push(value); value = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index++;
      row.push(value); value = '';
      rows.push(row);
      row = [];
    } else value += char;
  }
  row.push(value);
  rows.push(row);
  return rows;
}

export interface ImportRow { line: number; title: string; input: (ListingInput & { options?: ListingInput['options'] }) | null; error: string }

const simplify = (value: string) => value.trim().toLowerCase().replace(/[\s_-]+/g, '');
const enumValue = <T extends string>(value: string, allowed: readonly T[], fallback: T): T | null => {
  const wanted = value.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (!wanted) return fallback;
  return allowed.find((entry) => entry === wanted) ?? null;
};
/**
 * "12.50", "12,50", "1,250.00", "1.250,00" or "Rs. 500": a number, or NaN when it can't be told for
 * sure. `decimalComma` settles "1,250" and "1.250", which mean different amounts in different countries.
 */
const amount = (value: string, decimalComma: boolean): number => {
  // ".50" is 0.50, but the dot in "Rs.500" belongs to the currency.
  const source = value.replace(/(^|[^\p{L}\d.,])([.,]\d)/gu, (_match, before: string, rest: string) => `${before}0${rest}`);
  const numbers = source.match(/\d+(?:[.,]\d+|[\s'’]\d{3}(?!\d))*/g) ?? [];
  if (numbers.length !== 1 || /[-−]\s*[^\d\s]{0,3}\s*\d/.test(source)) return Number.NaN;
  const digits = numbers[0].replace(/[\s'’]/g, '');
  const marks = digits.match(/[.,]/g) ?? [], last = marks[marks.length - 1];
  if (!last) return Number(digits);
  const at = digits.lastIndexOf(last), mixed = new Set(marks).size > 1;
  const thousands = !mixed && (marks.length > 1 || (last === (decimalComma ? '.' : ',') && /^[1-9]\d{0,2}[.,]\d{3}$/.test(digits)));
  if (thousands) return Number(digits.replace(/[.,]/g, ''));
  return Number(`${digits.slice(0, at).replace(/[.,]/g, '')}.${digits.slice(at + 1)}`);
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

/** The file's column for each listing field that is named differently. */
const FIELD_COLUMNS: Record<string, Column> = {
  categoryId: 'category', subcategoryId: 'subcategory', deliveryMethod: 'delivery', stockQuantity: 'quantity', location: 'city', coverImage: 'images',
};
const issueColumn = (path: PropertyKey[]): string => {
  const field = String(path[0] ?? '');
  if (field === 'options') return path[1] === 'name' ? 'optionName' : 'optionValues';
  return FIELD_COLUMNS[field] ?? field;
};

/** "S:3|M:5" as option values. The stock follows the last colon; a missing one is reported, not taken as 0. */
const optionValues = (value: string) => value.split('|').map((entry) => entry.trim()).filter(Boolean).map((entry) => {
  const colon = entry.lastIndexOf(':'), stock = colon < 0 ? '' : entry.slice(colon + 1).trim();
  return { label: (colon < 0 ? entry : entry.slice(0, colon)).trim(), stock: stock ? Number(stock) : Number.NaN };
});

/**
 * Turns the file's rows into listings to create, each checked like the listing form checks it.
 * `decimalComma`: whether the file comes from a spreadsheet that writes 12,50 (see csvDelimiter).
 */
export function rowsToListings(rows: string[][], categories: Category[], decimalComma = false): ImportRow[] {
  const [header, ...body] = rows.map((cells, index) => ({ cells, line: index + 1 })).filter(({ cells }) => cells.some((cell) => cell.trim()));
  const columns = new Map<Column, number>();
  header?.cells.forEach((name, index) => {
    const column = CSV_COLUMNS.find((entry) => simplify(entry) === simplify(name));
    if (column && !columns.has(column)) columns.set(column, index);
  });
  if (!columns.has('title') || !columns.has('price') || !columns.has('category')) return [{ line: header?.line ?? 1, title: '', input: null, error: t('import.missingColumns') }];
  const cellOf = (cells: string[], column: Column) => (columns.has(column) ? String(cells[columns.get(column) ?? -1] ?? '').trim() : '');
  // The template's own example, left in the file, isn't something the seller has for sale.
  const listings = body.filter(({ cells }) => cellOf(cells, 'title') !== EXAMPLE.title || cellOf(cells, 'images') !== EXAMPLE.images);
  return listings.map(({ cells, line }, index): ImportRow => {
    const cell = (column: Column) => cellOf(cells, column);
    const title = cell('title');
    const fail = (message: string): ImportRow => ({ line, title, input: null, error: message });
    if (index >= MAX_IMPORT_ROWS) return fail(t('import.tooManyRows', { max: MAX_IMPORT_ROWS }));
    const condition = enumValue(cell('condition'), CONDITIONS, 'GOOD');
    if (!condition) return fail(t('import.badValue', { column: 'condition' }));
    const delivery = enumValue(cell('delivery'), DELIVERY_METHODS, 'PICKUP');
    if (!delivery) return fail(t('import.badValue', { column: 'delivery' }));
    const categoryId = findCategory(cell('category'), categories);
    if (!categoryId) return fail(t('import.unknownCategory', { category: cell('category') }));
    const subcategoryId = cell('subcategory') ? findCategory(cell('subcategory'), categories, categoryId) : '';
    if (cell('subcategory') && !subcategoryId) return fail(t('import.unknownCategory', { category: cell('subcategory') }));
    const images = cell('images').split(/,\s*(?=https?:)|[\s|]+/i).map((url) => url.trim()).filter(Boolean);
    if (images.some((url) => !/^https:\/\//i.test(url))) return fail(t('import.imageLinks'));
    let options: ListingInput['options'] = null;
    if (cell('optionName') || cell('optionValues')) {
      const values = optionValues(cell('optionValues'));
      if (values.length > MAX_OPTION_VALUES) return fail(t('validation.optionTooMany'));
      options = { name: cell('optionName'), values };
    }
    const city = cell('city'), area = cell('area');
    const quantity = cell('quantity') ? Number(cell('quantity')) : 1;
    const input = {
      title, description: paragraphs(cell('description')), price: amount(cell('price'), decimalComma), categoryId, subcategoryId, condition,
      deliveryMethod: delivery, shippingFee: delivery === 'PICKUP' ? 0 : (cell('shippingFee') ? amount(cell('shippingFee'), decimalComma) : 0),
      stockQuantity: options ? options.values.reduce((total, value) => total + (Number.isFinite(value.stock) ? value.stock : 0), 0) : quantity,
      location: [area, city].filter(Boolean).join(', '), city, country: cell('country'), images, coverImage: images[0], options,
    };
    const parsed = listingInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return fail(t('import.fieldError', { field: issueColumn(issue?.path ?? []), message: issue?.message ? translateKey(issue.message) : t('sell.checkDetails') }));
    }
    return { line, title, input: parsed.data as ImportRow['input'], error: '' };
  });
}
