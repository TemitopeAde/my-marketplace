/**
 * Static mockups shown in the Wix editor for each marketplace component. They use the same
 * design system as the live widgets, with sample data, so site owners see the real look
 * (and their theme and copy edits) while designing the page.
 */
import React from 'react';
import type { CSSProperties, FC, ReactNode } from 'react';
import ui from '../../../lib/marketplace-ui.module.css';
import { iconPaths, type IconName } from '../../../lib/icons';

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

const Root: FC<{ theme: ThemeProps; children: ReactNode }> = ({ theme, children }) => (
  <div className={ui.mpRoot} data-widget-root="" style={{ ...themeStyle(theme), pointerEvents: 'none' }}><div className={ui.inner}>{children}</div></div>
);

/** Soft gradient "photos" so the mockups look finished without loading remote images. */
const SAMPLE_ITEMS = [
  { title: 'Mid-century armchair', price: '$180', city: 'Brooklyn', colors: ['#fde68a', '#f59e0b'], icon: 'store' as IconName },
  { title: 'Road bike, 54cm frame', price: '$420', city: 'Queens', colors: ['#bfdbfe', '#3b82f6'], icon: 'truck' as IconName },
  { title: 'Vintage film camera', price: '$95', city: 'Manhattan', colors: ['#fbcfe8', '#ec4899'], icon: 'camera' as IconName },
  { title: 'Oak dining table', price: '$350', city: 'Jersey City', colors: ['#bbf7d0', '#10b981'], icon: 'grid' as IconName },
  { title: 'Wireless headphones', price: '$60', city: 'Hoboken', colors: ['#ddd6fe', '#8b5cf6'], icon: 'sparkle' as IconName },
  { title: 'Ceramic plant pots (set)', price: 'Free', city: 'Bronx', colors: ['#fed7aa', '#f97316'], icon: 'image' as IconName },
  { title: 'Standing desk', price: '$240', city: 'Brooklyn', colors: ['#a5f3fc', '#06b6d4'], icon: 'chart' as IconName },
  { title: 'Kids’ scooter', price: '$35', city: 'Queens', colors: ['#fecaca', '#ef4444'], icon: 'tag' as IconName },
];

const Photo: FC<{ index: number; style?: CSSProperties; className?: string }> = ({ index, style, className }) => {
  const item = SAMPLE_ITEMS[index % SAMPLE_ITEMS.length];
  return (
    <span className={className} style={{ display: 'grid', placeItems: 'center', color: 'rgb(255 255 255 / 85%)', background: `linear-gradient(135deg, ${item.colors[0]}, ${item.colors[1]})`, ...style }}>
      <Icon name={item.icon} style={{ width: '34%', height: '34%', maxWidth: 72, maxHeight: 72, strokeWidth: 1.5 }} />
    </span>
  );
};

const Tile: FC<{ index: number; saved?: boolean; badge?: ReactNode }> = ({ index, saved, badge }) => {
  const item = SAMPLE_ITEMS[index % SAMPLE_ITEMS.length];
  return (
    <article className={ui.tile}>
      <span className={ui.tileLink}>
        <span className={ui.tileMedia}><Photo index={index} className={ui.tileImage} />{badge ? <span className={ui.tileBadge}>{badge}</span> : null}</span>
        <span className={ui.tileBody}>
          <span className={ui.tilePrice}>{item.price}</span>
          <span className={ui.tileTitle}>{item.title}</span>
          <span className={ui.tileMeta}><Icon name="pin" /><span>{item.city} · {2 + index} km</span></span>
        </span>
      </span>
      <span className={ui.heart} aria-pressed={saved ? 'true' : 'false'}><Icon name="heart" /></span>
    </article>
  );
};

const Grid: FC<{ count: number; offset?: number }> = ({ count, offset = 0 }) => (
  <div className={ui.grid}>{Array.from({ length: count }, (_, index) => <Tile key={index} index={index + offset} saved={index === 1} badge={index === 2 ? <span className={`${ui.pill} ${ui.pillPending}`}>Sale pending</span> : undefined} />)}</div>
);

const Avatar: FC<{ name: string; large?: boolean }> = ({ name, large }) => <span className={`${ui.avatar} ${large ? ui.avatarLarge : ''}`}>{name[0]}</span>;

// ───────────────────────────── Browse ─────────────────────────────

