import { useEffect, useState } from 'react';
import { embeddedScripts } from '@wix/app-management';
import { HeartIcon, ShoppingCartIcon, WifiOffIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDate, formatPrice, indexListingsForSearch, loadPromotions, type AdminPromotion, type AdminSettings, type SettingsValues } from '../data';
import { currencyOptions } from '@/lib/currencies';
import type { StripeMode, StripePlatformSummary } from '@/lib/stripe';
import { Field, Panel, Section, Select, TextInput, Toggle } from '../ui';
import { PaymentsSettings } from './payments-settings';
import { t } from '@/lib/i18n';
import { toast } from 'sonner';
import { PROMOTION_DAYS, toPromotionDays } from '@/lib/promotions';

const SAVED_ITEMS_SCRIPT_ID = 'e3788192-b9b4-47fd-b198-abf9ebaf62fa';
const CART_BUTTON_SCRIPT_ID = 'f9b89e18-36df-4289-b4be-24c16638ae06';
const OFFLINE_BANNER_SCRIPT_ID = '1d448946-28fd-4a95-b3c8-5944b4c30643';

type Props = {
  settings: AdminSettings | null; siteCurrency: string; languageSaving: boolean; saving: boolean; onSave: (values: SettingsValues) => Promise<void>;
  stripe: StripePlatformSummary | null; stripeBusy: boolean; onConnectStripe: (secretKey: string, mode: StripeMode) => Promise<boolean>; onDisconnectStripe: () => Promise<void>;
};

/** Commission as typed: a number from 0 to 100 with at most two decimals, or null. */
function parseCommission(value: string): number | null {
  if (!value.trim()) return 0;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 && number <= 100 && Math.round(number * 100) === number * 100 ? number : null;
}

/** A price as typed: a positive number, or null. Empty is 0 (not set). */
function parsePrice(value: string): number | null {
  if (!value.trim()) return 0;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 && number <= 100000 ? number : null;
}

/** The last paid promotions, so the owner sees the feature being used. */
function RecentPromotions() {
  const [rows, setRows] = useState<AdminPromotion[] | null>(null);
  useEffect(() => { void loadPromotions(10).then(setRows).catch(() => setRows([])); }, []);
  if (!rows?.length) return null;
  return (
    <div className="space-y-1.5 border-t pt-4">
      <p className="text-sm font-medium">{t('dash.promo.recent')}</p>
      {rows.map((row) => (
        <div className="flex items-center justify-between gap-3 text-sm" key={row._id}>
          <span className="min-w-0 truncate">{row.listingTitle || t('listing.untitled')} <span className="text-muted-foreground">· {row.sellerName || t('common.seller')}</span></span>
          <span className="shrink-0 tabular-nums text-muted-foreground">{formatPrice({ price: row.amount ?? 0, currency: row.currency })} · {t('dash.promo.until', { date: formatDate(row.endsAt) })}</span>
        </div>
      ))}
    </div>
  );
}

