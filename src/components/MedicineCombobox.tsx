import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { formatQty } from '../lib/sheetSchema';
import type { MedicineStockItem } from '../types/inventory';

interface MedicineComboboxProps {
  id: string;
  value: string;
  stocks: MedicineStockItem[];
  usedMedicineNames: Set<string>;
  onChange: (medicineName: string) => void;
}

export function MedicineCombobox({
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
        className="block text-xs font-semibold text-slate-700 mb-1.5"
      >
        Medicine Name
      </label>

      <div className="relative flex items-center">
        <Search
          className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none"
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
          placeholder="Search 86 medicines (e.g. Choline, Livin H)..."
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
          className="w-full min-h-[48px] pl-10 pr-16 rounded-xl bg-slate-50 border border-slate-300 text-sm sm:text-base font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20 focus:outline-none transition-colors"
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {query && (
            <button
              type="button"
              aria-label="Clear medicine selection"
              onClick={() => {
                onChange('');
                setQuery('');
                setOpen(true);
                inputRef.current?.focus();
              }}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            aria-label="Toggle medicine list"
            onClick={() => {
              setOpen((prev) => !prev);
              inputRef.current?.focus();
            }}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-150 ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {open && (
        <ul
          id={`${id}-listbox`}
          role="listbox"
          className="absolute z-40 mt-1.5 w-full max-h-72 overflow-y-auto rounded-xl bg-white border border-slate-200 shadow-lg divide-y divide-slate-100"
        >
          {filtered.length === 0 ? (
            <li className="px-4 py-4 text-sm text-slate-500 text-center">
              No medicine matching &ldquo;{query}&rdquo;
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
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectItem(item.name);
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    isHighlighted
                      ? 'bg-emerald-50/80 text-slate-950'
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
                      <div className="text-sm font-semibold truncate">
                        {item.name}
                      </div>
                      {isDuplicateElsewhere && (
                        <div className="text-[11px] font-medium text-amber-700">
                          Already added in another card
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-sm font-mono font-semibold tabular-nums ${
                        item.closingStock <= 0
                          ? 'text-slate-400'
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