export const MarketplaceMock: FC<ThemeProps & { heading: string; searchPlaceholder: string; createButton: string; inboxButton: string; accountButton: string }> = (props) => (
  <Root theme={props}>
    <header className={ui.hero}>
      <div className={ui.heroTop}>
        <div className={ui.stackSm}>
          <span className={ui.eyebrow} style={{ color: 'rgb(255 255 255 / 85%)' }}><Icon name="store" /> Marketplace</span>
          <h1 className={ui.heroTitle}>Buy and sell in your community</h1>
        </div>
        <div className={ui.heroActions}>
          <span className={`${ui.btn} ${ui.iconBtn}`}><Icon name="message" />{props.inboxButton}<span className={ui.badgeCount}>2</span></span>
          <span className={ui.btn}><Icon name="tag" />{props.accountButton}</span>
          <span className={`${ui.btn} ${ui.primary}`}><Icon name="plus" />{props.createButton}</span>
        </div>
      </div>
      <div className={ui.heroSearch}>
        <span className={ui.withIcon}><Icon name="search" /><span className={ui.input} style={{ display: 'flex', alignItems: 'center', color: 'var(--mp-muted)' }}>{props.searchPlaceholder}</span></span>
        <span className={`${ui.btn} ${ui.primary}`}>Search</span>
      </div>
    </header>
    <div className={ui.chips}>
      {['All', 'Free stuff', 'Furniture', 'Electronics', 'Vehicles', 'Home & garden', 'Fashion', 'Sports'].map((label, index) => <span key={label} className={ui.chip} aria-pressed={index === 0 ? 'true' : 'false'}>{label}</span>)}
    </div>
    <div className={`${ui.card} ${ui.filterBar}`}>
      <span className={ui.withIcon}><Icon name="pin" /><span className={ui.input} style={{ display: 'flex', alignItems: 'center', color: 'var(--mp-muted)' }}>City or area</span></span>
      <span className={ui.select} style={{ display: 'flex', alignItems: 'center' }}>Within 25 km</span>
      <span className={`${ui.btn} ${ui.ghost}`}><Icon name="locate" />Near me</span>
      <span className={ui.filterSep} />
      <span className={ui.select} style={{ display: 'flex', alignItems: 'center' }}>Any condition</span>
      <span className={ui.select} style={{ display: 'flex', alignItems: 'center' }}>Newest first</span>
    </div>
    <div className={ui.sectionHead}><h2 className={ui.sectionTitle}>{props.heading}</h2></div>
    <Grid count={8} />
  </Root>
);

// ───────────────────────────── Listing detail ─────────────────────────────

