import type { MarketplaceAccountReactProps } from './marketplace-account-react/marketplace-account-react.props';
import type { AddListingReactProps } from './add-listing-react/add-listing-react.props';
import type { SellerProfileReactProps } from './seller-profile-react/seller-profile-react.props';
import type { ListingDetailReactProps } from './listing-detail-react/listing-detail-react.props';
import type { MarketplaceReactProps } from './marketplace-react/marketplace-react.props';
/**
 * Static mockups shown in the Wix editor for each marketplace component. They use the same
 * design system as the live widgets, with sample data, so site owners see the real look
 * (and their theme and copy edits) while designing the page. All text, sample content included,
 * is shown in the marketplace language chosen in the dashboard.
 */
import { displayAttributes, hiddenSections } from '../../../lib/widget-display';
import React, { useEffect, useState } from 'react';
import type { CSSProperties, FC, ReactNode } from 'react';
import { httpClient } from '@wix/essentials';
import ui from '../../../lib/marketplace-ui.module.css';
import { iconPaths, type IconName } from '../../../lib/icons';
import { formatDate, formatNumber, formatPrice, t, timeAgo, type MessageKey } from '../../../lib/i18n';
import { useSiteLocale } from '../../../lib/i18n/react';
import { isLegacyDefaultCopy } from '../../../lib/widget-editor-settings';

/** The owner's own text for a copy prop, or the translated default when it is empty or an old English default. */
const copy = (value: string | undefined, fallback: MessageKey) => (value && !isLegacyDefaultCopy(value) ? value : t(fallback));
const ago = (minutes: number) => timeAgo(Date.now() - minutes * 60_000);

/**
 * Layout settings that are still component props. Colors and the font are CSS custom properties
 * (--marketplace-*) on the component root; its module CSS bridges them onto [data-widget-root].
 */
export type ThemeProps = { cornerRadius?: number; fontSize?: number; padding?: number; gap?: number };

const themeStyle = (theme: ThemeProps): CSSProperties => ({
  ...(theme.cornerRadius !== undefined && { '--mp-radius': `${theme.cornerRadius}px` }),
  ...(theme.gap !== undefined && { '--mp-gap': `${theme.gap}px` }),
  ...(theme.fontSize !== undefined && { fontSize: `${theme.fontSize}px` }),
  ...(theme.padding !== undefined && { padding: `${theme.padding}px` }),
} as CSSProperties);

const Icon: FC<{ name: IconName; style?: CSSProperties }> = ({ name, style }) => (
  <svg className="mp-icon" style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: iconPaths[name] }} />
);

const Root: FC<{ theme: ThemeProps; children: ReactNode }> = ({ theme, children }) => {
  const { locale, dir } = useSiteLocale();
  const settings = displayAttributes(theme);
  return <div className={ui.mpRoot} data-widget-root="" data-editor-hidden={hiddenSections((name) => settings[name])} lang={locale} dir={dir} style={{ ...themeStyle(theme), pointerEvents: 'none' }}><div className={ui.inner}>{children}</div></div>;
};

/** Soft gradient "photos" so the mockups look finished without loading remote images. */
const SAMPLE_ITEMS: { title: MessageKey; price: number; city: string; colors: [string, string]; icon: IconName }[] = [
  { title: 'preview.sample.armchair', price: 180, city: 'Brooklyn', colors: ['#fde68a', '#f59e0b'], icon: 'store' },
  { title: 'preview.sample.bike', price: 420, city: 'Queens', colors: ['#bfdbfe', '#3b82f6'], icon: 'truck' },
  { title: 'preview.sample.camera', price: 95, city: 'Manhattan', colors: ['#fbcfe8', '#ec4899'], icon: 'camera' },
  { title: 'preview.sample.table', price: 350, city: 'Jersey City', colors: ['#bbf7d0', '#10b981'], icon: 'grid' },
  { title: 'preview.sample.headphones', price: 60, city: 'Hoboken', colors: ['#ddd6fe', '#8b5cf6'], icon: 'sparkle' },
  { title: 'preview.sample.pots', price: 0, city: 'Bronx', colors: ['#fed7aa', '#f97316'], icon: 'image' },
  { title: 'preview.sample.desk', price: 240, city: 'Brooklyn', colors: ['#a5f3fc', '#06b6d4'], icon: 'chart' },
  { title: 'preview.sample.scooter', price: 35, city: 'Queens', colors: ['#fecaca', '#ef4444'], icon: 'tag' },
];

