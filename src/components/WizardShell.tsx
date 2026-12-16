import type { ReactNode } from 'react';
import { ArrowLeft, Share2 } from 'lucide-react';
import { DateControl, sections, type Section } from './SharedFlowUI';

interface WizardShellProps {
  section: Section;
  onBack: () => void;
  backLabel: string;
  onOpenWhatsAppSummary?: () => void;
  entryDate?: string;
  onChangeEntryDate?: (date: string) => void;
  hasDraft?: boolean;
  busy?: boolean;
  children: ReactNode;
}

export function WizardShell({ section, onBack, backLabel, onOpenWhatsAppSummary, entryDate, onChangeEntryDate, hasDraft, busy, children }: WizardShellProps) {
  const { title, icon: Icon } = sections[section];
  return <div data-section={section} className="min-h-dvh bg-slate-50 text-slate-950">
    <header className="stock-header sticky top-0 z-40 bg-[var(--accent)] text-white shadow-sm">
      <div className="mx-auto flex min-h-16 max-w-xl items-center gap-3 px-4 py-2 sm:px-6">
        <button type="button" aria-label={backLabel} disabled={busy} onClick={onBack}
          className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-xl border border-white/50 bg-white/10">
          <ArrowLeft className="size-7" />
        </button>
        <div className="flex flex-1 items-center gap-2 text-2xl font-extrabold">
          <Icon className="size-7 shrink-0" />{title}
        </div>
        {onOpenWhatsAppSummary && <button type="button" aria-label="Share report" onClick={onOpenWhatsAppSummary}
          className="flex min-h-12 min-w-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-3 font-bold text-[var(--accent)]">
          <Share2 className="size-5" /><span className="hidden min-[390px]:inline">Share</span>
        </button>}
      </div>
      {entryDate && <DateControl date={entryDate} onChange={onChangeEntryDate} hasDraft={hasDraft} disabled={busy} />}
    </header>
    <main className="mx-auto max-w-xl px-4 py-5 sm:px-6">{children}</main>
  </div>;
}
