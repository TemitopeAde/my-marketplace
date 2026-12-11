import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { AdminSettings, SettingsValues } from '../data';
import { currencyOptions } from '@/lib/currencies';
import type { StripePlatformSummary } from '@/lib/stripe';
import { Field, Panel, Section, Select, TextInput, Toggle } from '../ui';
import { PaymentsSettings } from './payments-settings';
import { t } from '@/lib/i18n';

type Props = {
  settings: AdminSettings | null; siteCurrency: string; languageSaving: boolean; saving: boolean; onSave: (values: SettingsValues) => Promise<void>;
  stripe: StripePlatformSummary | null; stripeBusy: boolean; onConnectStripe: (secretKey: string) => Promise<boolean>; onDisconnectStripe: () => Promise<void>;
};

/** Commission as typed: a number from 0 to 100 with at most two decimals, or null. */
function parseCommission(value: string): number | null {
  if (!value.trim()) return 0;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 && number <= 100 && Math.round(number * 100) === number * 100 ? number : null;
}

export function SettingsSection({ settings, siteCurrency, languageSaving, saving, onSave, stripe, stripeBusy, onConnectStripe, onDisconnectStripe }: Props) {
  const savedApproval = settings?.requireApproval === true;
  const savedSellerApproval = settings?.requireSellerApproval !== false;
  const savedStripeRequired = settings?.requireStripeOnboarding !== false;
  const savedCommission = String(settings?.commissionPercent ?? 0);
  const savedCurrency = settings?.defaultCurrency ?? '';
  const [requireApproval, setRequireApproval] = useState(savedApproval);
  const [requireSellerApproval, setRequireSellerApproval] = useState(savedSellerApproval);
  const [requireStripe, setRequireStripe] = useState(savedStripeRequired);
  const [commission, setCommission] = useState(savedCommission);
  const [currency, setCurrency] = useState(savedCurrency);

  const reset = () => {
    setRequireApproval(savedApproval);
    setRequireSellerApproval(savedSellerApproval);
    setRequireStripe(savedStripeRequired);
    setCommission(savedCommission);
    setCurrency(savedCurrency);
  };
  useEffect(reset, [savedApproval, savedSellerApproval, savedStripeRequired, savedCommission, savedCurrency]);

  const commissionValue = parseCommission(commission);
  const dirty = requireApproval !== savedApproval || requireSellerApproval !== savedSellerApproval || requireStripe !== savedStripeRequired
    || commissionValue !== Number(savedCommission) || currency !== savedCurrency;
  const connected = Boolean(stripe?.configured);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (languageSaving || saving || !dirty || commissionValue === null) return;
    await onSave({ requireApproval, requireSellerApproval, requireStripeOnboarding: requireStripe, commissionPercent: commissionValue, defaultCurrency: currency });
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
        <div className="flex gap-2">
          <Button disabled={!dirty || saving || languageSaving || commissionValue === null} type="submit">{saving ? t('dash.saving') : t('dash.settings.save')}</Button>
          {dirty ? <Button onClick={reset} type="button" variant="ghost">{t('dash.settings.discard')}</Button> : null}
        </div>
      </form>
      <div className="max-w-2xl">
        <PaymentsSettings busy={stripeBusy} onConnect={onConnectStripe} onDisconnect={onDisconnectStripe} platform={stripe} />
      </div>
    </Section>
  );
}
