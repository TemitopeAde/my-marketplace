import { useState } from 'react';
import { CreditCardIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { WEBHOOK_LOCAL_ERROR, type StripePlatformSummary } from '@/lib/stripe';
import { formatDate, getLocale, t } from '@/lib/i18n';
import { ConfirmButton, Field, Panel, TextInput } from '../ui';

type Props = {
  platform: StripePlatformSummary | null;
  /** Saves a new secret key; resolves false when it was refused (the reason is shown as a toast). */
  onConnect: (secretKey: string) => Promise<boolean>;
  onDisconnect: () => Promise<void>;
  busy: boolean;
};

const countryName = (code: string) => {
  try { return new Intl.DisplayNames([getLocale()], { type: 'region' }).of(code) ?? code; } catch { return code; }
};

/**
 * The site owner's own Stripe account, which takes buyers' payments and pays sellers through
 * Stripe Connect. The key is sent to the app once and stored encrypted; it is never shown again.
 */
export function PaymentsSettings({ platform, onConnect, onDisconnect, busy }: Props) {
  const [key, setKey] = useState('');
  const [replacing, setReplacing] = useState(false);
  const connected = Boolean(platform?.configured);
  const showForm = !connected || replacing;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = key.trim();
    if (!value || busy) return;
    if (await onConnect(value)) { setKey(''); setReplacing(false); }
  }

  const webhook = !platform ? null : platform.webhookActive
    ? <span className="text-emerald-700">{t('dash.payments.webhookActive')}</span>
    : platform.webhookError === WEBHOOK_LOCAL_ERROR
      ? <span className="text-muted-foreground">{t('dash.payments.webhookLocal')}</span>
      : <span className="text-amber-700" title={platform.webhookError || undefined}>{t('dash.payments.webhookOff')}</span>;

  return (
    <Panel description={t('dash.payments.description')} icon={CreditCardIcon} title={t('dash.payments.title')}
      actions={connected ? <Badge className={platform?.livemode ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'} variant="secondary">{t(platform?.livemode ? 'dash.payments.live' : 'dash.payments.test')}</Badge> : null}>
      <div className="space-y-5">
        {connected && platform ? (
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">{t('dash.payments.account')}</dt><dd className="font-medium">{platform.platformName}</dd><dd className="font-mono text-xs text-muted-foreground">{platform.platformAccountId}</dd></div>
            <div><dt className="text-muted-foreground">{t('dash.payments.key')}</dt><dd className="font-mono">•••• {platform.keyLast4}</dd></div>
            {platform.platformCountry ? <div><dt className="text-muted-foreground">{t('dash.payments.country')}</dt><dd>{countryName(platform.platformCountry)}</dd></div> : null}
            <div><dt className="text-muted-foreground">{t('dash.payments.webhook')}</dt><dd>{webhook}</dd></div>
            {platform.connectedAt ? <div><dt className="text-muted-foreground">{t('dash.payments.connectedAt')}</dt><dd>{formatDate(platform.connectedAt, { dateStyle: 'medium' })}</dd></div> : null}
          </dl>
        ) : (
          <ol className="list-decimal space-y-1 ps-5 text-sm text-muted-foreground">
            <li>{t('dash.payments.step1')}</li>
            <li>{t('dash.payments.step2')}</li>
            <li>{t('dash.payments.step3')}</li>
          </ol>
        )}

        {showForm ? (
          <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => void submit(event)}>
            <Field className="flex-1" hint={t('dash.payments.keyHint')} label={t('dash.payments.secretKey')}>
              <TextInput autoComplete="off" onChange={(event) => setKey(event.target.value)} placeholder="sk_live_… / rk_live_…" spellCheck={false} type="password" value={key} />
            </Field>
            <div className="flex gap-2 sm:mb-5">
              <Button disabled={!key.trim() || busy} type="submit">{busy ? t('dash.payments.connecting') : t(connected ? 'dash.payments.saveKey' : 'dash.payments.connect')}</Button>
              {replacing ? <Button onClick={() => { setReplacing(false); setKey(''); }} type="button" variant="ghost">{t('common.cancel')}</Button> : null}
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => setReplacing(true)} size="sm" type="button" variant="outline">{t('dash.payments.replaceKey')}</Button>
            <ConfirmButton confirmLabel={t('dash.payments.disconnect')} description={t('dash.payments.disconnectDescription')} disabled={busy}
              label={t('dash.payments.disconnect')} onConfirm={() => void onDisconnect()} title={t('dash.payments.disconnectTitle')} variant="outline" />
          </div>
        )}
      </div>
    </Panel>
  );
}
