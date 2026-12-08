import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { queryAdminTable, type Item, type TableQuery } from './data';

const controlClass =
  'w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50';

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('flex flex-col gap-1.5 text-sm font-medium', className)}>
      {label}
      {children}
      {error ? <span className="text-xs font-normal text-destructive">{error}</span> : hint ? <span className="text-xs font-normal text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(controlClass, props.className)} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(controlClass, 'min-h-28', props.className)} />;
}

export function Select({ options, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) {
  return (
    <select {...props} className={cn(controlClass, props.className)}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      aria-checked={checked}
      aria-label={label}
      className={cn('relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-50', checked ? 'bg-primary' : 'bg-input')}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      role="switch"
      type="button"
    >
      <span className={cn('inline-block size-4 rounded-full bg-background shadow transition', checked ? 'translate-x-4.5' : 'translate-x-0.5')} />
    </button>
  );
}

/** Two-step confirm for destructive actions: dashboard pages cannot open their own modal. */
export function ConfirmButton({ label, confirmLabel = 'Confirm', onConfirm, disabled }: { label: string; confirmLabel?: string; onConfirm: () => void; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return (
    <Button
      disabled={disabled}
      onClick={() => {
        if (armed) { setArmed(false); onConfirm(); } else setArmed(true);
      }}
      size="sm"
      type="button"
      variant="destructive"
    >
      {armed ? confirmLabel : label}
    </Button>
  );
}

const statusTone: Record<string, string> = {
  ACTIVE: 'bg-emerald-100 text-emerald-800', PENDING: 'bg-amber-100 text-amber-800', SOLD: 'bg-sky-100 text-sky-800',
  REJECTED: 'bg-red-100 text-red-800', ARCHIVED: 'bg-zinc-200 text-zinc-700', DRAFT: 'bg-zinc-100 text-zinc-700',
  OPEN: 'bg-amber-100 text-amber-800', RESOLVED: 'bg-emerald-100 text-emerald-800', DISMISSED: 'bg-zinc-200 text-zinc-700',
};

export function StatusBadge({ status }: { status?: string }) {
  const value = status ?? 'DRAFT';
  return <Badge className={statusTone[value]} variant="secondary">{value.replace(/_/g, ' ')}</Badge>;
}

export function Section({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-heading text-xl font-semibold tracking-tight">{title}</h2>
          {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function Panel({ title, actions, children, padded = true }: { title?: string; actions?: ReactNode; children: ReactNode; padded?: boolean }) {
  return (
    <Card>
      {title ? (
        <CardHeader className="flex flex-row items-center justify-between border-b">
          <CardTitle className="text-base">{title}</CardTitle>
          {actions}
        </CardHeader>
      ) : null}
      <CardContent className={padded ? 'p-5' : 'p-0'}>{children}</CardContent>
    </Card>
  );
}

export function Stat({ label, value, tone, onClick }: { label: string; value: number | string; tone?: 'attention'; onClick?: () => void }) {
  const body = (
    <>
      <span className="text-sm text-muted-foreground">{label}</span>
      <strong className={cn('mt-2 block text-2xl font-semibold tracking-tight', tone === 'attention' && Number(value) > 0 && 'text-amber-700')}>{value}</strong>
    </>
  );
  return (
    <Card>
      <CardContent className="p-0">
        {onClick ? (
          <button className="block w-full cursor-pointer rounded-xl p-5 text-left transition hover:bg-muted/50" onClick={onClick} type="button">{body}</button>
        ) : (
          <div className="p-5">{body}</div>
        )}
      </CardContent>
    </Card>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="p-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function DataTable({ headings, children, minWidth = 720 }: { headings: ReactNode[]; children: ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" style={{ minWidth }}>
        <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
          <tr className="border-b">
            {headings.map((heading, index) => <th className="px-4 py-3 text-left font-medium" key={index}>{heading}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function SortButton({ label, field, sortBy, sortOrder, onSort }: { label: string; field: string; sortBy: string; sortOrder: 'ASC' | 'DESC'; onSort: (field: string) => void }) {
  return <button className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground" onClick={() => onSort(field)} type="button">{label}{sortBy === field ? <span aria-hidden="true">{sortOrder === 'ASC' ? '↑' : '↓'}</span> : null}</button>;
}

export function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => { const timer = window.setTimeout(() => setDebounced(value), delay); return () => window.clearTimeout(timer); }, [value, delay]);
  return debounced;
}

export function useServerTable<T extends Item>(collectionId: string, params: TableQuery) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const search = useDebouncedValue(params.search ?? '');
  const requestId = useRef(0);
  const filtersKey = JSON.stringify(params.filters ?? {});
  useEffect(() => {
    const request = ++requestId.current;
    setLoading(true);
    void queryAdminTable<T>(collectionId, { ...params, filters: JSON.parse(filtersKey), search }).then((result) => {
      if (request === requestId.current) { setItems(result.items); setHasMore(result.hasMore); }
    }).catch((error) => {
      if (request === requestId.current) console.error('Unable to load dashboard table', error);
    }).finally(() => { if (request === requestId.current) setLoading(false); });
  // Search is intentionally debounced before the backend query.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionId, params.searchField, params.sortBy, params.sortOrder, params.dateField, params.fromDate, params.toDate, params.page, params.pageSize, filtersKey, search, refreshKey]);
  return { items, loading, hasMore, refresh: () => setRefreshKey((key) => key + 1) };
}

export function TablePager({ page, hasMore, loading, onPage }: { page: number; hasMore: boolean; loading: boolean; onPage: (page: number) => void }) {
  return <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground"><span>Page {page + 1}</span><Button disabled={page === 0 || loading} onClick={() => onPage(page - 1)} size="sm" type="button" variant="outline">Previous</Button><Button disabled={!hasMore || loading} onClick={() => onPage(page + 1)} size="sm" type="button" variant="outline">Next</Button></div>;
}

export const cellClass = 'px-4 py-3 align-middle';
export const rowClass = 'border-b last:border-0';

export function FilterTabs<T extends string>({ value, onChange, options }: { value: T; onChange: (value: T) => void; options: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1" role="tablist">
      {options.map((option) => (
        <button
          aria-selected={value === option.value}
          className={cn('cursor-pointer rounded-md px-3 py-1 text-sm transition', value === option.value ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}
          key={option.value}
          onClick={() => onChange(option.value)}
          role="tab"
          type="button"
        >
          {option.label}
          {option.count !== undefined ? <span className="ml-1.5 text-xs text-muted-foreground">{option.count}</span> : null}
        </button>
      ))}
    </div>
  );
}
