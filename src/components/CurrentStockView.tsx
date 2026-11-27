import { useMemo, useState } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import { formatQty } from '../lib/sheetSchema';
import type { MedicineStockItem } from '../types/inventory';

type StockFilter = 'all' | 'in_stock' | 'low' | 'zero' | 'lit';

interface CurrentStockViewProps {
  stocks: MedicineStockItem[];
  loading: boolean;
  onQuickLogMedicine: (medicineName: string) => void;
}

const FILTERS: Array<{ id: StockFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'in_stock', label: 'In Stock' },
  { id: 'low', label: 'Low (<= 10)' },
  { id: 'zero', label: 'Out of Stock' },
  { id: 'lit', label: 'Liquids (lit)' },
];

export function CurrentStockView({
  stocks,
  loading,
  onQuickLogMedicine,
}: CurrentStockViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StockFilter>('all');

  const counts = useMemo(() => {
    let inStock = 0;
    let low = 0;
    let zero = 0;
    let lit = 0;
    for (const s of stocks) {
      if (s.closingStock > 0) inStock++;
      if (s.closingStock > 0 && s.closingStock <= 10) low++;
      if (s.closingStock <= 0) zero++;
      if (s.uom === 'lit') lit++;
    }
    return { all: stocks.length, in_stock: inStock, low, zero, lit };
  }, [stocks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stocks.filter((item) => {
      if (q && !item.name.toLowerCase().includes(q)) return false;
      if (filter === 'in_stock') return item.closingStock > 0;
      if (filter === 'low') return item.closingStock > 0 && item.closingStock <= 10;
      if (filter === 'zero') return item.closingStock <= 0;
      if (filter === 'lit') return item.uom === 'lit';
      return true;
    });
  }, [stocks, search, filter]);

  return (
    <section className="space-y-4 pb-10">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Current Mill Stock Lookup
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live expected opening balances across all {stocks.length} master
              medicines. Tap Log Entry to pre-fill a medicine card.
            </p>
          </div>
          <div className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
            Showing {filtered.length} of {stocks.length}
          </div>
        </div>

        {/* Search Input */}
        <div className="relative flex items-center">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter medicines by name..."
            className="w-full min-h-[46px] pl-10 pr-10 rounded-xl bg-slate-50 border border-slate-300 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/20 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch('')}
              className="absolute right-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Segmented Filter Controls */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {f.label}{' '}
                <span
                  className={`ml-1 font-mono tabular-nums ${
                    active ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {counts[f.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Stock Ledger Table / Mobile Rows */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4"
              >
                <div className="h-4 w-44 rounded bg-slate-100 animate-pulse" />
                <div className="h-4 w-20 rounded bg-slate-100 animate-pulse" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              No medicines match this filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFilter('all');
              }}
              className="min-h-[40px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 pl-4 sm:pl-5 pr-3">Medicine</th>
                  <th className="hidden md:table-cell py-3 px-3 text-right">
                    From Godown
                  </th>
                  <th className="hidden md:table-cell py-3 px-3 text-right">
                    Batch Usage
                  </th>
                  <th className="py-3 px-3 text-right">Closing Stock</th>
                  <th className="py-3 pl-3 pr-4 sm:pr-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => {
                  const isOut = item.closingStock <= 0;
                  const isLow = item.closingStock > 0 && item.closingStock <= 10;

                  return (
                    <tr
                      key={item.name}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 pl-4 sm:pl-5 pr-3">
                        <div className="font-semibold text-slate-900">
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span>Unit: {item.uom}</span>
                          {isOut && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-red-700">
                                Out of stock
                              </span>
                            </>
                          )}
                          {isLow && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-amber-700">
                                Low stock
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="hidden md:table-cell py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {item.fromGodown > 0 ? (
                          <span className="text-[#15803D] font-semibold">
                            +{formatQty(item.fromGodown)}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>

                      <td className="hidden md:table-cell py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {item.batchUsage > 0 ? (
                          <span>-{formatQty(item.batchUsage)}</span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            isOut
                              ? 'text-red-700'
                              : isLow
                              ? 'text-amber-700'
                              : 'text-slate-950'
                          }`}
                        >
                          {formatQty(item.closingStock)} {item.uom}
                        </span>
                      </td>

                      <td className="py-3 pl-3 pr-4 sm:pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => onQuickLogMedicine(item.name)}
                          className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:border-[#15803D] hover:text-[#15803D] text-xs font-semibold text-slate-800 inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
                        >
                          <span>Log Entry</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
