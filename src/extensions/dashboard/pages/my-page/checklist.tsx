import { useEffect, useState } from 'react';
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, ListChecksIcon, PartyPopperIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatNumber, t } from '@/lib/i18n';

export type ChecklistItem = {
  id: string;
  label: string;
  description: string;
  done: boolean;
  action: string;
  onAction: () => void;
};

const STORAGE_KEY = 'marketplace-dashboard:checklist';
type Mode = 'open' | 'collapsed' | 'hidden';

function readMode(): Mode {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'collapsed' || value === 'hidden' ? value : 'open';
  } catch {
    return 'open';
  }
}

/** Remembers whether the floating checklist is open, collapsed to a pill, or hidden. */
export function useChecklistMode() {
  const [mode, setMode] = useState<Mode>(readMode);
  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, mode); } catch { /* storage unavailable: keep in memory */ }
  }, [mode]);
  return [mode, setMode] as const;
}

function ProgressRing({ value, size = 36 }: { value: number; size?: number }) {
  const stroke = 3.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg aria-hidden="true" className="-rotate-90" height={size} width={size}>
      <circle className="stroke-current opacity-20" cx={size / 2} cy={size / 2} fill="none" r={radius} strokeWidth={stroke} />
      <circle
        className="stroke-current transition-[stroke-dashoffset] duration-500" cx={size / 2} cy={size / 2} fill="none" r={radius}
        strokeDasharray={circumference} strokeDashoffset={circumference * (1 - value)} strokeLinecap="round" strokeWidth={stroke}
      />
    </svg>
  );
}

/** Setup checklist fixed to the bottom-right corner of the dashboard. */
export function FloatingChecklist({ items, mode, onModeChange }: { items: ChecklistItem[]; mode: Mode; onModeChange: (mode: Mode) => void }) {
  const done = items.filter((item) => item.done).length;
  const progress = items.length ? done / items.length : 0;
  const complete = done === items.length;
  const next = items.find((item) => !item.done);

  if (mode === 'hidden') return null;

  if (mode === 'collapsed') {
    return (
      <button
        aria-label={t('dash.checklist.openLabel', { done, total: items.length })}
        className="fixed end-5 bottom-5 z-40 flex cursor-pointer items-center gap-2.5 rounded-full bg-foreground py-1.5 ps-1.5 pe-4 text-sm font-medium text-background shadow-xl ring-1 ring-black/10 transition hover:-translate-y-0.5 animate-in fade-in-0 slide-in-from-bottom-2"
        onClick={() => onModeChange('open')}
        type="button"
      >
        <span className="relative grid place-items-center text-primary-foreground">
          <span className="absolute inset-1 rounded-full bg-primary" />
          <ProgressRing size={32} value={progress} />
          <ListChecksIcon className="absolute size-3.5" />
        </span>
        {t('dash.checklist.setup')}
        <span className="rounded-full bg-background/15 px-2 py-0.5 text-xs tabular-nums">{t('dash.checklist.progress', { done, total: items.length })}</span>
      </button>
    );
  }

  return (
    <aside
      aria-label={t('dash.checklist.setup')}
      className="fixed end-5 bottom-5 z-40 w-[22rem] max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-2xl bg-card text-card-foreground shadow-2xl ring-1 ring-foreground/10 animate-in fade-in-0 slide-in-from-bottom-3 duration-300"
    >
      <header className="relative overflow-hidden bg-gradient-to-br from-primary to-violet-600 px-4 pt-4 pb-5 text-primary-foreground">
        <div className="pointer-events-none absolute -top-10 -end-8 size-32 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="relative grid place-items-center">
              <ProgressRing size={40} value={progress} />
              <span className="absolute text-[11px] font-semibold tabular-nums">{formatNumber(progress, { style: 'percent', maximumFractionDigits: 0 })}</span>
            </span>
            <div>
              <p className="font-heading text-sm font-semibold">{t(complete ? 'dash.checklist.allSet' : 'dash.checklist.heading')}</p>
              <p className="text-xs text-primary-foreground/75">{t('dash.checklist.stepsComplete', { done, total: items.length })}</p>
            </div>
          </div>
          <div className="-mt-1 -me-1 flex">
            <Button aria-label={t('dash.checklist.collapse')} className="text-primary-foreground hover:bg-white/15 hover:text-primary-foreground" onClick={() => onModeChange('collapsed')} size="icon-sm" type="button" variant="ghost"><ChevronDownIcon /></Button>
            <Button aria-label={t('dash.checklist.hide')} className="text-primary-foreground hover:bg-white/15 hover:text-primary-foreground" onClick={() => onModeChange('hidden')} size="icon-sm" type="button" variant="ghost"><XIcon /></Button>
          </div>
        </div>
      </header>

      {complete ? (
        <div className="flex flex-col items-center gap-2 px-6 py-6 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-emerald-100 text-emerald-700"><PartyPopperIcon className="size-5" /></span>
          <p className="text-sm text-muted-foreground">{t('dash.checklist.doneMessage')}</p>
          <Button className="mt-1" onClick={() => onModeChange('hidden')} size="sm" type="button" variant="outline">{t('dash.checklist.dismiss')}</Button>
        </div>
      ) : (
        <ol className="max-h-[min(60vh,26rem)] space-y-0.5 overflow-y-auto p-2">
          {items.map((item) => {
            const isNext = item.id === next?.id;
            return (
              <li key={item.id}>
                <button
                  className={cn(
                    'group flex w-full cursor-pointer items-start gap-3 rounded-xl px-2.5 py-2.5 text-start transition',
                    isNext ? 'bg-primary/[0.06] ring-1 ring-primary/15' : 'hover:bg-muted/70',
                  )}
                  onClick={item.onAction}
                  type="button"
                >
                  <span
                    className={cn(
                      'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border transition',
                      item.done ? 'border-emerald-500 bg-emerald-500 text-white' : isNext ? 'border-primary' : 'border-muted-foreground/30',
                    )}
                  >
                    {item.done ? <CheckIcon className="size-3" strokeWidth={3} /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-sm font-medium', item.done && 'text-muted-foreground line-through decoration-muted-foreground/40')}>{item.label}</span>
                    {!item.done ? <span className="mt-0.5 block text-xs text-muted-foreground">{item.description}</span> : null}
                    {isNext ? <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary">{item.action}<ChevronRightIcon className="size-3 transition group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" /></span> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
