import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { formatQty } from '../lib/sheetSchema';
import type { MedicineStockItem } from '../types/inventory';

interface MedicineComboboxProps {
  id: string;
  value: string;
  stocks: Pick<MedicineStockItem, 'name' | 'uom' | 'closingStock'>[];
  kind?: 'medicine' | 'material';
  usedMedicineNames: Set<string>;
  onChange: (medicineName: string) => void;
}

export function MedicineCombobox({
  kind = 'medicine',
  id,
  value,
  stocks,
  usedMedicineNames,
  onChange,
}: MedicineComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery(value);
    }
  }, [value, open]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        setQuery(value);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || (open && q === value.trim().toLowerCase())) {
      return stocks;
    }
    return stocks.filter((item) => item.name.toLowerCase().includes(q));
  }, [query, stocks, open, value]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  function selectItem(name: string) {
    onChange(name);
    setQuery(name);
    setOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, Math.max(filtered.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[activeIndex]) {
        selectItem(filtered[activeIndex].name);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery(value);
      inputRef.current?.blur();
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={id}
        className="sr-only"
      >
        {kind === 'medicine' ? 'Medicine' : 'Material'}
      </label>

      {value && !open ? (
        <div className="flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50">
          <button type="button" id={id} aria-label={`Change ${kind}, ${value}`}
            className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-2 p-3 text-left text-lg font-extrabold"
            onClick={() => { setQuery(''); setOpen(true); }}>
            <span className="[overflow-wrap:anywhere]">{value}</span>
            <ChevronDown className="size-5 shrink-0" />
          </button>
          <button type="button" aria-label={`Clear ${kind}`} className="grid size-12 shrink-0 place-items-center text-slate-700"
            onClick={() => { onChange(''); setQuery(''); }}>
            <X className="size-5" />
          </button>
        </div>
      ) : <div className="relative flex items-center">
        <Search
          className="w-4 h-4 text-slate-600 absolute left-3.5 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={`${id}-listbox`}
          autoComplete="off"
          placeholder="Choose"
          autoFocus={!!value && open}
          value={query}
          onFocus={() => {
            setOpen(true);
            if (value) {
              inputRef.current?.select();
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="w-full min-h-[48px] pl-10 pr-24 rounded-xl bg-slate-50 border border-slate-300 text-lg font-bold text-slate-900 placeholder:text-slate-600 focus:bg-white focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--tint)] focus:outline-none transition-colors"
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {query && (
            <button
              type="button"
              aria-label={`Clear ${kind}`}
              onClick={() => {
                onChange('');
                setQuery('');
                setOpen(true);
                inputRef.current?.focus();
              }}
              className="size-11 flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            aria-label={`Show ${kind} list`}
            onClick={() => {
              if (!open) inputRef.current?.focus();
              setOpen(!open);
            }}
            className="size-11 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-150 ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>}

      {open && (
        <ul
          id={`${id}-listbox`}
          role="listbox"
          className="absolute z-30 mt-1.5 w-full max-h-[min(40dvh,18rem)] overflow-y-auto rounded-xl bg-white border border-slate-200 shadow-lg divide-y divide-slate-100"
        >
          {filtered.length === 0 ? (
            <li className="px-4 py-4 text-sm text-slate-500 text-center">
              No {kind} matching &ldquo;{query}&rdquo;
            </li>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = item.name === value;
              const isHighlighted = idx === activeIndex;
              const isDuplicateElsewhere =
                !isSelected && usedMedicineNames.has(item.name);

              return (
                <li
                  key={item.name}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => selectItem(item.name)}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`min-h-[52px] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isHighlighted
                      ? 'bg-[var(--tint)] text-slate-950'
                      : 'bg-white text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    {isSelected && (
                      <Check
                        className="w-4 h-4 text-[#15803D] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-base font-bold [overflow-wrap:anywhere]">
                        {item.name}
                      </div>
                      {isDuplicateElsewhere && (
                        <div className="text-sm font-medium text-amber-700">
                          Already added in another card
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-sm font-mono font-semibold tabular-nums ${
                        item.closingStock <= 0
                          ? 'text-slate-600'
                          : item.closingStock <= 10
                          ? 'text-amber-700'
                          : 'text-slate-800'
                      }`}
                    >
                      {formatQty(item.closingStock)} {item.uom}
                    </span>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
