import { useEffect, useState } from 'react';
import { EyeIcon, MousePointerClickIcon, PercentIcon, TrendingUpIcon } from 'lucide-react';
import { clickRate, loadPerformance, type PerformancePeriod, type PerformanceReport } from '../performance-data';
import { errorMessage } from '../data';
import { DataTable, Empty, FilterTabs, Panel, Section, Stat, StatusBadge, TableSkeleton, cellClass, rowClass } from '../ui';

type Metric = 'impressions' | 'clicks';

/** Site-owner view of how often listings are shown (impressions) and opened (clicks). */
export function PerformanceSection({ onOpenListing }: { onOpenListing?: (listingId: string) => void }) {
  const [period, setPeriod] = useState<PerformancePeriod>(30);
  const [metric, setMetric] = useState<Metric>('impressions');
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setReport(null);
    setError(null);
    loadPerformance(period, metric)
      .then((result) => { if (active) setReport(result); })
      .catch((reason: unknown) => { if (active) setError(errorMessage(reason, 'Performance data couldn’t be loaded. Please try again.')); });
    return () => { active = false; };
  }, [period, metric]);

  const impressions = report?.daily.reduce((sum, day) => sum + day.impressions, 0) ?? 0;
  const clicks = report?.daily.reduce((sum, day) => sum + day.clicks, 0) ?? 0;
  const peak = Math.max(1, ...(report?.daily.map((day) => day.impressions) ?? [0]));

  return (
    <Section
      actions={<FilterTabs onChange={(value) => setPeriod(Number(value) as PerformancePeriod)} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} value={String(period)} />}
      description="Impressions count each time a listing tile is shown to a visitor; clicks count each time one is opened. Sellers' views of their own listings are not counted."
      title="Performance"
    >
      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat hint={`Last ${period} days`} icon={EyeIcon} label="Impressions" value={report ? impressions.toLocaleString() : '…'} />
        <Stat hint={`Last ${period} days`} icon={MousePointerClickIcon} label="Clicks" value={report ? clicks.toLocaleString() : '…'} />
        <Stat hint="Clicks ÷ impressions" icon={PercentIcon} label="Click rate" value={report ? clickRate(clicks, impressions) : '…'} />
        <Stat
          hint={report?.allTime ? `${report.allTime.clicks.toLocaleString()} clicks all time` : 'All time'}
          icon={TrendingUpIcon} label="Impressions, all time"
          value={report ? (report.allTime ? report.allTime.impressions.toLocaleString() : '—') : '…'}
        />
      </div>

      <Panel description="Bars show impressions; the darker part is clicks." title={`Daily activity · last ${period} days`}>
        {!report ? <TableSkeleton rows={3} /> : (
          <div aria-label={`${impressions} impressions and ${clicks} clicks over the last ${period} days`} className="flex h-40 items-end gap-px" role="img">
            {report.daily.map((day) => (
              <div className="flex h-full flex-1 flex-col justify-end" key={day.date} title={`${day.date}: ${day.impressions} impressions, ${day.clicks} clicks (${clickRate(day.clicks, day.impressions)})`}>
                <div className="relative rounded-t-sm bg-primary/25" style={{ height: `${Math.max(day.impressions ? 3 : 1, (day.impressions / peak) * 100)}%` }}>
                  <div className="absolute inset-x-0 bottom-0 rounded-t-sm bg-primary" style={{ height: `${day.impressions ? Math.min(100, (day.clicks / day.impressions) * 100) : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <div className="flex justify-end">
        <FilterTabs onChange={setMetric} options={[{ value: 'impressions' as Metric, label: 'Rank by impressions' }, { value: 'clicks' as Metric, label: 'Rank by clicks' }]} value={metric} />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel description="All-time totals" padded={false} title="Top listings">
          {!report ? <TableSkeleton /> : report.topListings.length === 0 ? <Empty>No impressions recorded yet. They appear as visitors browse the marketplace.</Empty> : (
            <DataTable headings={['Listing', 'Impressions', 'Clicks', 'Click rate', 'Views']} minWidth={560}>
              {report.topListings.map((listing) => (
                <tr className={rowClass} key={listing._id}>
                  <td className={cellClass}>
                    {onOpenListing ? <button className="block max-w-56 truncate text-left font-medium hover:underline" onClick={() => onOpenListing(listing._id)} type="button">{listing.title || 'Untitled'}</button> : <span className="block max-w-56 truncate font-medium">{listing.title || 'Untitled'}</span>}
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">{listing.sellerName || 'Member'} <StatusBadge status={listing.status} /></span>
                  </td>
                  <td className={cellClass}>{listing.impressions.toLocaleString()}</td>
                  <td className={cellClass}>{listing.clicks.toLocaleString()}</td>
                  <td className={cellClass}>{clickRate(listing.clicks, listing.impressions)}</td>
                  <td className={`${cellClass} text-muted-foreground`}>{listing.views.toLocaleString()}</td>
                </tr>
              ))}
            </DataTable>
          )}
        </Panel>

        <Panel description={`Last ${period} days`} padded={false} title="Top sellers">
          {!report ? <TableSkeleton /> : report.topSellers.length === 0 ? <Empty>No seller activity in this period.</Empty> : (
            <DataTable headings={['Seller', 'Impressions', 'Clicks', 'Click rate']} minWidth={440}>
              {report.topSellers.map((seller) => (
                <tr className={rowClass} key={seller.sellerId}>
                  <td className={`${cellClass} font-medium`}>{seller.name}</td>
                  <td className={cellClass}>{seller.impressions.toLocaleString()}</td>
                  <td className={cellClass}>{seller.clicks.toLocaleString()}</td>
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