let currencyRequest: Promise<string> | null = null;

/** The marketplace currency (the admin's choice, else the site's), so sample prices match the live site. */
function loadMarketplaceCurrency(): Promise<string> {
  currencyRequest ??= httpClient.fetchWithAuth(new URL('/api/me', import.meta.url).href)
    .then(async (response) => (response.ok ? ((await response.json()) as { marketplace?: { defaultCurrency?: string } }).marketplace?.defaultCurrency ?? '' : ''))
    .catch(() => '')
    .then((code) => { if (!code) currencyRequest = null; return code; });
  return currencyRequest;
}

/** Empty until the currency loads (and if the site has none): prices then show as plain amounts. */
function useMarketplaceCurrency(): string {
  const [currency, setCurrency] = useState('');
  useEffect(() => { let live = true; void loadMarketplaceCurrency().then((code) => { if (live) setCurrency(code); }); return () => { live = false; }; }, []);
  return currency;
}

const Photo: FC<{ index: number; style?: CSSProperties; className?: string }> = ({ index, style, className }) => {
  const item = SAMPLE_ITEMS[index % SAMPLE_ITEMS.length];
  return (
    <span className={className} style={{ display: 'grid', placeItems: 'center', color: 'rgb(255 255 255 / 85%)', background: `linear-gradient(135deg, ${item.colors[0]}, ${item.colors[1]})`, ...style }}>
      <Icon name={item.icon} style={{ width: '34%', height: '34%', maxWidth: 72, maxHeight: 72, strokeWidth: 1.5 }} />
    </span>
  );
};

/** A sample price in the marketplace currency. */
const SamplePrice: FC<{ price: number }> = ({ price }) => <>{formatPrice(price, useMarketplaceCurrency())}</>;

const Tile: FC<{ index: number; saved?: boolean; badge?: ReactNode }> = ({ index, saved, badge }) => {
  const item = SAMPLE_ITEMS[index % SAMPLE_ITEMS.length];
  return (
    <article className={ui.tile} data-cart="">
      <span className={ui.tileLink}>
        <span className={ui.tileMedia}><Photo index={index} className={ui.tileImage} />
          {index % 2 === 0 && <><span className={ui.carouselCount}>1 / 3</span><span className={ui.carouselPrev} style={{ visibility: 'visible', opacity: 1 }}>‹</span><span className={ui.carouselNext} style={{ visibility: 'visible', opacity: 1 }}>›</span></>}{badge ? <span className={ui.tileBadge}>{badge}</span> : null}</span>
        <span className={ui.tileBody}>
          <span className={ui.tilePrice}><SamplePrice price={item.price} /></span>
          <span className={ui.tileTitle}>{t(item.title)}</span>
          <span className={ui.tileMeta}><Icon name="pin" /><span>{item.city}</span></span>
        </span>
      </span>
      <span className={ui.tileCart}><Icon name="cart" /></span>
      <span className={ui.heart} aria-pressed={saved ? 'true' : 'false'}><Icon name="heart" /></span>
    </article>
  );
};

const Grid: FC<{ count: number; offset?: number }> = ({ count, offset = 0 }) => (
  <div className={ui.grid}>{Array.from({ length: count }, (_, index) => <Tile key={index} index={index + offset} saved={index === 1} badge={index === 2 ? <span className={`${ui.pill} ${ui.pillPending}`}>{t('pill.salePending')}</span> : undefined} />)}</div>
);

const Avatar: FC<{ name: string; large?: boolean }> = ({ name, large }) => <span className={`${ui.avatar} ${large ? ui.avatarLarge : ''}`}>{name[0]}</span>;

// ───────────────────────────── Browse ─────────────────────────────

