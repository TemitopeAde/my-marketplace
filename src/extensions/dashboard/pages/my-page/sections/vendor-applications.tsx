import { useMemo, useState } from 'react';
import { CheckIcon, Loader2Icon, StoreIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatDate, type AdminVendorApplication, type VendorApplicationStatus } from '../data';
import { DataTable, Empty, Field, FilterTabs, Panel, PayoutBadge, RefreshPayoutsButton, Section, StatusBadge, TextArea, TextInput, Toolbar, cellClass, rowClass } from '../ui';
import { t } from '@/lib/i18n';
import type { PayoutStatus } from '@/lib/stripe';

type Filter = 'ALL' | VendorApplicationStatus;
type Decision = { application: AdminVendorApplication; status: 'APPROVED' | 'REJECTED'; feedback: string };

type Props = {
  applications: AdminVendorApplication[];
  busyId: string | null;
  requireSellerApproval: boolean;
  onReview: (application: AdminVendorApplication, status: 'APPROVED' | 'REJECTED', feedback: string) => Promise<boolean>;
  onOpenSettings: () => void;
  /** Members' Stripe payout status; null when the marketplace hasn't connected Stripe. */
  payouts: Map<string, PayoutStatus> | null;
  refreshingPayouts: boolean;
  onRefreshPayouts: () => void;
};

const submitted = (application: AdminVendorApplication) => application.submittedAt ?? application._createdDate;

