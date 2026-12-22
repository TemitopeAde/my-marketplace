// Generates editor Add-panel banners (preset thumbnails) for every site widget
// and Editor React component. Run: node scripts/generate-banners.mjs
// Output: public/<name>-banner.png at 608x376 (2x Wix's 304x188 minimum).
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const W = 608;
const H = 376;
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

// Matches the default theme of the site widgets/components.
const C = {
  accent: '#4f46e5',
  accentTint: '#eef2ff',
  text: '#0f172a',
  muted: '#64748b',
  bg: '#f8fafc',
  surface: '#ffffff',
  border: '#e2e8f0',
  faint: '#f1f5f9',
  star: '#f59e0b',
};
const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const text = (x, y, s, { size = 13, weight = 400, fill = C.text, anchor = 'start' } = {}) =>
  `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`;
const rect = (x, y, w, h, { r = 8, fill = C.surface, stroke = 'none', dash = '' } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
const bar = (x, y, w, h = 8, fill = C.faint) => rect(x, y, w, h, { r: h / 2, fill });
const button = (x, y, w, label, { primary = true, h = 30, size = 12 } = {}) =>
  rect(x, y, w, h, { r: 8, fill: primary ? C.accent : C.surface, stroke: primary ? 'none' : C.border }) +
  text(x + w / 2, y + h / 2 + size / 2 - 1, label, { size, weight: 600, fill: primary ? '#fff' : C.text, anchor: 'middle' });

// Product photo placeholder: pastel tile with a simple object silhouette.
const PHOTOS = [
  { bg: '#fde68a', fg: '#d97706' },
  { bg: '#bfdbfe', fg: '#2563eb' },
  { bg: '#fbcfe8', fg: '#db2777' },
  { bg: '#bbf7d0', fg: '#16a34a' },
  { bg: '#ddd6fe', fg: '#7c3aed' },
  { bg: '#fed7aa', fg: '#ea580c' },
];
function photo(x, y, w, h, i, r = 8) {
  const p = PHOTOS[i % PHOTOS.length];
  const id = `clip${x}_${y}_${i}`;
  const cx = x + w / 2;
  const s = Math.min(w, h);
  const shapes = [
    // chair
    `<rect x="${cx - s * 0.18}" y="${y + h * 0.3}" width="${s * 0.36}" height="${s * 0.28}" rx="${s * 0.05}" fill="${p.fg}"/>
     <rect x="${cx - s * 0.24}" y="${y + h * 0.52}" width="${s * 0.48}" height="${s * 0.1}" rx="${s * 0.03}" fill="${p.fg}"/>
     <rect x="${cx - s * 0.2}" y="${y + h * 0.6}" width="${s * 0.05}" height="${s * 0.18}" fill="${p.fg}"/>
     <rect x="${cx + s * 0.15}" y="${y + h * 0.6}" width="${s * 0.05}" height="${s * 0.18}" fill="${p.fg}"/>`,
    // bicycle
    `<circle cx="${cx - s * 0.2}" cy="${y + h * 0.62}" r="${s * 0.15}" fill="none" stroke="${p.fg}" stroke-width="${s * 0.04}"/>
     <circle cx="${cx + s * 0.2}" cy="${y + h * 0.62}" r="${s * 0.15}" fill="none" stroke="${p.fg}" stroke-width="${s * 0.04}"/>
     <path d="M${cx - s * 0.2} ${y + h * 0.62} L${cx - s * 0.02} ${y + h * 0.38} L${cx + s * 0.2} ${y + h * 0.62} M${cx - s * 0.02} ${y + h * 0.38} L${cx + s * 0.12} ${y + h * 0.38}" fill="none" stroke="${p.fg}" stroke-width="${s * 0.04}" stroke-linecap="round"/>`,
    // lamp
    `<path d="M${cx - s * 0.18} ${y + h * 0.45} L${cx - s * 0.08} ${y + h * 0.22} L${cx + s * 0.08} ${y + h * 0.22} L${cx + s * 0.18} ${y + h * 0.45} Z" fill="${p.fg}"/>
     <rect x="${cx - s * 0.02}" y="${y + h * 0.45}" width="${s * 0.04}" height="${s * 0.28}" fill="${p.fg}"/>
     <rect x="${cx - s * 0.14}" y="${y + h * 0.72}" width="${s * 0.28}" height="${s * 0.05}" rx="${s * 0.02}" fill="${p.fg}"/>`,
    // plant
    `<path d="M${cx - s * 0.14} ${y + h * 0.56} L${cx + s * 0.14} ${y + h * 0.56} L${cx + s * 0.1} ${y + h * 0.8} L${cx - s * 0.1} ${y + h * 0.8} Z" fill="${p.fg}"/>
     <ellipse cx="${cx - s * 0.1}" cy="${y + h * 0.4}" rx="${s * 0.08}" ry="${s * 0.15}" fill="${p.fg}" transform="rotate(-25 ${cx - s * 0.1} ${y + h * 0.4})"/>
     <ellipse cx="${cx + s * 0.1}" cy="${y + h * 0.4}" rx="${s * 0.08}" ry="${s * 0.15}" fill="${p.fg}" transform="rotate(25 ${cx + s * 0.1} ${y + h * 0.4})"/>
     <ellipse cx="${cx}" cy="${y + h * 0.32}" rx="${s * 0.07}" ry="${s * 0.17}" fill="${p.fg}"/>`,
    // camera
    `<rect x="${cx - s * 0.24}" y="${y + h * 0.36}" width="${s * 0.48}" height="${s * 0.32}" rx="${s * 0.05}" fill="${p.fg}"/>
     <rect x="${cx - s * 0.08}" y="${y + h * 0.3}" width="${s * 0.16}" height="${s * 0.08}" rx="${s * 0.02}" fill="${p.fg}"/>
     <circle cx="${cx}" cy="${y + h * 0.52}" r="${s * 0.1}" fill="${p.bg}"/>`,
    // guitar
    `<circle cx="${cx - s * 0.06}" cy="${y + h * 0.62}" r="${s * 0.15}" fill="${p.fg}"/>
     <circle cx="${cx + s * 0.06}" cy="${y + h * 0.48}" r="${s * 0.11}" fill="${p.fg}"/>
     <rect x="${cx + s * 0.08}" y="${y + h * 0.14}" width="${s * 0.05}" height="${s * 0.32}" fill="${p.fg}" transform="rotate(30 ${cx + s * 0.1} ${y + h * 0.3})"/>
     <circle cx="${cx - s * 0.02}" cy="${y + h * 0.56}" r="${s * 0.04}" fill="${p.bg}"/>`,
  ];
  return `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/></clipPath>
    <g clip-path="url(#${id})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${p.bg}"/>${shapes[i % shapes.length]}</g>`;
}

function avatar(cx, cy, r, initials, fill = C.accent) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>` +
    text(cx, cy + r * 0.36, initials, { size: r * 0.95, weight: 700, fill: '#fff', anchor: 'middle' });
}
function stars(x, y, n = 5, size = 11) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const cx = x + i * (size + 3) + size / 2;
    const cy = y;
    const pts = [];
    for (let k = 0; k < 10; k++) {
      const rr = k % 2 === 0 ? size / 2 : size / 4.4;
      const a = (Math.PI / 5) * k - Math.PI / 2;
      pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
    }
    out += `<polygon points="${pts.join(' ')}" fill="${C.star}"/>`;
  }
  return out;
}
function searchIcon(x, y) {
  return `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="${C.muted}" stroke-width="1.6"/>
    <line x1="${x + 3.6}" y1="${y + 3.6}" x2="${x + 7}" y2="${y + 7}" stroke="${C.muted}" stroke-width="1.6" stroke-linecap="round"/>`;
}

// Window frame shared by every banner: soft page background + white app card.
function frame(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs><filter id="shadow" x="-10%" y="-10%" width="120%" height="130%">
      <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#0f172a" flood-opacity="0.10"/></filter></defs>
    <rect width="${W}" height="${H}" fill="${C.bg}"/>
    <rect x="24" y="22" width="${W - 48}" height="${H - 44}" rx="14" fill="${C.surface}" filter="url(#shadow)"/>
    ${body}
  </svg>`;
}