export const MarketplaceMock: FC<Partial<MarketplaceReactProps>> = (props) => (
  <Root theme={props}>
    <header className={ui.hero}>
      <div className={ui.heroTop}>
        <div className={ui.stackSm}>
          <span className={ui.eyebrow} style={{ color: 'rgb(255 255 255 / 85%)' }}><Icon name="store" /> {copy(props.eyebrow, 'common.marketplace')}</span>
          <h1 className={ui.heroTitle}>{copy(props.bannerTitle, 'browse.title')}</h1>
        </div>
      </div>
      <div className={ui.heroSearch}>
        <span className={ui.withIcon}><Icon name="search" /><span className={ui.input} style={{ display: 'flex', alignItems: 'center', color: 'var(--mp-muted)' }}>{copy(props.searchPlaceholder, 'browse.searchPlaceholder')}</span></span>
        <span className={`${ui.btn} ${ui.primary}`}>{copy(props.searchButton, 'common.search')}</span>
      </div>
    </header>
    {/* Same layout as the live widget: categories and filters in a sidebar, results beside them. */}
    <div className={ui.browseLayout}>
      <aside className={ui.browseSidebar}>
        <section className={ui.sidebarSection}><h2 className={ui.sidebarTitle}>{t('browse.categories')}</h2>
          <div className={ui.sidebarCategories}>
            {(['browse.all', 'browse.free', 'category.electronics', 'category.vehicles'] as MessageKey[]).map((key, index) => (
              <div key={key} className={ui.categoryGroup}><span className={ui.chip} aria-pressed={index === 0 ? 'true' : 'false'}>{t(key)}</span></div>
            ))}
            <details className={ui.categoryAccordion} open>
              <summary className={ui.chip} aria-pressed="false"><span>{t('category.home-garden')}</span><span data-chevron=""><Icon name="next" style={{ transform: 'rotate(90deg)' }} /></span></summary>
              <div className={ui.sidebarSubcategories} data-subcategories="">
                {(['category.home-garden-furniture', 'category.home-garden-home-decor', 'category.home-garden-lighting'] as MessageKey[]).map((key) => <span key={key} className={ui.chip} aria-pressed="false">{t(key)}</span>)}
              </div>
            </details>
            <div className={ui.categoryGroup}><span className={ui.chip} aria-pressed="false">{t('category.clothing-accessories')}</span></div>
          </div>
        </section>
        <section className={ui.sidebarSection}><h2 className={ui.sidebarTitle}>{t('panel.element.filters')}</h2>
          <div className={ui.sidebarFilters} data-city="">
            <span className={ui.withIcon}><Icon name="pin" /><span className={ui.input} style={{ display: 'flex', alignItems: 'center', color: 'var(--mp-muted)' }}>{copy(props.cityPlaceholder, 'browse.placePlaceholder')}</span></span>
          </div>
          <div className={ui.sidebarFilters}>
            <input className={ui.input} name="minPrice" readOnly placeholder={t('browse.minPrice')} />
            <input className={ui.input} name="maxPrice" readOnly placeholder={t('browse.maxPrice')} />
            <select className={ui.select} name="condition"><option>{t('browse.anyCondition')}</option></select>
            <select className={ui.select} name="sort"><option>{t('sort.newest')}</option></select>
          </div>
        </section>
      </aside>
      <div className={ui.browseResults}>
        <div className={ui.sectionHead}><h2 data-heading="" className={ui.sectionTitle}>{copy(props.heading, 'browse.heading')}</h2>
          <span className={`${ui.btn} ${ui.small}`} data-save-search=""><Icon name="bookmark" />{copy(props.saveSearch, 'saved.saveSearch')}</span></div>
        <Grid count={8} />
      </div>
    </div>
  </Root>
);

// ───────────────────────────── Listing detail ─────────────────────────────

