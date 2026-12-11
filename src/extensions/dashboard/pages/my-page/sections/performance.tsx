import { useEffect, useState } from 'react';
import { EyeIcon, MousePointerClickIcon, PercentIcon, TrendingUpIcon } from 'lucide-react';
import { clickRate, loadPerformance, type PerformancePeriod, type PerformanceReport } from '../performance-data';
import { errorMessage } from '../data';
import { DataTable, Empty, FilterTabs, Panel, Section, Stat, StatusBadge, TableSkeleton, cellClass, rowClass } from '../ui';
import { formatDate, formatNumber, t } from '@/lib/i18n';

type Metric = 'impressions' | 'clicks';

/** Site-owner view of how often listings are shown (impressions) and opened (clicks). */
export function PerformanceSection({ onOpenListing }: { onOpenListing?: (listingId: string) => void }) {
  const [period, setPeriod] = useState<PerformancePeriod>(30);
  const [metric, setMetric] = useState<Metric>('impressions');
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [error, setError] = useState<{ reason: unknown } | null>(null);

  useEffect(() => {
    let active = true;
    setReport(null);
    setError(null);
    loadPerformance(period, metric)
      .then((result) => { if (active) setReport(result); })
      .catch((reason: unknown) => { if (active) setError({ reason }); });
    return () => { active = false; };
  }, [period, metric]);

  const impressions = report?.daily.reduce((sum, day) => sum + day.impressions, 0) ?? 0;
  const clicks = report?.daily.reduce((sum, day) => sum + day.clicks, 0) ?? 0;
  const peak = Math.max(1, ...(report?.daily.map((day) => day.impressions) ?? [0]));
  const lastDays = t('dash.performance.lastDays', { count: period });

  return (
    <Section
      actions={<FilterTabs onChange={(value) => setPeriod(Number(value) as PerformancePeriod)} options={([7, 30, 90] as const).map((days) => ({ value: String(days), label: t('dash.performance.days', { count: days }) }))} value={String(period)} />}
      description={t('dash.performance.description')}
      title={t('dash.nav.performance')}
    >
      {error ? <p className="text-sm text-destructive" role="alert">{errorMessage(error.reason, t('dash.performance.loadFailed'))}</p> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat hint={lastDays} icon={EyeIcon} label={t('stats.impressions')} value={report ? formatNumber(impressions) : '…'} />
        <Stat hint={lastDays} icon={MousePointerClickIcon} label={t('stats.clicks')} value={report ? formatNumber(clicks) : '…'} />
        <Stat hint={t('stats.clickRateHint')} icon={PercentIcon} label={t('stats.clickRate')} value={report ? clickRate(clicks, impressions) : '…'} />
        <Stat
          hint={report?.allTime ? t('dash.performance.clicksAllTime', { count: report.allTime.clicks }) : t('dash.performance.allTime')}
          icon={TrendingUpIcon} label={t('dash.performance.impressionsAllTime')}
          value={report ? (report.allTime ? formatNumber(report.allTime.impressions) : '—') : '…'}
        />
      </div>

      <Panel description={t('dash.performance.chartHint')} title={t('dash.performance.daily', { period: lastDays })}>
        {!report ? <TableSkeleton rows={3} /> : (
          <div aria-label={t('dash.performance.chartLabel', { impressions: t('trend.impressions', { count: impressions }), clicks: t('trend.clicks', { count: clicks }), period: lastDays })} className="flex h-40 items-end gap-px" role="img">
            {report.daily.map((day) => (
              <div className="flex h-full flex-1 flex-col justify-end" key={day.date} title={t('dash.performance.dayTitle', { date: formatDate(`${day.date}T00:00:00Z`, { month: 'short', day: 'numeric', timeZone: 'UTC' }), impressions: t('trend.impressions', { count: day.impressions }), clicks: t('trend.clicks', { count: day.clicks }), rate: clickRate(day.clicks, day.impressions) })}>
                <div className="relative rounded-t-sm bg-primary/25" style={{ height: `${Math.max(day.impressions ? 3 : 1, (day.impressions / peak) * 100)}%` }}>
                  <div className="absolute inset-x-0 bottom-0 rounded-t-sm bg-primary" style={{ height: `${day.impressions ? Math.min(100, (day.clicks / day.impressions) * 100) : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <div className="flex justify-end">
        <FilterTabs onChange={setMetric} options={[{ value: 'impressions' as Metric, label: t('dash.performance.rankImpressions') }, { value: 'clicks' as Metric, label: t('dash.performance.rankClicks') }]} value={metric} />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel description={t('dash.performance.allTimeTotals')} padded={false} title={t('dash.performance.topListings')}>
          {!report ? <TableSkeleton /> : report.topListings.length === 0 ? <Empty>{t('dash.performance.noImpressions')}</Empty> : (
            <DataTable headings={[t('common.listing'), t('stats.impressions'), t('stats.clicks'), t('stats.clickRate'), t('dash.metric.views')]} minWidth={560}>
              {report.topListings.map((listing) => (
                <tr className={rowClass} key={listing._id}>
                  <td className={cellClass}>
                    {onOpenListing ? <button className="block max-w-56 truncate text-start font-medium hover:underline" onClick={() => onOpenListing(listing._id)} type="button">{listing.title || t('dash.untitled')}</button> : <span className="block max-w-56 truncate font-medium">{listing.title || t('dash.untitled')}</span>}
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">{listing.sellerName || t('common.member')} <StatusBadge status={listing.status} /></span>
                  </td>
                  <td className={cellClass}>{formatNumber(listing.impressions)}</td>
                  <td className={cellClass}>{formatNumber(listing.clicks)}</td>
                  <td className={cellClass}>{clickRate(listing.clicks, listing.impressions)}</td>
                  <td className={`${cellClass} text-muted-foreground`}>{formatNumber(listing.views)}</td>
                </tr>
              ))}
            </DataTable>
          )}
        </Panel>

        <Panel description={lastDays} padded={false} title={t('dash.performance.topSellers')}>
          {!report ? <TableSkeleton /> : report.topSellers.length === 0 ? <Empty>{t('dash.performance.noSellerActivity')}</Empty> : (
            <DataTable headings={[t('common.seller'), t('stats.impressions'), t('stats.clicks'), t('stats.clickRate')]} minWidth={440}>
              {report.topSellers.map((seller) => (
                <tr className={rowClass} key={seller.sellerId}>
                  <td className={`${cellClass} font-medium`}>{seller.name || t('common.member')}</td>
                  <td className={cellClass}>{formatNumber(seller.impressions)}</td>
                  <td className={cellClass}>{formatNumber(seller.clicks)}</td>
                  <td className={cellClass}>{clickRate(seller.clicks, seller.impressions)}</td>
                </tr>
              ))}
            </DataTable>
          )}
        </Panel>
      </div>
    </Section>
  );
}