// ---------- Marketplace (browse + search) ----------
function marketplace() {
  const L = 48;
  let b = text(L, 66, 'Today’s picks', { size: 22, weight: 700 });
  b += button(W - 48 - 126, 46, 126, '+ Create listing');
  b += rect(L, 86, W - 96, 34, { r: 17, fill: C.faint });
  b += searchIcon(L + 18, 102) + text(L + 34, 108, 'Search for anything', { size: 13, fill: C.muted });
  const chips = ['All', 'Furniture', 'Bikes', 'Home', 'Electronics'];
  let cx = L;
  chips.forEach((c, i) => {
    const w = c.length * 7 + 22;
    b += rect(cx, 132, w, 24, { r: 12, fill: i === 0 ? C.accentTint : C.surface, stroke: i === 0 ? 'none' : C.border });
    b += text(cx + w / 2, 148, c, { size: 11, weight: 600, fill: i === 0 ? C.accent : C.text, anchor: 'middle' });
    cx += w + 8;
  });
  const items = [['$240', 'Armchair'], ['$180', 'City bike'], ['$45', 'Desk lamp'], ['$30', 'Monstera']];
  const gw = (W - 96 - 3 * 14) / 4;
  items.forEach(([price, title], i) => {
    const x = L + i * (gw + 14);
    b += photo(x, 170, gw, 110, i);
    b += text(x, 300, price, { size: 14, weight: 700 });
    b += text(x, 318, title, { size: 12, fill: C.muted });
  });
  return frame(b);
}