export const ListingDetailMock: FC<Partial<ListingDetailReactProps>> = (props) => (
  <Root theme={props}>
    <span className={ui.backLink}><Icon name="back" />{copy(props.backButton, 'common.backToMarketplace')}</span>
    <div className={ui.detail}>
      <div className={ui.stack} style={{ gap: 20 }}>
        <div className={ui.gallery}>
          <div className={ui.detailCarousel}>
            <Photo index={0} className={ui.mainImage} />
            <span className={ui.carouselPrev} style={{ visibility: 'visible', opacity: 1 }}>‹</span>
            <span className={ui.carouselNext} style={{ visibility: 'visible', opacity: 1 }}>›</span>
            <span className={ui.carouselCount}>1 / 4</span>
          </div>
          <div className={ui.thumbs}>{[0, 3, 6, 1].map((index, position) => <span key={index} className={ui.thumb} aria-pressed={position === 0 ? 'true' : 'false'}><Photo index={index} style={{ width: '100%', height: '100%' }} /></span>)}</div>
        </div>
        <div data-details="" className={`${ui.card} ${ui.pad} ${ui.stack}`}>
          <h2 className={ui.sectionTitle}>{copy(props.detailsHeading, 'detail.details')}</h2>
          <dl className={ui.specs}>
            <div><dt>{t('detail.condition')}</dt><dd>{t('condition.LIKE_NEW')}</dd></div>
            <div><dt>{t('detail.category')}</dt><dd><a>{t('category.home-garden-furniture')}</a></dd></div>
            <div><dt>{t('detail.delivery')}</dt><dd>{t('delivery.BOTH')}</dd></div>
          </dl>
          <p className={ui.description}>{t('preview.description')}</p>
        </div>
      </div>
      <aside className={ui.stack}>
        <div className={`${ui.card} ${ui.padLg} ${ui.stack}`}>
          <div className={ui.stackSm}>
            <h1 className={ui.title}>{t('preview.sample.armchair')}</h1>
            <p className={ui.price}><SamplePrice price={180} /></p>
          </div>
          <div data-meta="" className={ui.metaLine}><span><Icon name="clock" />{t('detail.listed', { time: ago(2 * 24 * 60) })}</span><span><Icon name="pin" />Brooklyn, NY</span></div>
          <hr className={ui.divider} />
          <div data-buy=""><span className={`${ui.btn} ${ui.primary} ${ui.block}`}><Icon name="cart" />{copy(props.addToCart, 'cart.add')}</span></div>
          <div data-editor-section="actions" className={ui.row} style={{ gap: 6 }}>
            <span data-save="" className={`${ui.btn} ${ui.small}`}><Icon name="heart" />{copy(props.saveButton, 'common.save')}</span>
            <span data-share="" className={`${ui.btn} ${ui.small}`}><Icon name="share" />{copy(props.shareButton, 'common.share')}</span>
            <span data-report-toggle="" className={`${ui.btn} ${ui.small} ${ui.ghost}`} style={{ marginInlineStart: 'auto' }}><Icon name="flag" />{copy(props.reportButton, 'common.report')}</span>
          </div>
        </div>
        <div data-seller="" className={`${ui.card} ${ui.pad} ${ui.stack}`}>
          <span className={ui.eyebrow}>{copy(props.sellerHeading, 'common.seller')}</span>
          <span className={ui.sellerCard}><Avatar name="Maya Chen" /><span className={ui.stackSm} style={{ gap: 2, flex: 1 }}><strong>Maya Chen</strong><span className={ui.muted}><span className={ui.stars}>★</span> {t('seller.ratingSummary', { rating: formatNumber(4.9), count: 38 })} · {t('seller.joined', { year: '2021' })}</span></span><Icon name="next" /></span>
        </div>
        <div className={ui.trust}><Icon name="shield" /><span>{copy(props.safety, 'detail.safety')}</span></div>
      </aside>
    </div>
    <div className={ui.sectionHead} data-similar-title=""><h2 className={ui.sectionTitle}>{copy(props.similarHeading, 'detail.similar')}</h2></div>
    <div data-similar=""><Grid count={4} /></div>
  </Root>
);

// ───────────────────────────── Seller profile ─────────────────────────────

