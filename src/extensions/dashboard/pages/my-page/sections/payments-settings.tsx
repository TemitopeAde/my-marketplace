import { useState } from 'react';
import { CreditCardIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { WEBHOOK_LOCAL_ERROR, stripeKeyMode, type StripeMode, type StripePlatformSummary } from '@/lib/stripe';
import { formatDate, getLocale, t } from '@/lib/i18n';
import { ConfirmButton, Field, Panel, TextInput } from '../ui';

type Props = {
  platform: StripePlatformSummary | null;
  /** Saves a new secret key; resolves false when it was refused (the reason is shown as a toast). */
  onConnect: (secretKey: string, mode: StripeMode) => Promise<boolean>;
  onDisconnect: () => Promise<void>;
  busy: boolean;
};

const countryName = (code: string) => {
  try { return new Intl.DisplayNames([getLocale()], { type: 'region' }).of(code) ?? code; } catch { return code; }
};

const modes = [
  { value: 'test', label: 'dash.payments.sandbox' },
  { value: 'live', label: 'dash.payments.live' },
] as const;

/**
 * The site owner's own Stripe account, which takes buyers' payments and pays sellers through
 * Stripe Connect. The key is sent to the app once and stored encrypted; it is never shown again.
 */
export function PaymentsSettings({ platform, onConnect, onDisconnect, busy }: Props) {
  const [key, setKey] = useState('');
  const [mode, setMode] = useState<StripeMode>('test');
  const [checkedKey, setCheckedKey] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const connected = Boolean(platform?.configured);
  const showForm = !connected || replacing;
  const prefixes = `sk_${mode}_… / rk_${mode}_…`;
  const value = key.trim();
  const keyError = checkedKey && value && stripeKeyMode(value) !== mode
    ? t('dash.payments.keyFormat', { prefixes }) : undefined;

  function resetForm() {
    setKey('');
    setMode('test');
    setCheckedKey(false);
    setReplacing(false);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!value || busy) return;
    setCheckedKey(true);
    if (stripeKeyMode(value) !== mode) return;
    if (await onConnect(value, mode)) resetForm();
  }

  const webhook = !platform ? null : platform.webhookActive
    ? <span className="text-emerald-700">{t('dash.payments.webhookActive')}</span>
    : platform.webhookError === WEBHOOK_LOCAL_ERROR
      ? <span className="text-muted-foreground">{t('dash.payments.webhookLocal')}</span>
      : <span className="text-amber-700" title={platform.webhookError || undefined}>{t('dash.payments.webhookOff')}</span>;

  return (
    <Panel description={t('dash.payments.description')} icon={CreditCardIcon} title={t('dash.payments.title')}
      actions={connected ? <Badge className={platform?.livemode ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'} variant="secondary">{t(platform?.livemode ? 'dash.payments.live' : 'dash.payments.sandbox')}</Badge> : null}>
      <div className="space-y-5">
        {connected && platform ? (
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">{t('dash.payments.account')}</dt><dd className="font-medium">{platform.platformName}</dd><dd className="font-mono text-xs text-muted-foreground">{platform.platformAccountId}</dd></div>
            <div><dt className="text-muted-foreground">{t('dash.payments.key')}</dt><dd className="font-mono">•••• {platform.keyLast4}</dd></div>
            {platform.platformCountry ? <div><dt className="text-muted-foreground">{t('dash.payments.country')}</dt><dd>{countryName(platform.platformCountry)}</dd></div> : null}
            <div><dt className="text-muted-foreground">{t('dash.payments.webhook')}</dt><dd>{webhook}</dd></div>
            {platform.connectedAt ? <div><dt className="text-muted-foreground">{t('dash.payments.connectedAt')}</dt><dd>{formatDate(platform.connectedAt, { dateStyle: 'medium' })}</dd></div> : null}
          </dl>
        ) : null}

        {showForm ? (
          <form className="space-y-4" onSubmit={(event) => void submit(event)}>
            <fieldset disabled={busy}>
              <legend className="mb-2 text-sm font-medium">{t('dash.payments.mode')}</legend>
              <div className="flex flex-wrap gap-2">
                {modes.map(({ value, label }) => (
                  <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-muted">
                    <input checked={mode === value} className="accent-primary" name="stripe-mode" onChange={() => setMode(value)} type="radio" value={value} />
                    {t(label)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>{t(mode === 'test' ? 'dash.payments.sandboxSetup' : 'dash.payments.liveSetup')}</p>
              <a className="font-medium text-primary underline underline-offset-2" href="https://dashboard.stripe.com/" rel="noopener noreferrer" target="_blank">{t('payouts.dashboard')}</a>
              {mode === 'test' ? <p>{t('dash.payments.sandboxScope')}</p> : null}
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <Field className="flex-1" error={keyError} hint={t('dash.payments.keyHint')} label={t('dash.payments.secretKey')}>
                <TextInput aria-invalid={Boolean(keyError)} autoComplete="off" disabled={busy} onChange={(event) => setKey(event.target.value)} placeholder={prefixes} spellCheck={false} type="password" value={key} />
              </Field>
              <div className="flex gap-2 sm:mt-6">
                <Button disabled={!value || busy} size="lg" type="submit">{busy ? t('dash.payments.connecting') : t(connected ? 'dash.payments.saveKey' : 'dash.payments.connect')}</Button>
                {replacing ? <Button disabled={busy} onClick={resetForm} size="lg" type="button" variant="ghost">{t('common.cancel')}</Button> : null}
              </div>
            </div>
          </form>
        ) : (
          <>
            {platform?.livemode === false ? <p className="text-sm text-muted-foreground">{t('dash.payments.sandboxScope')}</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => { setMode(platform?.livemode ? 'live' : 'test'); setReplacing(true); }} size="sm" type="button" variant="outline">{t('dash.payments.replaceKey')}</Button>
              <ConfirmButton confirmLabel={t('dash.payments.disconnect')} description={t('dash.payments.disconnectDescription')} disabled={busy}
                label={t('dash.payments.disconnect')} onConfirm={() => void onDisconnect()} title={t('dash.payments.disconnectTitle')} variant="outline" />
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}