export const ListingDetailMock: FC<ThemeProps & { backButton: string; contactButton: string; saveButton: string; reportButton: string }> = (props) => (
  <Root theme={props}>
    <span className={ui.backLink}><Icon name="back" />{props.backButton}</span>
    <div className={ui.detail}>
      <div className={ui.stack} style={{ gap: 20 }}>
        <div className={ui.gallery}>
          <Photo index={0} className={ui.mainImage} />
          <div className={ui.thumbs}>{[0, 3, 6, 1].map((index, position) => <span key={index} className={ui.thumb} aria-pressed={position === 0 ? 'true' : 'false'}><Photo index={index} style={{ width: '100%', height: '100%' }} /></span>)}</div>
        </div>
        <div className={`${ui.card} ${ui.pad} ${ui.stack}`}>
          <h2 className={ui.sectionTitle}>Details</h2>
          <dl className={ui.specs}>
            <div><dt>Condition</dt><dd>Used – like new</dd></div>
            <div><dt>Category</dt><dd><a>Furniture</a></dd></div>
            <div><dt>Delivery</dt><dd>Pickup or shipping</dd></div>
          </dl>
          <p className={ui.description}>Solid walnut frame with the original upholstery, kept in a smoke-free home. Minor wear on one armrest, shown in the last photo. Pickup in Brooklyn or I can ship within the city.</p>
        </div>
      </div>
      <aside className={ui.stack}>
        <div className={`${ui.card} ${ui.padLg} ${ui.stack}`}>
          <div className={ui.stackSm}>
            <h1 className={ui.title}>Mid-century armchair</h1>
            <p className={ui.price}>$180</p>
          </div>
          <div className={ui.metaLine}><span><Icon name="clock" />Listed 2 days ago</span><span><Icon name="pin" />Brooklyn, NY</span></div>
          <hr className={ui.divider} />
          <div className={ui.stack} style={{ gap: 10 }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="message" /> Message the seller</strong>
            <div className={ui.row} style={{ gap: 6 }}>{['Is this still available?', 'Is the price negotiable?'].map((text) => <span key={text} className={ui.chip} style={{ fontSize: '.8em', padding: '6px 11px', boxShadow: 'none' }}>{text}</span>)}</div>
            <span className={ui.textarea} style={{ display: 'block', minHeight: 84 }}>Hi, is this still available?</span>
            <span className={`${ui.btn} ${ui.primary} ${ui.block} ${ui.large}`}><Icon name="send" />{props.contactButton}</span>
          </div>
          <div className={ui.row} style={{ gap: 6 }}>
            <span className={`${ui.btn} ${ui.small}`}><Icon name="heart" />{props.saveButton}</span>
            <span className={`${ui.btn} ${ui.small}`}><Icon name="share" />Share</span>
            <span className={`${ui.btn} ${ui.small} ${ui.ghost}`} style={{ marginLeft: 'auto' }}><Icon name="flag" />{props.reportButton}</span>
          </div>
        </div>
        <div className={`${ui.card} ${ui.pad} ${ui.stack}`}>
          <span className={ui.eyebrow}>Seller</span>
          <span className={ui.sellerCard}><Avatar name="Maya Chen" /><span className={ui.stackSm} style={{ gap: 2, flex: 1 }}><strong>Maya Chen</strong><span className={ui.muted}><span className={ui.stars}>★</span> 4.9 (38) · Joined 2021</span></span><Icon name="next" /></span>
        </div>
        <div className={ui.trust}><Icon name="shield" /><span>Meet in a public place, check the item before paying, and never send money in advance.</span></div>
      </aside>
    </div>
  </Root>
);

// ───────────────────────────── Seller profile ─────────────────────────────

export const SellerProfileMock: FC<ThemeProps & { backButton: string; listingsHeading: string; reviewsHeading: string }> = (props) => (
  <Root theme={props}>
    <span className={ui.backLink}><Icon name="back" />{props.backButton}</span>
    <div className={`${ui.card} ${ui.profile}`}>
      <div className={ui.profileBanner} />
      <div className={ui.profileBody}>
        <Avatar name="Maya Chen" large />
        <div className={ui.profileInfo}>
          <h1 className={ui.title}>Maya Chen</h1>
          <div className={ui.metaLine}><span><span className={ui.stars}>★★★★★</span><strong style={{ color: 'var(--mp-text)' }}>4.9</strong> (38 ratings)</span><span><Icon name="pin" />Brooklyn</span></div>
          <p style={{ maxWidth: 640 }}>Designer clearing out my studio. Fast replies, easy pickup near the Bedford L stop.</p>
        </div>
      </div>
      <div className={ui.statStrip}>
        <div><span className={ui.muted}>Rating</span><strong>4.9 ★</strong></div>
        <div><span className={ui.muted}>Active listings</span><strong>12</strong></div>
        <div><span className={ui.muted}>Items sold</span><strong>57</strong></div>
        <div><span className={ui.muted}>Member since</span><strong>Mar 2021</strong></div>
      </div>
    </div>
    <div className={ui.sectionHead}><h2 className={ui.sectionTitle}>{props.listingsHeading}</h2></div>
    <Grid count={4} offset={2} />
    <div className={ui.sectionHead}><h2 className={ui.sectionTitle}>{props.reviewsHeading}</h2></div>
    <div className={ui.card}>
      {[['Jordan P.', 'Super easy pickup and the chair was exactly as described.', '1 week ago'], ['Sam R.', 'Friendly seller, quick to reply. Would buy again.', '3 weeks ago']].map(([name, text, when]) => (
        <div key={name} className={`${ui.pad} ${ui.review}`} style={{ borderBottom: '1px solid var(--mp-border)' }}>
          <div className={ui.reviewHead}><Avatar name={name} /><div className={ui.stackSm} style={{ gap: 0, flex: 1 }}><strong>{name}</strong><span className={ui.muted}>{when}</span></div><span className={ui.stars}>★★★★★</span></div>
          <p>{text}</p>
        </div>
      ))}
    </div>
  </Root>
);

// ───────────────────────────── Sell form ─────────────────────────────

const MockField: FC<{ label: string; value: string; muted?: boolean; select?: boolean; tall?: boolean }> = ({ label, value, muted, select, tall }) => (
  <span className={ui.field}>{label}<span className={select ? ui.select : tall ? ui.textarea : ui.input} style={{ display: 'flex', alignItems: tall ? 'flex-start' : 'center', fontWeight: 400, color: muted ? 'var(--mp-muted)' : undefined }}>{value}</span></span>
);

export const AddListingMock: FC<ThemeProps & { heading: string; submitButton: string; cancelButton: string }> = (props) => (
  <Root theme={props}>
    <div className={ui.narrow}>
      <div className={ui.pageHead}><div className={ui.stackSm}><span className={ui.eyebrow}><Icon name="tag" /> Sell an item</span><h1 className={ui.title}>{props.heading}</h1><p className={ui.lead}>Your listing appears in the marketplace as soon as you publish it.</p></div></div>
      <div className={ui.card}>
        <section className={ui.formSection}>
          <div className={ui.formSectionHead}><h2>Photos</h2><span className={ui.hint}>Add up to 12 photos. The first one is the cover.</span></div>
          <div className={ui.previews}>{[0, 3, 6].map((index, position) => <span key={index} className={ui.preview}><Photo index={index} style={{ width: '100%', height: '100%', borderRadius: 'var(--mp-radius-sm)' }} />{position === 0 ? <span className={ui.coverTag}>Cover</span> : null}</span>)}
            <span className={ui.dropzone} style={{ aspectRatio: '1', padding: 8 }}><Icon name="camera" /><strong>Add</strong></span>
          </div>
        </section>
        <section className={ui.formSection}>
          <div className={ui.formSectionHead}><h2>Details</h2><span className={ui.hint}>Clear titles and honest descriptions sell faster.</span></div>
          <MockField label="Title" value="Mid-century armchair" />
          <div className={ui.formGrid}><MockField label="Price" value="180" /><MockField label="Currency" value="USD" /></div>
          <div className={ui.formGrid}><MockField label="Category" value="Furniture" select /><MockField label="Condition" value="Used – like new" select /></div>
          <MockField label="Description" value="Describe the item: brand, size, age, any flaws." muted tall />
        </section>
        <section className={ui.formSection}>
          <div className={ui.formSectionHead}><h2>Location & delivery</h2><span className={ui.hint}>Only an approximate area is shown to buyers.</span></div>
          <div className={ui.formGrid}><MockField label="City" value="Brooklyn" /><MockField label="Country" value="United States" /></div>
          <MockField label="Delivery" value="Pickup or shipping" select />
        </section>
        <div className={ui.formFooter}>
          <span />
          <div className={ui.row}><span className={`${ui.btn} ${ui.ghost}`}>{props.cancelButton}</span><span className={`${ui.btn} ${ui.primary} ${ui.large}`}>{props.submitButton}</span></div>
        </div>
      </div>
    </div>
  </Root>
);

// ───────────────────────────── Account hub ─────────────────────────────

export const AccountMock: FC<ThemeProps & { heading: string; browseButton: string; createButton: string }> = (props) => (
  <Root theme={props}>
    <div className={ui.pageHead}>
      <div className={ui.stackSm}><span className={ui.eyebrow}><Icon name="user" /> Account</span><h1 className={ui.title}>{props.heading}</h1></div>
      <div className={ui.row}><span className={ui.btn}><Icon name="store" />{props.browseButton}</span><span className={`${ui.btn} ${ui.primary}`}><Icon name="plus" />{props.createButton}</span></div>
    </div>
    <div className={ui.tabs}>
      {([['Inbox', 'inbox', '2'], ['Selling', 'tag', ''], ['Saved', 'heart', ''], ['Updates', 'bell', '']] as [string, IconName, string][]).map(([label, name, count], index) => (
        <span key={label} className={ui.tab} aria-selected={index === 0 ? 'true' : 'false'}><Icon name={name} />{label}<span className={ui.tabCount}>{count}</span></span>
      ))}
    </div>
    <div className={`${ui.card} ${ui.inbox}`} style={{ minHeight: 440 }}>
      <div className={ui.threadList}>
        {[['Jordan P.', 'Mid-century armchair', 'Is this still available?', '2m', true], ['Sam R.', 'Road bike', 'You: Sure, Saturday works.', '1h', false], ['Alex K.', 'Film camera', 'Thanks, picked it up!', '1d', false]].map(([name, item, preview, when, unread], index) => (
          <span key={String(name)} className={`${ui.threadItem} ${unread ? ui.unread : ''}`} aria-current={index === 0 ? 'true' : 'false'}>
            <Photo index={index * 3} className={ui.threadThumb} />
            <span className={ui.threadText}><strong>{name} · {item}</strong><span className={ui.threadPreview}>{preview}</span><span className={ui.threadMeta}>Selling · {when} ago</span></span>
            {unread ? <span className={ui.dot} /> : null}
          </span>
        ))}
      </div>
      <div className={ui.thread} style={{ minHeight: 440 }}>
        <div className={ui.threadHeader}>
          <Photo index={0} className={ui.threadThumb} style={{ width: 44, height: 44 }} />
          <div className={ui.threadText}><strong>Mid-century armchair</strong><span className={ui.muted}>Buyer: Jordan P.</span></div>
          <span className={`${ui.btn} ${ui.small}`}><Icon name="eye" />View listing</span>
        </div>
        <div className={ui.messages}>
          <div className={ui.bubble}>Hi! Is this still available?</div>
          <div className={`${ui.bubble} ${ui.mine}`}>Yes it is. Want to come see it this weekend?</div>
          <div className={ui.bubble}>Saturday morning works for me.</div>
          <span className={ui.bubbleMeta}>Seen · just now</span>
        </div>
        <div className={ui.composer}><span className={ui.input} style={{ display: 'flex', alignItems: 'center', color: 'var(--mp-muted)' }}>Type a message…</span><span className={`${ui.btn} ${ui.primary}`}><Icon name="send" />Send</span></div>
      </div>
    </div>
  </Root>
);
