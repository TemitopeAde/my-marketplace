import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { AdminSettings, SettingsValues } from '../data';
import { currencyOptions } from '@/lib/currencies';
import { Field, Panel, Section, Select, Toggle } from '../ui';
import { t } from '@/lib/i18n';

type Props = { settings: AdminSettings | null; siteCurrency: string; onSave: (values: SettingsValues) => Promise<void> };

export function SettingsSection({ settings, siteCurrency, onSave }: Props) {
  const [requireApproval, setRequireApproval] = useState(settings?.requireApproval === true);
  const [requireSellerApproval, setRequireSellerApproval] = useState(settings?.requireSellerApproval !== false);
  const [currency, setCurrency] = useState(settings?.defaultCurrency ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRequireApproval(settings?.requireApproval === true);
    setRequireSellerApproval(settings?.requireSellerApproval !== false);
    setCurrency(settings?.defaultCurrency ?? '');
  }, [settings]);

  const dirty = requireApproval !== (settings?.requireApproval === true) || requireSellerApproval !== (settings?.requireSellerApproval !== false) || currency !== (settings?.defaultCurrency ?? '');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try { await onSave({ requireApproval, requireSellerApproval, defaultCurrency: currency }); } finally { setSaving(false); }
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
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="text-sm font-medium">{t('dash.settings.listingApproval')}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t('dash.settings.listingApprovalHint')}</p>
            </div>
            <Toggle checked={requireApproval} label={t('dash.settings.listingApproval')} onChange={setRequireApproval} />
          </div>
        </Panel>
        <Panel title={t('dash.settings.pricing')}>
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
        </Panel>
        <div className="flex gap-2">
          <Button disabled={!dirty || saving} type="submit">{saving ? t('dash.saving') : t('dash.settings.save')}</Button>
          {dirty ? <Button onClick={() => { setRequireApproval(settings?.requireApproval === true); setRequireSellerApproval(settings?.requireSellerApproval !== false); setCurrency(settings?.defaultCurrency ?? ''); }} type="button" variant="ghost">{t('dash.settings.discard')}</Button> : null}
        </div>
      </form>
    </Section>
  );
}
