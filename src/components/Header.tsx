import { MessageSquareShare } from 'lucide-react';

export type ActiveTab = 'entry' | 'stock' | 'history';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenWhatsAppSummary: () => void;
  submissionCount: number;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'entry', label: 'Daily Entry' },
  { id: 'stock', label: 'Current Stock' },
  { id: 'history', label: 'Recent Submissions' },
];

export function Header({
  activeTab,
  onSelectTab,
  onOpenWhatsAppSummary,
  submissionCount,
}: HeaderProps) {
  return (
    <header className="relative md:sticky md:top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('entry')}
          className="text-left text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap truncate shrink min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] rounded-md"
        >
          NSR Poultry Farm — Medicine Mill
        </button>

        {/* Zone 2: Clean single-line text navigation links (desktop) */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 shrink-0"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] rounded-sm ${
                  isActive
                    ? 'text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {item.id === 'history' && submissionCount > 0 && (
                  <span className="ml-1.5 font-mono text-xs text-slate-500 tabular-nums">
                    ({submissionCount})
                  </span>
                )}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#15803D]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary header action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenWhatsAppSummary}
            className="min-h-[44px] px-3.5 sm:px-4 py-2 inline-flex items-center gap-2 rounded-xl bg-[#15803D] hover:bg-[#166534] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#15803D]"
          >
            <MessageSquareShare className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">WhatsApp Summary</span>
            <span className="sm:hidden">Summary</span>
          </button>
        </div>
      </div>

      {/* Mobile horizontal tab bar (non-sticky so mobile sticky cap stays <= 15%) */}
      <nav
        aria-label="Mobile sections"
        className="md:hidden border-t border-slate-100 bg-white px-4"
      >
        <div className="grid grid-cols-3 gap-1">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const mobileLabel =
              item.id === 'history' ? 'Submissions' : item.label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative min-h-[44px] flex items-center justify-center text-xs font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'text-[#15803D]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{mobileLabel}</span>
                {isActive && (
                  <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#15803D] rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
