import { CheckIcon, CreditCardIcon, SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PlanState } from '@/lib/app-plan';
import { t } from '@/lib/i18n';
import { Panel, Section } from '../ui';

const plans = [
  { tier: 'basic', name: 'dash.pricing.basic', benefit: 'dash.pricing.basicBenefit', limit: 2 },
  { tier: 'pro', name: 'dash.pricing.pro', benefit: 'dash.pricing.proBenefit', limit: 25 },
  { tier: 'business', name: 'dash.pricing.business', benefit: 'dash.pricing.businessBenefit', limit: null },
] as const;

export function PricingSection({ plan, upgradeUrl }: { plan: PlanState | null; upgradeUrl: string }) {
  const trialActive = plan?.trialStatus === 'IN_PROGRESS';
  const trialEnd = plan?.trialEndDate
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(plan.trialEndDate))
    : '';

  return (
    <Section description={t('dash.pricing.description')} title={t('dash.nav.pricing')}>
      <Panel icon={CreditCardIcon} title={t('dash.pricing.current')}>
        {plan ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-lg font-semibold">{t(plan.tier === 'basic' ? 'dash.pricing.basic' : plan.tier === 'pro' ? 'dash.pricing.pro' : plan.tier === 'business' ? 'dash.pricing.business' : 'dash.plan.unrecognized')}</p>
              <p className="text-sm text-muted-foreground">
                {plan.listingLimit === null
                  ? t('dash.plan.listingsUnlimited', { count: plan.activeListingCount })
                  : t('dash.plan.listings', { count: plan.activeListingCount, limit: plan.listingLimit })}
              </p>
              {trialActive ? <p className="mt-1 text-sm text-muted-foreground">{t('dash.plan.trialActive', { date: trialEnd })}</p> : null}
            </div>
            {plan.freeTrialAvailable && !trialActive && upgradeUrl ? (
              <Button render={<a href={upgradeUrl} rel="noreferrer" target="_blank" />} type="button"><SparklesIcon />{t('dash.plan.startTrial')}</Button>
            ) : !trialActive && upgradeUrl ? (
              <Button render={<a href={upgradeUrl} rel="noreferrer" target="_blank" />} type="button" variant="outline">{t('dash.plan.upgrade')}</Button>
            ) : null}
          </div>
        ) : <p className="text-sm text-muted-foreground">{t('dash.pricing.unavailable')}</p>}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((item) => {
          const active = plan?.tier === item.tier;
          return (
            <Panel key={item.tier} title={t(item.name)}>
              <div className="flex h-full flex-col gap-4">
                <p className="text-sm text-muted-foreground">{t(item.benefit)}</p>
                <p className="mt-auto flex items-center gap-2 text-sm font-medium">
                  <CheckIcon className="size-4 text-primary" />
                  {item.limit === null ? t('dash.pricing.unlimitedBenefit') : t('dash.pricing.listingBenefit', { limit: item.limit })}
                </p>
                {active ? <span className="text-xs font-medium text-primary">{t('dash.pricing.current')}</span> : null}
              </div>
            </Panel>
          );
        })}
      </div>
      <p className="text-sm text-muted-foreground">{t('dash.pricing.priceNote')}</p>
    </Section>
  );
}
