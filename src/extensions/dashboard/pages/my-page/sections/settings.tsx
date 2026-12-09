import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { AdminSettings, SettingsValues } from '../data';
import { Field, Panel, Section, TextInput, Toggle } from '../ui';

type Props = { settings: AdminSettings | null; onSave: (values: SettingsValues) => Promise<void> };

export function SettingsSection({ settings, onSave }: Props) {
  const [requireApproval, setRequireApproval] = useState(settings?.requireApproval === true);
  const [requireSellerApproval, setRequireSellerApproval] = useState(settings?.requireSellerApproval !== false);
  const [currency, setCurrency] = useState(settings?.defaultCurrency ?? 'USD');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRequireApproval(settings?.requireApproval === true);
    setRequireSellerApproval(settings?.requireSellerApproval !== false);
    setCurrency(settings?.defaultCurrency ?? 'USD');
  }, [settings]);

  const dirty = requireApproval !== (settings?.requireApproval === true) || requireSellerApproval !== (settings?.requireSellerApproval !== false) || currency !== (settings?.defaultCurrency ?? 'USD');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!/^[A-Z]{3}$/.test(currency)) return setError('Use a 3-letter currency code, e.g. USD');
    setError(null);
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
          <Field error={error ?? undefined} hint="Pre-filled on new listings. Sellers can still choose another currency." label="Default currency">
            <TextInput className="w-32" maxLength={3} onChange={(event) => setCurrency(event.target.value.toUpperCase())} value={currency} />
          </Field>
        </Panel>
        <div className="flex gap-2">
          <Button disabled={!dirty || saving} type="submit">{saving ? 'Saving…' : 'Save settings'}</Button>
          {dirty ? <Button onClick={() => { setRequireApproval(settings?.requireApproval === true); setRequireSellerApproval(settings?.requireSellerApproval !== false); setCurrency(settings?.defaultCurrency ?? 'USD'); setError(null); }} type="button" variant="ghost">Discard</Button> : null}
        </div>
      </form>
    </Section>
  );
}