// ---------- Listing detail ----------
function listingDetail() {
  const L = 48;
  let b = text(L, 58, '← Back to Marketplace', { size: 12, weight: 600, fill: C.accent });
  b += photo(L, 74, 280, 214, 0, 10);
  [1, 2, 3].forEach((n, i) => (b += photo(L + i * 66, 296, 58, 36, n === 1 ? 0 : n + 2, 6)));
  const R = 352;
  b += text(R, 96, 'Mid-century armchair', { size: 19, weight: 700 });
  b += text(R, 126, '$240', { size: 22, weight: 700, fill: C.accent });
  b += text(R, 148, 'Listed 2 days ago · Brooklyn, NY', { size: 11, fill: C.muted });
  b += rect(R, 160, 70, 20, { r: 10, fill: C.accentTint }) + text(R + 35, 174, 'Like new', { size: 10, weight: 600, fill: C.accent, anchor: 'middle' });
  b += button(R, 194, 208, 'Add to cart', { h: 34, size: 13 });
  b += button(R, 236, 100, '♡ Save', { primary: false });
  b += button(R + 108, 236, 100, 'Report', { primary: false });
  b += `<line x1="${R}" y1="284" x2="${R + 208}" y2="284" stroke="${C.border}"/>`;
  b += avatar(R + 16, 312, 16, 'AV');
  b += text(R + 40, 308, 'Ada’s Vintage', { size: 13, weight: 600 });
  b += stars(R + 40, 322, 5, 9) + text(R + 106, 326, '4.9', { size: 11, fill: C.muted });
  return frame(b);
}