export const SellerProfileMock: FC<Partial<SellerProfileReactProps>> = (props) => (
  <Root theme={props}>
    <span className={ui.backLink}><Icon name="back" />{copy(props.backButton, 'common.backToMarketplace')}</span>
    <div className={`${ui.card} ${ui.profile}`}>
      <div className={ui.profileBanner} />
      <div className={ui.profileBody}>
        <Avatar name="Maya Chen" large />
        <div className={ui.profileInfo}>
          <h1 className={ui.title}>Maya Chen</h1>
          <div className={ui.metaLine}><span><span className={ui.stars}>★★★★★</span><strong style={{ color: 'var(--mp-text)' }}>{formatNumber(4.9)}</strong> {t('seller.ratingCount', { count: 38 })}</span><span><Icon name="pin" />Brooklyn</span></div>
          <p style={{ maxWidth: 640 }}>{t('preview.bio')}</p>
        </div>
      </div>
      <div className={ui.statStrip}>
        <div><span className={ui.muted}>{t('seller.rating')}</span><strong>{formatNumber(4.9)} ★</strong></div>
        <div><span className={ui.muted}>{copy(props.activeListings, 'seller.activeListings')}</span><strong>{formatNumber(12)}</strong></div>
        <div><span className={ui.muted}>{copy(props.itemsSold, 'seller.itemsSold')}</span><strong>{formatNumber(57)}</strong></div>
        <div><span className={ui.muted}>{copy(props.memberSince, 'seller.memberSince')}</span><strong>{formatDate(new Date(2021, 2, 15), { month: 'short', year: 'numeric' })}</strong></div>
      </div>
    </div>
    <div className={ui.sectionHead}><h2 data-editor-text="listings" className={ui.sectionTitle}>{copy(props.listingsHeading, 'seller.listings')}</h2></div>
    <div data-listings=""><Grid count={4} offset={2} /></div>
    <div data-editor-section="reviews" className={ui.sectionHead}><h2 className={ui.sectionTitle}>{copy(props.reviewsHeading, 'seller.reviews')}</h2></div>
    <div data-editor-section="reviews" className={ui.card}>
      {([['Jordan P.', 'preview.review1', ago(7 * 24 * 60)], ['Sam R.', 'preview.review2', ago(21 * 24 * 60)]] as [string, MessageKey, string][]).map(([name, text, when]) => (
        <div key={name} className={`${ui.pad} ${ui.review}`} style={{ borderBottom: '1px solid var(--mp-border)' }}>
          <div className={ui.reviewHead}><Avatar name={name} /><div className={ui.stackSm} style={{ gap: 0, flex: 1 }}><strong>{name}</strong><span className={ui.muted}>{when}</span></div><span className={ui.stars}>★★★★★</span></div>
          <p>{t(text)}</p>
        </div>
      ))}
    </div>
  </Root>
);

// ───────────────────────────── Sell form ─────────────────────────────

const MockField: FC<{ label: string; value: string; muted?: boolean; select?: boolean; tall?: boolean }> = ({ label, value, muted, select, tall }) => (
  <span className={ui.field}>{label}<span className={select ? ui.select : tall ? ui.textarea : ui.input} style={{ display: 'flex', alignItems: tall ? 'flex-start' : 'center', fontWeight: 400, color: muted ? 'var(--mp-muted)' : undefined }}>{value}</span></span>
);

const SamplePriceField: FC = () => {
  const currency = useMarketplaceCurrency();
  return <MockField label={currency ? t('sell.priceWithCurrency', { currency }) : t('sell.price')} value={formatNumber(180)} />;
};

