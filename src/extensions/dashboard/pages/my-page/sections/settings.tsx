import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { AdminSettings, SettingsValues } from '../data';
import { currencyOptions } from '@/lib/currencies';
import { Field, Panel, Section, Select, Toggle } from '../ui';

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
    <Section description="Rules that apply to every listing on the marketplace." title="Settings">
      <form className="max-w-2xl space-y-6" onSubmit={(event) => void submit(event)}>
        <Panel title="Moderation">
          <div className="flex items-start justify-between gap-6 border-b pb-5 mb-5">
            <div>
              <p className="text-sm font-medium">Require sellers to apply before posting</p>
              <p className="mt-1 text-sm text-muted-foreground">Members fill in a seller application and you approve or reject it under Seller applications. You get an email for each new application. Members who already have listings can keep posting.</p>
            </div>
            <Toggle checked={requireSellerApproval} label="Require sellers to apply before posting" onChange={setRequireSellerApproval} />
          </div>
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="text-sm font-medium">Require approval for new listings</p>
              <p className="mt-1 text-sm text-muted-foreground">New listings wait in the Pending queue until you approve them. When off, they go live immediately.</p>
            </div>
            <Toggle checked={requireApproval} label="Require approval for new listings" onChange={setRequireApproval} />
          </div>
        </Panel>
        <Panel title="Pricing">
          <Field label="Default currency"
            hint="Pre-filled on new listings. Sellers can still choose another currency. The site currency is set in Wix under Settings → Language & region.">
            <Select aria-label="Default currency" className="sm:w-80" onValueChange={setCurrency} value={currency}
              options={[
                { value: '', label: siteCurrency ? `Use site currency (${siteCurrency})` : 'Use site currency' },
                // Keep a saved code selectable even if this browser doesn't list it.
                ...(currency && !currencyOptions().some((option) => option.code === currency) ? [{ value: currency, label: currency }] : []),
                ...currencyOptions().map((option) => ({ value: option.code, label: option.label })),
              ]} />
          </Field>
        </Panel>
        <div className="flex gap-2">
          <Button disabled={!dirty || saving} type="submit">{saving ? 'Saving…' : 'Save settings'}</Button>
          {dirty ? <Button onClick={() => { setRequireApproval(settings?.requireApproval === true); setRequireSellerApproval(settings?.requireSellerApproval !== false); setCurrency(settings?.defaultCurrency ?? ''); }} type="button" variant="ghost">Discard</Button> : null}
        </div>
      </form>
    </Section>
  );
}