// ---------- Add listing form ----------
function addListing() {
  const L = 48;
  let b = text(L, 66, 'Item for sale', { size: 22, weight: 700 });
  b += text(L, 86, 'Photos · 0/10', { size: 11, fill: C.muted });
  b += rect(L, 98, 176, 176, { r: 10, fill: '#eef2ff', stroke: C.accent, dash: '6 5' });
  b += `<circle cx="${L + 88}" cy="172" r="20" fill="${C.accentTint}"/>
    <path d="M${L + 88} 162 v20 M${L + 78} 172 h20" stroke="${C.accent}" stroke-width="3" stroke-linecap="round"/>`;
  b += text(L + 88, 214, 'Add photos', { size: 12, weight: 600, fill: C.accent, anchor: 'middle' });
  b += text(L + 88, 232, 'or drag and drop', { size: 10, fill: C.muted, anchor: 'middle' });
  const R = 248;
  const FW = W - 48 - R;
  const field = (y, label, value, h = 32, placeholder = false) =>
    text(R, y, label, { size: 11, weight: 600, fill: C.muted }) +
    rect(R, y + 6, FW, h, { r: 8, fill: C.surface, stroke: C.border }) +
    text(R + 12, y + 6 + 20, value, { size: 12, fill: placeholder ? C.muted : C.text });
  b += field(66, 'Title', 'Mid-century armchair');
  b += text(R, 122, 'Price', { size: 11, weight: 600, fill: C.muted }) + rect(R, 128, FW / 2 - 6, 32, { r: 8, stroke: C.border }) + text(R + 12, 148, '$ 240', { size: 12 });
  const R2 = R + FW / 2 + 6;
  b += text(R2, 122, 'Category', { size: 11, weight: 600, fill: C.muted }) + rect(R2, 128, FW / 2 - 6, 32, { r: 8, stroke: C.border }) + text(R2 + 12, 148, 'Furniture', { size: 12 });
  b += `<path d="M${R + FW - 22} 142 l5 5 l5 -5" fill="none" stroke="${C.muted}" stroke-width="1.6"/>`;
  b += text(R, 182, 'Description', { size: 11, weight: 600, fill: C.muted }) + rect(R, 188, FW, 70, { r: 8, stroke: C.border });
  b += bar(R + 12, 202, FW - 60) + bar(R + 12, 218, FW - 100) + bar(R + 12, 234, FW - 150);
  b += button(W - 48 - 96, 286, 96, 'Publish');
  b += button(W - 48 - 96 - 88, 286, 80, 'Cancel', { primary: false });
  return frame(b);
}

// ---------- Marketplace account (seller hub) ----------
function account() {
  const L = 48;
  let b = text(L, 66, 'Your Marketplace', { size: 22, weight: 700 });
  b += button(W - 48 - 126, 46, 126, '+ Create listing');
  b += button(W - 48 - 126 - 82, 46, 74, 'Browse', { primary: false });
  const tabs = ['Selling', 'Orders', 'Updates', 'Saved'];
  let tx = L;
  tabs.forEach((t, i) => {
    b += text(tx, 104, t, { size: 13, weight: 600, fill: i === 0 ? C.accent : C.muted });
    if (i === 0) b += rect(tx, 112, t.length * 7.4, 3, { r: 1.5, fill: C.accent });
    tx += t.length * 7.4 + 34;
  });
  b += `<line x1="${L}" y1="115" x2="${W - 48}" y2="115" stroke="${C.border}"/>`;
  const stats = [['12', 'Active listings'], ['1.4k', 'Views this week'], ['8', 'Sold']];
  const sw = (W - 96 - 2 * 12) / 3;
  stats.forEach(([n, l], i) => {
    const x = L + i * (sw + 12);
    b += rect(x, 128, sw, 58, { r: 10, fill: i === 0 ? '#eef2ff' : C.bg });
    b += text(x + 14, 156, n, { size: 20, weight: 700, fill: i === 0 ? C.accent : C.text });
    b += text(x + 14, 174, l, { size: 11, fill: C.muted });
  });
  const rows = [['Mid-century armchair', '$240', 'Active', C.accentTint, C.accent], ['City bike', '$180', 'Pending', '#fef3c7', '#b45309'], ['Desk lamp', '$45', 'Sold', '#e5e7eb', '#374151']];
  rows.forEach(([t, p, s, sb, sf], i) => {
    const y = 200 + i * 44;
    b += photo(L, y, 36, 36, i, 6);
    b += text(L + 48, y + 16, t, { size: 13, weight: 600 }) + text(L + 48, y + 32, p, { size: 11, fill: C.muted });
    b += rect(W - 48 - 72, y + 8, 64, 20, { r: 10, fill: sb }) + text(W - 48 - 40, y + 22, s, { size: 10, weight: 700, fill: sf, anchor: 'middle' });
    if (i < rows.length - 1) b += `<line x1="${L}" y1="${y + 41}" x2="${W - 48}" y2="${y + 41}" stroke="${C.faint}"/>`;
  });
  return frame(b);
}

