import { useMemo, useState } from 'react';
import { CheckIcon, StoreIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatDate, type AdminVendorApplication, type VendorApplicationStatus } from '../data';
import { DataTable, Empty, Field, FilterTabs, Panel, Section, StatusBadge, TextArea, TextInput, Toolbar, cellClass, rowClass } from '../ui';

type Filter = 'ALL' | VendorApplicationStatus;
type Decision = { application: AdminVendorApplication; status: 'APPROVED' | 'REJECTED'; feedback: string };

type Props = {
  applications: AdminVendorApplication[];
  busyId: string | null;
  requireSellerApproval: boolean;
  onReview: (application: AdminVendorApplication, status: 'APPROVED' | 'REJECTED', feedback: string) => Promise<boolean>;
  onOpenSettings: () => void;
};

const submitted = (application: AdminVendorApplication) => application.submittedAt ?? application._createdDate;

export function VendorApplicationsSection({ applications, busyId, requireSellerApproval, onReview, onOpenSettings }: Props) {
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

  async function confirm(event: React.FormEvent) {
    event.preventDefault();
    if (!decision || (rejecting && !decision.feedback.trim())) return;
    if (await onReview(decision.application, decision.status, decision.feedback.trim())) setDecision(null);
  }

  return (
    <Section description="Members who want to sell apply first. Approve them to let them post, or reject with feedback they can act on." title="Seller applications">
      {!requireSellerApproval ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <span>Seller approval is off, so any member can post without applying.</span>
          <Button onClick={onOpenSettings} size="sm" type="button" variant="outline">Open settings</Button>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs onChange={setFilter} options={[
          { value: 'PENDING' as Filter, label: 'Pending', count: counts.PENDING },
          { value: 'APPROVED' as Filter, label: 'Approved', count: counts.APPROVED },
          { value: 'REJECTED' as Filter, label: 'Rejected', count: counts.REJECTED },
          { value: 'ALL' as Filter, label: 'All', count: counts.ALL },
        ]} value={filter} />
        <Toolbar><TextInput aria-label="Search applications" className="sm:w-64" onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email or city" type="search" value={search} /></Toolbar>
      </div>

      <Panel padded={false}>
        {visible.length === 0 ? (
          <Empty icon={StoreIcon}>{filter === 'PENDING' ? 'No applications waiting for review.' : 'No applications here yet.'}</Empty>
        ) : (
          <DataTable headings={['Applicant', 'What they sell', 'Contact', 'Submitted', 'Status', 'Actions']} minWidth={900}>
            {visible.map((application) => {
              const busy = busyId === application._id;
              return (
                <tr className={rowClass} key={application._id}>
                  <td className={cellClass}>
                    <p className="font-medium">{application.businessName || 'Unnamed seller'}</p>
                    <p className="text-xs text-muted-foreground">{application.memberName || 'Member'}{application.city ? ` · ${application.city}` : ''}</p>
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
                    {application.feedback ? <p className="mt-1 max-w-56 text-xs text-muted-foreground" title={application.feedback}>“{application.feedback}”</p> : null}
                  </td>
                  <td className={cellClass}>
                    <div className="flex gap-1">
                      {application.status !== 'APPROVED' ? <Button disabled={busy} onClick={() => setDecision({ application, status: 'APPROVED', feedback: '' })} size="sm" type="button"><CheckIcon />Approve</Button> : null}
                      {application.status !== 'REJECTED' ? <Button disabled={busy} onClick={() => setDecision({ application, status: 'REJECTED', feedback: '' })} size="sm" type="button" variant="outline"><XIcon />{application.status === 'APPROVED' ? 'Revoke' : 'Reject'}</Button> : null}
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
            <DialogTitle className="text-lg">{rejecting ? (decision?.application.status === 'APPROVED' ? 'Revoke seller approval' : 'Reject application') : 'Approve application'}</DialogTitle>
            <DialogDescription>
              {rejecting
                ? `${decision?.application.businessName || 'This applicant'} won’t be able to post new listings. They’ll get your feedback by email and in their Updates, and can resubmit.`
                : `${decision?.application.businessName || 'This applicant'} will be able to post listings right away. They’ll be notified by email and in their Updates.`}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" id="review-application" onSubmit={(event) => void confirm(event)}>
            <Field hint={rejecting ? 'Required. Explain what to change so they can apply again.' : 'Optional. Included in the approval email.'} label={rejecting ? 'Feedback for the applicant' : 'Message to the applicant'}>
              <TextArea autoFocus className="min-h-24" maxLength={1000}
                onChange={(event) => setDecision((current) => current && { ...current, feedback: event.target.value })}
                placeholder={rejecting ? 'e.g. Please add a link to your shop so we can verify your products' : 'e.g. Welcome aboard! Start with your best-selling items.'}
                value={decision?.feedback ?? ''} />
            </Field>
          </form>
          <DialogFooter>
            <Button onClick={() => setDecision(null)} type="button" variant="outline">Cancel</Button>
            <Button disabled={!decision || busyId === decision.application._id || (rejecting && !decision.feedback.trim())} form="review-application" type="submit" variant={rejecting ? 'destructive' : 'default'}>
              {rejecting ? (decision?.application.status === 'APPROVED' ? 'Revoke approval' : 'Reject application') : 'Approve seller'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}