export const AddListingMock: FC<Partial<AddListingReactProps>> = (props) => (
  <Root theme={props}>
    <div className={ui.narrow}>
      <div className={ui.pageHead}><div className={ui.stackSm}><span className={ui.eyebrow}><Icon name="tag" /> {t('sell.eyebrow')}</span><h1 className={ui.title}>{copy(props.heading, 'sell.heading')}</h1><p className={ui.lead}>{t('sell.introLive')}</p></div></div>
      <div className={ui.card}>
        <section className={ui.formSection}>
          <div className={ui.formSectionHead}><h2>{copy(props.photosHeading, 'sell.photos')}</h2><span className={ui.hint}>{t('sell.photosHint', { max: 12 })}</span></div>
          <div className={ui.previews}>{[0, 3, 6].map((index, position) => <span key={index} className={ui.preview}><Photo index={index} style={{ width: '100%', height: '100%', borderRadius: 'var(--mp-radius-sm)' }} />{position === 0 ? <span className={ui.coverTag}>{t('sell.cover')}</span> : null}</span>)}
            <span className={ui.dropzone} style={{ aspectRatio: '1', padding: 8 }}><Icon name="camera" /><strong>{copy(props.addPhotos, 'sell.addPhotos')}</strong></span>
          </div>
        </section>
        <section className={ui.formSection}>
          <div className={ui.formSectionHead}><h2>{copy(props.detailsHeading, 'detail.details')}</h2><span className={ui.hint}>{t('sell.detailsHint')}</span></div>
          <MockField label={copy(props.itemName, 'sell.itemName')} value={t('preview.sample.armchair')} />
          <div className={ui.formGrid}><SamplePriceField /></div>
          <div className={ui.formGrid}><MockField label={t('sell.category')} value={t('category.home-garden-furniture')} select /><span data-condition=""><MockField label={t('sell.condition')} value={t('condition.LIKE_NEW')} select /></span></div>
          <span className={ui.field}>{copy(props.descriptionLabel, 'sell.description')}
            <span className={ui.richEditor}>
              <span className={ui.richToolbar} role="toolbar" aria-label={t('sell.descriptionToolbar')}>
                <span className={ui.richButton} aria-label={t('editor.bold')} title={t('editor.bold')}><strong>B</strong></span>
                <span className={ui.richButton} aria-label={t('editor.italic')} title={t('editor.italic')}><em>I</em></span>
                <span className={ui.richButton} aria-label={t('editor.underline')} title={t('editor.underline')}><u>U</u></span>
                <span className={ui.richButton} aria-label={t('editor.bulletList')} title={t('editor.bulletList')}>• {t('editor.list')}</span>
                <span className={ui.richButton} aria-label={t('editor.orderedList')} title={t('editor.orderedList')}>1. {t('editor.list')}</span>
              </span>
              <span className={ui.richContent} style={{ display: 'block', color: 'var(--mp-muted)' }}>{t('sell.descriptionPlaceholder')}</span>
            </span>
          </span>
        </section>
        <section className={ui.formSection}>
          <div className={ui.formSectionHead}><h2>{copy(props.locationHeading, 'sell.locationSection')}</h2><span className={ui.hint}>{t('sell.locationHint')}</span></div>
          <div className={ui.formGrid}><MockField label={t('sell.city')} value="Brooklyn" /><MockField label={t('sell.country')} value={t('preview.country')} /></div>
          <MockField label={t('sell.delivery')} value={t('delivery.option.BOTH')} select />
        </section>
        <div className={ui.formFooter}>
          <span />
          <div className={ui.row}><span data-cancel="" className={`${ui.btn} ${ui.ghost}`}>{copy(props.cancelButton, 'common.cancel')}</span><span className={`${ui.btn} ${ui.primary} ${ui.large}`}>{copy(props.submitButton, 'sell.publish')}</span></div>
        </div>
      </div>
    </div>
  </Root>
);

// ───────────────────────────── Account hub ─────────────────────────────

export const AccountMock: FC<Partial<MarketplaceAccountReactProps>> = (props) => (
  <Root theme={props}>
    <div className={ui.pageHead}>
      <div className={ui.stackSm}><span className={ui.eyebrow}><Icon name="user" /> {copy(props.eyebrow, 'account.eyebrow')}</span><h1 className={ui.title}>{copy(props.heading, 'account.heading')}</h1></div>
      <div data-editor-section="actions" className={ui.row}><span data-browse="" className={ui.btn}><Icon name="store" />{copy(props.browseButton, 'common.browse')}</span><span data-sell="" className={`${ui.btn} ${ui.primary}`}><Icon name="plus" />{copy(props.createButton, 'common.createListing')}</span></div>
    </div>
    <div className={ui.tabs}>
      {([
        [props.showSellingTab, copy(props.sellingLabel, 'account.tab.selling'), 'tag'],
        [props.showCartTab, copy(props.cartLabel, 'account.tab.cart'), 'cart'],
        [props.showOrdersTab, copy(props.ordersLabel, 'account.tab.orders'), 'receipt'],
        [props.showSavedTab, copy(props.savedLabel, 'account.tab.saved'), 'heart'],
        [props.showUpdatesTab, copy(props.updatesLabel, 'account.tab.updates'), 'bell'],
      ] as const).filter(([visible]) => visible !== false).map(([, label, name], index) => (
        <span key={name} className={ui.tab} aria-selected={index === 0}><Icon name={name} />{label}<span className={ui.tabCount}>{name === 'cart' ? 2 : ''}</span></span>
      ))}
    </div>
    {(props.showSellingTab !== false || props.showSavedTab !== false) && <Grid count={4} />}
  </Root>
);