// ---------- Seller profile ----------
function sellerProfile() {
  const L = 48;
  let b = `<clipPath id="cover"><path d="M24 36 a14 14 0 0 1 14 -14 H${W - 38} a14 14 0 0 1 14 14 V100 H24 Z"/></clipPath>
    <g clip-path="url(#cover)"><rect x="24" y="22" width="${W - 48}" height="78" fill="${C.accent}"/>
    <circle cx="${W - 90}" cy="30" r="60" fill="#6366f1" opacity="0.45"/><circle cx="${W - 180}" cy="100" r="40" fill="#a5b4fc" opacity="0.3"/></g>`;
  b += text(L, 48, '← Back to Marketplace', { size: 11, weight: 600, fill: '#e0e7ff' });
  b += `<circle cx="${L + 36}" cy="104" r="36" fill="#fff"/>` + avatar(L + 36, 104, 32, 'AV');
  b += text(L + 86, 124, 'Ada’s Vintage', { size: 19, weight: 700 });
  b += stars(L + 86, 140, 5, 11) + text(L + 160, 144, '4.9 · 128 ratings', { size: 11, fill: C.muted });
  b += button(W - 48 - 104, 112, 104, 'Listings', { primary: true });
  b += text(L, 186, 'Listings', { size: 14, weight: 700 });
  const gw = 92;
  [0, 1, 2].forEach((i) => {
    const x = L + i * (gw + 10);
    b += photo(x, 196, gw, 76, [0, 2, 4][i]);
    b += text(x, 290, ['$240', '$45', '$120'][i], { size: 12, weight: 700 });
  });
  const R = L + 3 * (gw + 10) + 10;
  const RW = W - 48 - R;
  b += text(R, 186, 'Ratings & reviews', { size: 14, weight: 700 });
  [0, 1].forEach((i) => {
    const y = 196 + i * 62;
    b += rect(R, y, RW, 54, { r: 10, fill: C.bg });
    b += avatar(R + 18, y + 18, 10, i ? 'JM' : 'SK', i ? '#7c3aed' : '#2563eb');
    b += stars(R + 34, y + 18, 5, 8);
    b += bar(R + 12, y + 34, RW - 30, 6, C.border) + bar(R + 12, y + 44, RW - 70, 6, C.border);
  });
  return frame(b);
}

const banners = {
  marketplace,
  'listing-detail': listingDetail,
  'add-listing': addListing,
  'marketplace-account': account,
  'seller-profile': sellerProfile,
};

mkdirSync(OUT, { recursive: true });
for (const [name, draw] of Object.entries(banners)) {
  const png = await sharp(Buffer.from(draw())).png({ compressionLevel: 9 }).toBuffer();
  // Widgets (custom elements) and Editor React components share the same artwork.
  for (const suffix of ['widget-banner', 'react-banner']) {
    const labeled = suffix === 'react-banner'
      ? draw().replace('</svg>', `${rect(32, 292, 430, 60, { r: 12, fill: C.accent })}${text(247, 333, 'Editor 2 / Harmony', { size: 32, weight: 700, fill: '#fff', anchor: 'middle' })}</svg>`)
      : draw();
    const output = suffix === 'react-banner' ? await sharp(Buffer.from(labeled)).png().toBuffer() : png;
    const file = path.join(OUT, `${name}-${suffix}.png`);
    await sharp(output).toFile(file);
    console.log('wrote', path.relative(process.cwd(), file));
  }
}
