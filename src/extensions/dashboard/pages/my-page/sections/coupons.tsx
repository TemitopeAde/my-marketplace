import { useEffect, useMemo, useState } from 'react';
import { PlusIcon, TicketPercentIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { MARKETPLACE_SELLER_ID } from '@/lib/commerce';
import { couponStatus, type Coupon } from '@/lib/coupons';
import { formatDate, formatPrice, t } from '@/lib/i18n';
import { adminApi, errorMessage, type AdminCategory, type AdminListing } from '../data';
import { Empty, Panel, Section, TableSkeleton, TextInput } from '../ui';
import { CouponEditor, type Targets } from './coupon-editor';

type Props = { categories: AdminCategory[]; listings: AdminListing[]; currency: string };
const endpoint = '/api/admin/coupons';
const blank: Coupon = {
  code: '', version: '', startsAt: null, expiresAt: null, active: true, reserved: 0, uses: 0, maxUses: 0,
  rules: { kind: 'PERCENT', value: 10, currency: '', minimum: 0, maximum: 0, scope: 'ALL', target: '', perBuyer: 0 },
};
const labels = {
  active: 'dash.coupons.active', scheduled: 'dash.coupons.scheduled', paused: 'discount.paused',
  expired: 'discount.expired', usedUp: 'discount.usedUp',
} as const;

function describe(coupon: Coupon, targets: Targets) {
  const { rules } = coupon;
  const amount = (value: number) => formatPrice(value, rules.currency);
  const target = targets[rules.scope].find(entry => entry.value === rules.target)?.label || rules.target;
  return [
    rules.kind === 'FIXED' ? amount(rules.value) : t('discount.percentOff', { percent: rules.value }),
    target || t('dash.coupons.all'),
    rules.kind === 'PERCENT' && rules.currency,
    rules.minimum && t('dash.coupons.minimum') + ' ' + amount(rules.minimum),
    rules.maximum && t('dash.coupons.maximum') + ' ' + amount(rules.maximum),
    rules.perBuyer && t('dash.coupons.perBuyer', { count: rules.perBuyer }),
    coupon.startsAt && formatDate(coupon.startsAt, { dateStyle: 'medium', timeZone: 'UTC' }),
    coupon.expiresAt && t('discount.endsOn', { date: formatDate(coupon.expiresAt, { dateStyle: 'medium', timeZone: 'UTC' }) }),
  ].filter(Boolean).join(' · ');
}

export function CouponsSection({ categories, listings, currency }: Props) {
  const [coupons, setCoupons] = useState<Coupon[] | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [editor, setEditor] = useState<Coupon | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  useEffect(() => {
    let current = true;
    setError('');
    void adminApi<{ coupons: Coupon[] }>(endpoint).then(data => {
      if (current) setCoupons(data.coupons);
    }).catch(reason => { if (current) setError(errorMessage(reason, t('dash.coupons.loadError'))); });
    return () => { current = false; };
  }, [reload, listings]);

  const targets = useMemo<Targets>(() => {
    const sellers = new Map([[MARKETPLACE_SELLER_ID, t('common.marketplaceTeam')]]);
    for (const row of listings) if (row.sellerId && row.sellerId !== MARKETPLACE_SELLER_ID) sellers.set(row.sellerId, row.sellerName || row.sellerId);
    return {
      ALL: [],
      CATEGORY: categories.flatMap(c => c.slug ? [{ value: c.slug, label: (c.parentSlug ? c.parentSlug + ' / ' : '') + (c.title || c.slug) }] : []),
      SELLER: Array.from(sellers, ([value, label]) => ({ value, label })),
      LISTING: listings.map(row => ({ value: row._id, label: [row.title || row._id, row.sellerName].filter(Boolean).join(' · ') })),
    };
  }, [categories, listings]);

  async function save(coupon: Coupon) {
    setSaving(true);
    try {
      const body = { ...coupon, startsAt: coupon.startsAt?.slice(0, 10) || null, expiresAt: coupon.expiresAt?.slice(0, 10) || null };
      const { coupon: saved } = await adminApi<{ coupon: Coupon }>(endpoint, { method: 'POST', body });
      setCoupons(rows => [saved, ...(rows ?? []).filter(row => row.code !== saved.code)]);
      if (editor) { setEditor(null); setSearch(''); }
      toast.success(coupon.version ? t('common.saved') : t('discount.created', { code: saved.code }));
    } catch (reason) {
      toast.error(errorMessage(reason, t('dash.coupons.saveError')));
    } finally { setSaving(false); }
  }

  if (editor) return <CouponEditor coupon={editor} defaultCurrency={currency} targets={targets} saving={saving}
    onCancel={() => setEditor(null)} onSave={coupon => void save(coupon)} />;
  const rows = coupons?.filter(coupon => coupon.code.includes(search.trim().toUpperCase())) ?? [];
  return <Section title={t('dash.nav.coupons')} description={t('dash.coupons.description')}
    actions={<Button type="button" disabled={saving || !coupons} onClick={() => setEditor(blank)}><PlusIcon />{t('dash.coupons.new')}</Button>}>
    {error ? <Panel><p role="alert">{error}</p><Button type="button" onClick={() => setReload(n => n + 1)}>{t('common.tryAgain')}</Button></Panel>
      : !coupons ? <Panel padded={false}><TableSkeleton /></Panel>
      : <Panel padded={false}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <span className="text-sm font-medium">{t('dash.coupons.summary', {
            active: rows.filter(row => couponStatus(row) === 'active').length, total: rows.length, uses: rows.reduce((sum, row) => sum + row.uses, 0),
          })}</span>
          <TextInput type="search" className="sm:max-w-60" value={search} onChange={event => setSearch(event.target.value)}
            aria-label={t('dash.coupons.search')} placeholder={t('dash.coupons.search')} />
        </div>
        {!rows.length && <Empty icon={TicketPercentIcon}>{t(coupons.length ? 'dash.coupons.noMatch' : 'dash.coupons.empty')}</Empty>}
        {rows.map(coupon => {
          const status = couponStatus(coupon);
          return <div key={coupon.code} className="flex flex-wrap items-center gap-4 border-b p-4 text-sm last:border-0">
            <div className="min-w-52 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="font-mono text-base">{coupon.code}</strong>
                <span className={status === 'active' ? 'rounded bg-emerald-50 px-2 py-1 text-xs text-emerald-800' : 'rounded bg-muted px-2 py-1 text-xs'}>{t(labels[status])}</span>
              </div>
              <p className="text-muted-foreground">{describe(coupon, targets)}</p>
            </div>
            <div className="tabular-nums">
              {coupon.maxUses ? t('discount.usesOf', { uses: coupon.uses, max: coupon.maxUses }) : t('discount.uses', { count: coupon.uses })}
              {coupon.reserved > 0 && <p className="text-xs text-muted-foreground">{t('dash.coupons.reserved', { count: coupon.reserved })}</p>}
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={saving} onClick={() => setEditor(coupon)}>{t('common.edit')}</Button>
              <Button size="sm" variant="ghost" disabled={saving} onClick={() => void save({ ...coupon, active: !coupon.active })}>
                {t(coupon.active ? 'discount.pause' : 'discount.resume')}
              </Button>
            </div>
          </div>;
        })}
      </Panel>}
  </Section>;
}
