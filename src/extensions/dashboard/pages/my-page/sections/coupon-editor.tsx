import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { currencyOptions } from '@/lib/currencies';
import { currencyDigits } from '@/lib/commerce';
import { t } from '@/lib/i18n';
import type { Coupon, CouponRules } from '@/lib/coupons';
import { Field, Panel, Section, Select, TextInput } from '../ui';

export type Targets = Record<CouponRules['scope'], { value: string; label: string }[]>;
type Props = {
  coupon: Coupon; targets: Targets; defaultCurrency: string; saving: boolean;
  onSave: (coupon: Coupon) => void; onCancel: () => void;
};

export function CouponEditor({ coupon, targets, defaultCurrency, saving, onSave, onCancel }: Props) {
  const rules = coupon.rules;
  const [kind, setKind] = useState(rules.kind);
  const [currency, setCurrency] = useState(rules.currency);
  const [scope, setScope] = useState(rules.scope);
  const [target, setTarget] = useState(rules.target);
  const percent = kind === 'PERCENT';
  const step = currency && currencyDigits(currency) === 0 ? 1 : 0.01;
  const types = [{ value: 'PERCENT', label: t('discount.percent') }, { value: 'FIXED', label: t('dash.coupons.fixed') }];
  const scopes = [
    { value: 'ALL', label: t('dash.coupons.all') }, { value: 'CATEGORY', label: t('dash.field.category') },
    { value: 'SELLER', label: t('common.seller') }, { value: 'LISTING', label: t('dash.coupons.listing') },
  ];
  const currencies = currencyOptions().map(option => ({ value: option.code, label: option.label }));
  if (percent) currencies.unshift({ value: '', label: t('dash.coupons.any') });
  const choices = [{ value: '', label: t('dash.coupons.select') }, ...targets[scope]];
  if (target && !choices.some(option => option.value === target)) choices.push({ value: target, label: target });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const number = (name: string) => Number(text(name));
    onSave({
      ...coupon, code: text('code').toUpperCase(), maxUses: number('maxUses'),
      startsAt: text('startsAt') || null, expiresAt: text('expiresAt') || null,
      rules: { kind, value: number('value'), currency, scope, target, minimum: number('minimum'),
        maximum: percent ? number('maximum') : 0, perBuyer: number('perBuyer') },
    });
  }

  return <Section title={t(coupon.version ? 'dash.coupons.edit' : 'dash.coupons.new')}>
    <form className="space-y-4" onSubmit={submit}>
      <fieldset className="min-w-0 space-y-4" disabled={saving}>
        <Panel title={t('cart.discount')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('discount.code')} hint={t('dash.coupons.codeHint')}>
              <TextInput required name="code" className="uppercase" defaultValue={coupon.code} readOnly={Boolean(coupon.version)}
                minLength={3} maxLength={20} pattern="[A-Za-z0-9][A-Za-z0-9_\-]{2,19}" placeholder={t('discount.codePlaceholder')} />
            </Field>
            <Field label={t('dash.coupons.type')}>
              <Select value={kind} options={types} onValueChange={value => {
                setKind(value === 'PERCENT' ? 'PERCENT' : 'FIXED');
                if (value === 'FIXED' && !currency) setCurrency(defaultCurrency);
              }} />
            </Field>
            <Field label={t(percent ? 'discount.percent' : 'dash.coupons.fixed')}>
              <TextInput key={kind} required type="number" name="value" min={percent ? 1 : step} step={percent ? 1 : step}
                max={percent ? 90 : 10000000} defaultValue={rules.kind === kind ? rules.value : ''} />
            </Field>
            <Field label={t('dash.coupons.currency')} hint={percent ? t('dash.coupons.moneyHint') : undefined}>
              <Select value={currency} options={currencies} placeholder={t('dash.coupons.select')} onValueChange={setCurrency} />
            </Field>
            <Field label={t('dash.coupons.minimum')}>
              <TextInput type="number" name="minimum" min={0} step={step} max={10000000} defaultValue={rules.minimum || ''} placeholder="0" />
            </Field>
            {percent && <Field label={t('dash.coupons.maximum')}>
              <TextInput type="number" name="maximum" min={step} step={step} max={10000000} defaultValue={rules.maximum || ''} placeholder={t('discount.unlimited')} />
            </Field>}
            <Field label={t('dash.coupons.scope')}>
              <Select value={scope} options={scopes} onValueChange={value => { setScope(value as CouponRules['scope']); setTarget(''); }} />
            </Field>
            {scope !== 'ALL' && <Field label={scopes.find(option => option.value === scope)?.label ?? ''}>
              <Select value={target} options={choices} onValueChange={setTarget} />
            </Field>}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">{t('dash.coupons.note')}</p>
        </Panel>
        <Panel>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('discount.maxUses')}>
              <TextInput type="number" name="maxUses" min={1} max={100000} defaultValue={coupon.maxUses || ''} placeholder={t('discount.unlimited')} />
            </Field>
            <Field label={t('dash.coupons.buyer')}>
              <TextInput type="number" name="perBuyer" min={1} max={100} defaultValue={rules.perBuyer || ''} placeholder={t('discount.unlimited')} />
            </Field>
            <Field label={t('dash.coupons.starts')}><TextInput type="date" name="startsAt" defaultValue={coupon.startsAt?.slice(0, 10)} /></Field>
            <Field label={t('discount.expires')}><TextInput type="date" name="expiresAt" defaultValue={coupon.expiresAt?.slice(0, 10)} /></Field>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">{t('dash.coupons.dates')}</p>
        </Panel>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
          <Button type="submit">{t(saving ? 'dash.saving' : coupon.version ? 'common.save' : 'dash.coupons.new')}</Button>
        </div>
      </fieldset>
    </form>
  </Section>;
}