/** Rebuilds the typo-tolerant search keys of listings where they are missing or out of date. */
function SearchIndexPanel() {
  const [busy, setBusy] = useState(false);
  async function rebuild() {
    setBusy(true);
    try { toast.success(t('dash.search.done', { count: await indexListingsForSearch() })); }
    catch { toast.error(t('dash.search.failed')); }
    finally { setBusy(false); }
  }
  return (
    <Panel title={t('dash.search.title')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-md text-sm text-muted-foreground">{t('dash.search.hint')}</p>
        <Button disabled={busy} onClick={() => void rebuild()} type="button" variant="outline">{busy ? t('dash.search.rebuilding') : t('dash.search.rebuild')}</Button>
      </div>
    </Panel>
  );
}

export function SettingsSection({ settings, siteCurrency, languageSaving, saving, onSave, stripe, stripeBusy, onConnectStripe, onDisconnectStripe }: Props) {
  const [installingSavedItems, setInstallingSavedItems] = useState(false);
  const [installingCartButton, setInstallingCartButton] = useState(false);
  const [installingOfflineBanner, setInstallingOfflineBanner] = useState(false);
  const savedApproval = settings?.requireApproval === true;
  const savedSellerApproval = settings?.requireSellerApproval !== false;
  const savedStripeRequired = settings?.requireStripeOnboarding !== false;
  const savedCommission = String(settings?.commissionPercent ?? 0);
  const savedCurrency = settings?.defaultCurrency ?? '';
  const savedPromotions = settings?.promotionsEnabled === true;
  const savedPromotionPrice = String(settings?.promotionPrice ?? 0);
  const savedPromotionDays = String(toPromotionDays(settings?.promotionDays));
  const [requireApproval, setRequireApproval] = useState(savedApproval);
  const [requireSellerApproval, setRequireSellerApproval] = useState(savedSellerApproval);
  const [requireStripe, setRequireStripe] = useState(savedStripeRequired);
  const [commission, setCommission] = useState(savedCommission);
  const [currency, setCurrency] = useState(savedCurrency);
  const [promotions, setPromotions] = useState(savedPromotions);
  const [promotionPrice, setPromotionPrice] = useState(savedPromotionPrice);
  const [promotionDays, setPromotionDays] = useState(savedPromotionDays);

  const reset = () => {
    setRequireApproval(savedApproval);
    setRequireSellerApproval(savedSellerApproval);
    setRequireStripe(savedStripeRequired);
    setCommission(savedCommission);
    setCurrency(savedCurrency);
    setPromotions(savedPromotions);
    setPromotionPrice(savedPromotionPrice);
    setPromotionDays(savedPromotionDays);
  };
  useEffect(reset, [savedApproval, savedSellerApproval, savedStripeRequired, savedCommission, savedCurrency, savedPromotions, savedPromotionPrice, savedPromotionDays]);

  const commissionValue = parseCommission(commission);
  const priceValue = parsePrice(promotionPrice);
  const daysValue = Number(promotionDays);
  const daysValid = Number.isInteger(daysValue) && daysValue >= PROMOTION_DAYS.min && daysValue <= PROMOTION_DAYS.max;
  // Promotions need a price to charge.
  const promotionInvalid = priceValue === null || !daysValid || (promotions && !priceValue);
  const dirty = requireApproval !== savedApproval || requireSellerApproval !== savedSellerApproval || requireStripe !== savedStripeRequired
    || commissionValue !== Number(savedCommission) || currency !== savedCurrency
    || promotions !== savedPromotions || priceValue !== Number(savedPromotionPrice) || promotionDays !== savedPromotionDays;
  const connected = Boolean(stripe?.configured);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (languageSaving || saving || !dirty || commissionValue === null || promotionInvalid || priceValue === null) return;
    await onSave({
      requireApproval, requireSellerApproval, requireStripeOnboarding: requireStripe, commissionPercent: commissionValue, defaultCurrency: currency,
      promotionsEnabled: promotions, promotionPrice: priceValue, promotionDays: daysValue,
    });
  }

  async function installSavedItems() {
    setInstallingSavedItems(true);
    try {
      await embeddedScripts.embedScript({ parameters: { enabled: 'true' } }, { componentId: SAVED_ITEMS_SCRIPT_ID });
      toast.success('Favourites button added to your site.');
    } catch (error) {
      console.error('Unable to add the saved items script', error);
      toast.error('Could not add the favourites button. Check the embedded script permission in Wix Dev Center.');
    } finally { setInstallingSavedItems(false); }
  }

  async function installCartButton() {
    setInstallingCartButton(true);
    try {
      await embeddedScripts.embedScript({ parameters: { enabled: 'true' } }, { componentId: CART_BUTTON_SCRIPT_ID });
      toast.success('Cart button added to your site.');
    } catch (error) {
      console.error('Unable to add the cart button script', error);
      toast.error('Could not add the cart button. Check the embedded script permission in Wix Dev Center.');
    } finally { setInstallingCartButton(false); }
  }

  async function installOfflineBanner() {
    setInstallingOfflineBanner(true);
    try {
      await embeddedScripts.embedScript({ parameters: { enabled: 'true' } }, { componentId: OFFLINE_BANNER_SCRIPT_ID });
      toast.success('Offline notice added to your site.');
    } catch (error) {
      console.error('Unable to add the offline banner script', error);
      toast.error('Could not add the offline notice. Check the embedded script permission in Wix Dev Center.');
    } finally { setInstallingOfflineBanner(false); }
  }

  return (
    <Section description={t('dash.settings.description')} title={t('dash.nav.settings')}>
      <form className="max-w-2xl space-y-6" onSubmit={(event) => void submit(event)}>
        <Panel title={t('dash.settings.moderation')}>
          <div className="flex items-start justify-between gap-6 border-b pb-5 mb-5">
            <div>
              <p className="text-sm font-medium">{t('dash.settings.sellerApproval')}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t('dash.settings.sellerApprovalHint')}</p>
            </div>
            <Toggle checked={requireSellerApproval} label={t('dash.settings.sellerApproval')} onChange={setRequireSellerApproval} />
          </div>
          <div className="flex items-start justify-between gap-6 border-b pb-5 mb-5">
            <div>
              <p className="text-sm font-medium">{t('dash.settings.stripeRequired')}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t(connected ? 'dash.settings.stripeRequiredHint' : 'dash.settings.stripeRequiredOff')}</p>
            </div>
            <Toggle checked={connected && requireStripe} disabled={!connected} label={t('dash.settings.stripeRequired')} onChange={setRequireStripe} />
          </div>
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="text-sm font-medium">{t('dash.settings.listingApproval')}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t('dash.settings.listingApprovalHint')}</p>
            </div>
            <Toggle checked={requireApproval} label={t('dash.settings.listingApproval')} onChange={setRequireApproval} />
          </div>
        </Panel>
        <Panel title={t('dash.settings.pricing')}>
          <div className="space-y-5">
            <Field label={t('dash.settings.currency')}
              hint={t('dash.settings.currencyHint')}>
              <Select aria-label={t('dash.settings.currency')} className="sm:w-80" onValueChange={setCurrency} value={currency}
                options={[
                  { value: '', label: siteCurrency ? t('dash.settings.siteCurrencyCode', { currency: siteCurrency }) : t('dash.settings.siteCurrency') },
                  // Keep a saved code selectable even if this browser doesn't list it.
                  ...(currency && !currencyOptions().some((option) => option.code === currency) ? [{ value: currency, label: currency }] : []),
                  ...currencyOptions().map((option) => ({ value: option.code, label: option.label })),
                ]} />
            </Field>
            <Field error={commissionValue === null ? t('dash.settings.commissionInvalid') : undefined} hint={t('dash.settings.commissionHint')} label={t('dash.settings.commission')}>
              <div className="flex items-center gap-2">
                <TextInput className="w-28" inputMode="decimal" max={100} min={0} onChange={(event) => setCommission(event.target.value)} step="0.01" type="number" value={commission} />
                <span className="text-sm text-muted-foreground">%</span>
              </div>
            </Field>
          </div>
        </Panel>
        <Panel title={t('dash.promo.title')}>
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-6">
              <div>
                <p className="text-sm font-medium">{t('dash.promo.enable')}</p>
                <p className="mt-1 text-sm text-muted-foreground">{t(connected ? 'dash.promo.enableHint' : 'dash.promo.needsStripe')}</p>
              </div>
              <Toggle checked={promotions} disabled={!connected && !promotions} label={t('dash.promo.enable')} onChange={setPromotions} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field error={priceValue === null || (promotions && !priceValue) ? t('dash.promo.priceInvalid') : undefined} hint={t('dash.promo.priceHint', { currency: currency || siteCurrency || '—' })} label={t('dash.promo.price')}>
                <TextInput className="w-36" inputMode="decimal" min={0} onChange={(event) => setPromotionPrice(event.target.value)} step="0.01" type="number" value={promotionPrice} />
              </Field>
              <Field error={daysValid ? undefined : t('dash.promo.daysInvalid', { min: PROMOTION_DAYS.min, max: PROMOTION_DAYS.max })} hint={t('dash.promo.daysHint')} label={t('dash.promo.days')}>
                <TextInput className="w-28" inputMode="numeric" max={PROMOTION_DAYS.max} min={PROMOTION_DAYS.min} onChange={(event) => setPromotionDays(event.target.value)} step="1" type="number" value={promotionDays} />
              </Field>
            </div>
            <RecentPromotions />
          </div>
        </Panel>
        <div className="flex gap-2">
          <Button disabled={!dirty || saving || languageSaving || commissionValue === null || promotionInvalid} type="submit">{saving ? t('dash.saving') : t('dash.settings.save')}</Button>
          {dirty ? <Button onClick={reset} type="button" variant="ghost">{t('dash.settings.discard')}</Button> : null}
        </div>
      </form>
      <div className="max-w-2xl">
        <PaymentsSettings busy={stripeBusy} onConnect={onConnectStripe} onDisconnect={onDisconnectStripe} platform={stripe} />
      </div>
      <div className="max-w-2xl">
        <SearchIndexPanel />
      </div>
      <div className="max-w-2xl">
        <Panel title="Favourites button">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-md text-sm text-muted-foreground">Add an animated heart button to your site. Visitors can open it to view or remove their favourites.</p>
            <Button disabled={installingSavedItems} onClick={() => void installSavedItems()} type="button" variant="outline"><HeartIcon />{installingSavedItems ? 'Adding…' : 'Add to site'}</Button>
          </div>
        </Panel>
      </div>
      <div className="max-w-2xl">
        <Panel title="Cart button">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-md text-sm text-muted-foreground">Add a floating cart button that shows the current item count and opens the marketplace cart.</p>
            <Button disabled={installingCartButton} onClick={() => void installCartButton()} type="button" variant="outline"><ShoppingCartIcon />{installingCartButton ? 'Adding…' : 'Add to site'}</Button>
          </div>
        </Panel>
      </div>
      <div className="max-w-2xl">
        <Panel title="Offline notice">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-md text-sm text-muted-foreground">Show a bar at the bottom of the page when a visitor loses their internet connection, and a short notice when it comes back.</p>
            <Button disabled={installingOfflineBanner} onClick={() => void installOfflineBanner()} type="button" variant="outline"><WifiOffIcon />{installingOfflineBanner ? 'Adding…' : 'Add to site'}</Button>
          </div>
        </Panel>
      </div>
    </Section>
  );
}