export function VendorApplicationsSection({ applications, busyId, requireSellerApproval, onReview, onOpenSettings, payouts, refreshingPayouts, onRefreshPayouts }: Props) {
  const [filter, setFilter] = useState<Filter>('PENDING');
  const [search, setSearch] = useState('');
  const [decision, setDecision] = useState<Decision | null>(null);

  const counts = useMemo(() => {
    const result: Record<Filter, number> = { ALL: applications.length, PENDING: 0, APPROVED: 0, REJECTED: 0 };
    for (const application of applications) if (application.status) result[application.status] += 1;
    return result;
  }, [applications]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return applications
      .filter((application) => filter === 'ALL' || application.status === filter)
      .filter((application) => !term || [application.businessName, application.memberName, application.email, application.city]
        .some((value) => value?.toLowerCase().includes(term)))
      // Oldest pending first, so the queue is worked in order; newest first otherwise.
      .sort((a, b) => (new Date(submitted(a) ?? 0).getTime() - new Date(submitted(b) ?? 0).getTime()) * (filter === 'PENDING' ? 1 : -1));
  }, [applications, filter, search]);

  const rejecting = decision?.status === 'REJECTED';
  const reviewing = !!decision && busyId === decision.application._id;

  async function confirm(event: React.FormEvent) {
    event.preventDefault();
    if (!decision || (rejecting && !decision.feedback.trim())) return;
    if (await onReview(decision.application, decision.status, decision.feedback.trim())) setDecision(null);
  }

  return (
    <Section description={t('dash.applications.description')} title={t('dash.nav.applications')}
      actions={payouts && counts.APPROVED > 0 ? <RefreshPayoutsButton onRefresh={onRefreshPayouts} refreshing={refreshingPayouts} /> : null}>
      {!requireSellerApproval ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <span>{t('dash.applications.approvalOff')}</span>
          <Button onClick={onOpenSettings} size="sm" type="button" variant="outline">{t('dash.applications.openSettings')}</Button>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs onChange={setFilter} options={[
          { value: 'PENDING' as Filter, label: t('status.PENDING'), count: counts.PENDING },
          { value: 'APPROVED' as Filter, label: t('status.APPROVED'), count: counts.APPROVED },
          { value: 'REJECTED' as Filter, label: t('status.REJECTED'), count: counts.REJECTED },
          { value: 'ALL' as Filter, label: t('dash.filter.all'), count: counts.ALL },
        ]} value={filter} />
        <Toolbar><TextInput aria-label={t('dash.applications.search')} className="sm:w-64" onChange={(event) => setSearch(event.target.value)} placeholder={t('dash.applications.searchPlaceholder')} type="search" value={search} /></Toolbar>
      </div>

      <Panel padded={false}>
        {visible.length === 0 ? (
          <Empty icon={StoreIcon}>{filter === 'PENDING' ? t('dash.applications.emptyPending') : t('dash.applications.empty')}</Empty>
        ) : (
          <DataTable headings={[t('dash.applications.applicant'), t('dash.applications.whatTheySell'), t('dash.applications.contact'), t('dash.applications.submitted'), t('dash.field.status'), ...(payouts ? [t('dash.sellers.payouts')] : []), t('dash.actions')]} minWidth={payouts ? 1020 : 900}>
            {visible.map((application) => {
              const busy = busyId === application._id;
              return (
                <tr className={rowClass} key={application._id}>
                  <td className={cellClass}>
                    <p className="font-medium">{application.businessName || t('dash.applications.unnamed')}</p>
                    <p className="text-xs text-muted-foreground">{application.memberName || t('common.member')}{application.city ? ` · ${application.city}` : ''}</p>
                  </td>
                  <td className={`${cellClass} max-w-96`}>
                    <p className="line-clamp-3 whitespace-pre-wrap" title={application.about}>{application.about || '—'}</p>
                    {application.website ? <a className="text-xs text-primary hover:underline" href={application.website} rel="noreferrer noopener" target="_blank">{application.website}</a> : null}
                  </td>
                  <td className={`${cellClass} text-muted-foreground`}>
                    {application.email ? <a className="block hover:underline" href={`mailto:${application.email}`}>{application.email}</a> : null}
                    {application.phone ? <span className="block">{application.phone}</span> : null}
                    {!application.email && !application.phone ? '—' : null}
                  </td>
                  <td className={`${cellClass} whitespace-nowrap text-muted-foreground`}>{formatDate(submitted(application))}</td>
                  <td className={cellClass}>
                    <StatusBadge status={application.status} />
                    {application.feedback ? <p className="mt-1 max-w-56 text-xs text-muted-foreground" title={application.feedback}>{t('dash.quoted', { text: application.feedback })}</p> : null}
                  </td>
                  {payouts ? (
                    <td className={cellClass}>
                      {/* Payout setup only opens once a seller is approved. */}
                      {application.status === 'APPROVED' ? <PayoutBadge status={payouts.get(application.memberId ?? '')} /> : <span className="text-muted-foreground">—</span>}
                    </td>
                  ) : null}
                  <td className={cellClass}>
                    <div className="flex gap-1">
                      {application.status !== 'APPROVED' ? <Button disabled={busy} onClick={() => setDecision({ application, status: 'APPROVED', feedback: '' })} size="sm" type="button"><CheckIcon />{t('dash.approve')}</Button> : null}
                      {application.status !== 'REJECTED' ? <Button disabled={busy} onClick={() => setDecision({ application, status: 'REJECTED', feedback: '' })} size="sm" type="button" variant="outline"><XIcon />{application.status === 'APPROVED' ? t('dash.applications.revoke') : t('dash.action.reject')}</Button> : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}
      </Panel>

      <Dialog onOpenChange={(open) => { if (!open) setDecision(null); }} open={decision !== null}>
        <DialogContent className="gap-5 p-6 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">{rejecting ? (decision?.application.status === 'APPROVED' ? t('dash.applications.revokeTitle') : t('dash.applications.rejectTitle')) : t('dash.applications.approveTitle')}</DialogTitle>
            <DialogDescription>
              {rejecting
                ? t('dash.applications.rejectDescription', { name: decision?.application.businessName || t('dash.applications.thisApplicant') })
                : t('dash.applications.approveDescription', { name: decision?.application.businessName || t('dash.applications.thisApplicant') })}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" id="review-application" onSubmit={(event) => void confirm(event)}>
            <Field hint={rejecting ? t('dash.applications.feedbackHint') : t('dash.applications.messageHint')} label={rejecting ? t('dash.applications.feedback') : t('dash.applications.message')}>
              <TextArea autoFocus className="min-h-24" maxLength={1000}
                onChange={(event) => setDecision((current) => current && { ...current, feedback: event.target.value })}
                placeholder={rejecting ? t('dash.applications.feedbackPlaceholder') : t('dash.applications.messagePlaceholder')}
                value={decision?.feedback ?? ''} />
            </Field>
          </form>
          <DialogFooter>
            <Button onClick={() => setDecision(null)} type="button" variant="outline">{t('common.cancel')}</Button>
            <Button aria-busy={reviewing} disabled={!decision || reviewing || (rejecting && !decision.feedback.trim())} form="review-application" type="submit" variant={rejecting ? 'destructive' : 'default'}>
              {reviewing ? <Loader2Icon className="animate-spin" /> : null}
              {rejecting ? (decision?.application.status === 'APPROVED' ? t('dash.applications.revokeApproval') : t('dash.applications.rejectTitle')) : t('dash.applications.approveSeller')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}
