import { forwardRef, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Combobox } from '@base-ui/react/combobox';
import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon, CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, InboxIcon, RefreshCwIcon, type LucideProps } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select as SelectRoot, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { createDescriptionEditor, type DescriptionEditor } from '@/lib/description-editor';
import { formatNumber, isMessageKey, t } from '@/lib/i18n';
import type { PayoutStatus } from '@/lib/stripe';
import { queryAdminTable, type Item, type TableQuery } from './data';

export type Icon = ComponentType<LucideProps>;

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('flex flex-col gap-1.5 text-sm font-medium', className)}>
      <span className="text-foreground/90">{label}</span>
      {children}
      {error ? <span className="text-xs font-normal text-destructive">{error}</span> : hint ? <span className="text-xs font-normal text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export const TextInput = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function TextInput({ className, ...props }, ref) {
  return <Input {...props} className={cn('h-9 bg-background shadow-xs', className)} ref={ref} />;
});

/**
 * WYSIWYG editor (SunEditor: formatting toolbar and lists). `value` is HTML and is read once on mount,
 * so give the component a new `key` to load different content. Not inside <Field>: a <label> would
 * forward clicks to the toolbar buttons.
 */
export function RichTextEditor({ label, value, onChange, error, placeholder, className }: {
  label: string; value: string; onChange: (html: string) => void; error?: string; placeholder?: string; className?: string;
}) {
  const mountRef = useRef<HTMLTextAreaElement>(null);
  const onChangeRef = useRef(onChange);
  const placeholderRef = useRef(placeholder);
  onChangeRef.current = onChange;
  placeholderRef.current = placeholder;
  const [failed, setFailed] = useState(false);
  const [labelId] = useState(() => `rich-label-${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    if (!mountRef.current) return;
    let editor: DescriptionEditor | null = null;
    try {
      editor = createDescriptionEditor({
        element: mountRef.current, content: value, placeholder: () => placeholderRef.current ?? '', labelledBy: labelId,
        onUpdate: (html) => onChangeRef.current(html),
      });
    } catch (cause) {
      console.error('Unable to start the description editor', cause);
      setFailed(true);
    }
    return () => editor?.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uncontrolled after mount
  }, []);

  return (
    <div className={cn('flex flex-col gap-1.5 text-sm font-medium', className)}>
      <span className="text-foreground/90" id={labelId}>{label}</span>
      <div aria-invalid={Boolean(error)} className={cn('overflow-hidden rounded-md border bg-background font-normal shadow-xs [&_.sun-editor]:[font-family:inherit]! [&_.sun-editor-editable]:[font-family:inherit]! focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50', error && 'border-destructive')}>
        {/* Only the editor's mount point: typing in it directly would not be saved. */}
        <textarea aria-label={label} hidden ref={mountRef} />
        {failed ? <p className="p-3 font-normal text-destructive" role="alert">{t('sell.editorFailed')}</p> : null}
      </div>
      {error ? <span className="text-xs font-normal text-destructive">{error}</span> : null}
    </div>
  );
}

export function TextArea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <Textarea {...props} className={cn('min-h-28 bg-background shadow-xs', className)} />;
}

type Option = { value: string; label: string };

/** A dropdown that filters as you type, for long lists. Clearing the text clears the value. */
export function SearchSelect({ options, value, onValueChange, placeholder, disabled }: {
  options: string[]; value: string; onValueChange: (value: string) => void; placeholder?: string; disabled?: boolean;
}) {
  return (
    <Combobox.Root disabled={disabled} items={options} limit={200} onValueChange={(next) => onValueChange(next ?? '')} value={value || null}>
      <Combobox.InputGroup className="relative">
        <Combobox.Input className="pe-9" placeholder={placeholder} render={<TextInput />} />
        <Combobox.Icon className="pointer-events-none absolute inset-y-0 end-2.5 flex items-center text-muted-foreground"><ChevronDownIcon className="size-4" /></Combobox.Icon>
      </Combobox.InputGroup>
      <Combobox.Portal>
        <Combobox.Positioner className="isolate z-50" sideOffset={4}>
          <Combobox.Popup className="max-h-[min(20rem,var(--available-height))] w-(--anchor-width) overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10">
            <Combobox.Empty className="px-2 py-1.5 text-sm text-muted-foreground empty:hidden">{t('dash.search.noMatch')}</Combobox.Empty>
            <Combobox.List>
              {(option: string) => (
                <Combobox.Item className="flex cursor-default items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground" key={option} value={option}>
                  {option}<Combobox.ItemIndicator><CheckIcon className="size-4" /></Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

/** shadcn Select with a plain value/onValueChange API. */
export function Select({ options, value, onValueChange, className, placeholder, disabled, ...rest }: {
  options: Option[]; value: string; onValueChange: (value: string) => void; className?: string; placeholder?: string; disabled?: boolean; 'aria-label'?: string;
}) {
  // Base UI treats '' as "no value", so map it to a sentinel and back.
  const EMPTY = '__empty__';
  const items = options.map((option) => ({ value: option.value || EMPTY, label: option.label }));
  return (
    <SelectRoot
      disabled={disabled}
      items={items}
      onValueChange={(next) => onValueChange(next === EMPTY ? '' : String(next ?? ''))}
      value={value || EMPTY}
    >
      <SelectTrigger aria-label={rest['aria-label']} className={cn('h-9! w-full min-w-36 bg-background shadow-xs', className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
      </SelectContent>
    </SelectRoot>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: string; disabled?: boolean }) {
  return <Switch aria-label={label} checked={checked} disabled={disabled} onCheckedChange={(next) => onChange(next)} />;
}

/** Destructive action guarded by a shadcn AlertDialog. */
export function ConfirmButton({ label, confirmLabel, title, description, onConfirm, disabled, variant = 'destructive', icon: IconComp, iconOnly = false, className }: {
  label: string; confirmLabel?: string; title?: string; description?: string; onConfirm: () => void; disabled?: boolean; variant?: 'destructive' | 'outline' | 'ghost';
  /** Optional leading icon; with `iconOnly` the label becomes the accessible name. */
  icon?: Icon; iconOnly?: boolean; className?: string;
}) {
  const action = (confirmLabel ?? label).replace(/[?？؟]$/, '');
  return (
    <AlertDialog>
      <AlertDialogTrigger
        aria-label={iconOnly ? label : undefined}
        className={className}
        disabled={disabled}
        render={<Button size={iconOnly ? 'icon-sm' : 'sm'} title={iconOnly ? label : undefined} type="button" variant={variant} />}
      >
        {IconComp ? <IconComp /> : null}{iconOnly ? null : label}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title ?? t('dash.ui.confirmTitle', { action })}</AlertDialogTitle>
          <AlertDialogDescription>{description ?? t('dash.ui.cannotUndo')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} variant="destructive">{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const statusTone: Record<string, { pill: string; dot: string }> = {
  ACTIVE: { pill: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-emerald-500' },
  APPROVED: { pill: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-emerald-500' },
  PENDING: { pill: 'bg-amber-50 text-amber-700 ring-amber-600/20', dot: 'bg-amber-500' },
  SOLD: { pill: 'bg-sky-50 text-sky-700 ring-sky-600/20', dot: 'bg-sky-500' },
  REJECTED: { pill: 'bg-rose-50 text-rose-700 ring-rose-600/20', dot: 'bg-rose-500' },
  ARCHIVED: { pill: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20', dot: 'bg-zinc-400' },
  DRAFT: { pill: 'bg-zinc-50 text-zinc-600 ring-zinc-500/20', dot: 'bg-zinc-300' },
  OPEN: { pill: 'bg-amber-50 text-amber-700 ring-amber-600/20', dot: 'bg-amber-500' },
  RESOLVED: { pill: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-emerald-500' },
  DISMISSED: { pill: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20', dot: 'bg-zinc-400' },
  // Orders
  PAID: { pill: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-emerald-500' },
  EXPIRED: { pill: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20', dot: 'bg-zinc-400' },
  FAILED: { pill: 'bg-rose-50 text-rose-700 ring-rose-600/20', dot: 'bg-rose-500' },
  REFUNDED: { pill: 'bg-violet-50 text-violet-700 ring-violet-600/20', dot: 'bg-violet-500' },
  // Seller payouts (Stripe)
  NOT_STARTED: { pill: 'bg-zinc-50 text-zinc-600 ring-zinc-500/20', dot: 'bg-zinc-300' },
  ONBOARDING: { pill: 'bg-amber-50 text-amber-700 ring-amber-600/20', dot: 'bg-amber-500' },
  IN_REVIEW: { pill: 'bg-sky-50 text-sky-700 ring-sky-600/20', dot: 'bg-sky-500' },
  ACTION_REQUIRED: { pill: 'bg-rose-50 text-rose-700 ring-rose-600/20', dot: 'bg-rose-500' },
};

/** A coloured status pill. Pass `label` when the status's text isn't a listing status (`status.*`). */
export function StatusBadge({ status, label: customLabel }: { status?: string; label?: string }) {
  const value = status ?? 'DRAFT';
  const tone = statusTone[value] ?? statusTone.DRAFT;
  const key = `status.${value}`;
  const label = customLabel ?? (isMessageKey(key) ? t(key) : value.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()));
  return (
    <Badge className={cn('h-6 gap-1.5 rounded-full px-2.5 ring-1 ring-inset', tone.pill)} variant="secondary">
      <span className={cn('size-1.5 rounded-full', tone.dot)} />{label}
    </Badge>
  );
}

/** A member's Stripe payout status; members who never started onboarding show as "Not set up". */
export function PayoutBadge({ status }: { status?: PayoutStatus }) {
  const value = status ?? 'NOT_STARTED';
  return <StatusBadge label={t(`payouts.status.${value}`)} status={value} />;
}

/** Re-checks with Stripe the sellers whose payouts aren't active yet. */
export function RefreshPayoutsButton({ refreshing, onRefresh }: { refreshing: boolean; onRefresh: () => void }) {
  return (
    <Button disabled={refreshing} onClick={onRefresh} type="button" variant="outline">
      <RefreshCwIcon className={cn(refreshing && 'animate-spin')} />{t('dash.sellers.refreshPayouts')}
    </Button>
  );
}

export function Section({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-5 animate-in fade-in-0 slide-in-from-bottom-1 duration-300">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-heading text-2xl font-semibold tracking-tight">{title}</h2>
          {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** Row of search/sort/filter controls above a table. */
export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-center gap-2 rounded-xl bg-card p-2 shadow-xs ring-1 ring-foreground/[0.06]', className)}>{children}</div>;
}

export function Panel({ title, description, icon: IconComp, actions, children, padded = true, className }: {
  title?: string; description?: string; icon?: Icon; actions?: ReactNode; children: ReactNode; padded?: boolean; className?: string;
}) {
  return (
    <Card className={cn('gap-0 py-0 shadow-xs ring-foreground/[0.06]', className)}>
      {title ? (
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b py-3.5!">
          <div className="flex min-w-0 items-center gap-2.5">
            {IconComp ? <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><IconComp className="size-3.5" /></span> : null}
            <div className="min-w-0">
              <CardTitle className="text-sm font-semibold">{title}</CardTitle>
              {description ? <p className="truncate text-xs text-muted-foreground">{description}</p> : null}
            </div>
          </div>
          {actions}
        </CardHeader>
      ) : null}
      <CardContent className={padded ? 'p-5' : 'p-0'}>{children}</CardContent>
    </Card>
  );
}

const statTones = {
  default: 'bg-primary/10 text-primary',
  attention: 'bg-amber-100 text-amber-700',
  success: 'bg-emerald-100 text-emerald-700',
  info: 'bg-sky-100 text-sky-700',
  rose: 'bg-rose-100 text-rose-700',
  violet: 'bg-violet-100 text-violet-700',
} as const;

export function Stat({ label, value, hint, icon: IconComp, tone, onClick }: {
  label: string; value: number | string; hint?: string; icon?: Icon; tone?: keyof typeof statTones; onClick?: () => void;
}) {
  const highlight = tone === 'attention' && Number(value) > 0;
  const body = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
        <strong className={cn('mt-2 block text-3xl font-semibold tracking-tight tabular-nums', highlight && 'text-amber-600')}>{typeof value === 'number' ? formatNumber(value) : value}</strong>
        {hint ? <span className="mt-1 block truncate text-xs text-muted-foreground">{hint}</span> : null}
      </div>
      {IconComp ? <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', statTones[tone ?? 'default'])}><IconComp className="size-5" /></span> : null}
    </div>
  );
  return (
    <Card className={cn('relative py-0 shadow-xs ring-foreground/[0.06] transition', onClick && 'hover:-translate-y-0.5 hover:shadow-md', highlight && 'ring-amber-300/60')}>
      {onClick ? (
        <button className="block w-full cursor-pointer p-5 text-start outline-none focus-visible:ring-3 focus-visible:ring-ring/50" onClick={onClick} type="button">{body}</button>
      ) : (
        <div className="p-5">{body}</div>
      )}
    </Card>
  );
}

export function Empty({ children, icon: IconComp = InboxIcon }: { children: ReactNode; icon?: Icon }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground"><IconComp className="size-5" /></span>
      <p className="max-w-sm text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

/** Placeholder rows shown while a table query is in flight. */
export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y">
      {Array.from({ length: rows }, (_, index) => (
        <div className="flex items-center gap-4 px-4 py-3.5" key={index}>
          <Skeleton className="size-9 rounded-lg" />
          <div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-1/3" /><Skeleton className="h-3 w-1/5" /></div>
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function DataTable({ headings, children, minWidth = 720 }: { headings: ReactNode[]; children: ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" style={{ minWidth }}>
        <thead className="bg-muted/50 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          <tr className="border-b">
            {headings.map((heading, index) => <th className="px-4 py-2.5 text-start font-semibold" key={index}>{heading}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function SortButton({ label, field, sortBy, sortOrder, onSort }: { label: string; field: string; sortBy: string; sortOrder: 'ASC' | 'DESC'; onSort: (field: string) => void }) {
  const active = sortBy === field;
  const Arrow = !active ? ArrowUpDownIcon : sortOrder === 'ASC' ? ArrowUpIcon : ArrowDownIcon;
  return (
    <button className={cn('inline-flex cursor-pointer items-center gap-1 uppercase hover:text-foreground', active && 'text-foreground')} onClick={() => onSort(field)} type="button">
      {label}<Arrow aria-hidden="true" className={cn('size-3', !active && 'opacity-40')} />
    </button>
  );
}

/** Ascending/descending toggle used in toolbars. */
export function SortOrderButton({ order, onToggle, ascLabel = t('dash.sort.oldest'), descLabel = t('sort.newest') }: { order: 'ASC' | 'DESC'; onToggle: () => void; ascLabel?: string; descLabel?: string }) {
  const Arrow = order === 'ASC' ? ArrowUpIcon : ArrowDownIcon;
  return <Button className="h-9 bg-background shadow-xs" onClick={onToggle} type="button" variant="outline"><Arrow />{order === 'ASC' ? ascLabel : descLabel}</Button>;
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
  if (page === 0 && !hasMore) return null;
  return (
    <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
      <span className="me-1 tabular-nums">{t('dash.ui.page', { page: page + 1 })}</span>
      <Button aria-label={t('dash.ui.previousPage')} disabled={page === 0 || loading} onClick={() => onPage(page - 1)} size="icon" type="button" variant="outline"><ChevronLeftIcon className="rtl:rotate-180" /></Button>
      <Button aria-label={t('dash.ui.nextPage')} disabled={!hasMore || loading} onClick={() => onPage(page + 1)} size="icon" type="button" variant="outline"><ChevronRightIcon className="rtl:rotate-180" /></Button>
    </div>
  );
}

export const cellClass = 'px-4 py-3 align-middle';
export const rowClass = 'border-b transition-colors last:border-0 hover:bg-muted/40';

export function FilterTabs<T extends string>({ value, onChange, options }: { value: T; onChange: (value: T) => void; options: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl bg-muted/80 p-1" role="tablist">
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            aria-selected={active}
            className={cn('inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition', active ? 'bg-background font-medium text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}
            key={option.value}
            onClick={() => onChange(option.value)}
            role="tab"
            type="button"
          >
            {option.label}
            {option.count !== undefined ? <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums', active ? 'bg-primary/10 text-primary' : 'bg-foreground/5')}>{formatNumber(option.count)}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
