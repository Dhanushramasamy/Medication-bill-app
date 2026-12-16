import { ArrowLeftRight, History, Warehouse, RefreshCw, PencilLine, Truck } from 'lucide-react';
import { FlowActionCard, type Section } from './SharedFlowUI';

export type WizardFlowId = 'set' | 'medicine' | 'godown' | 'manageMedicines';

interface Props {
  section: Section;
  stock: string;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onBatch: () => void;
  onStock: () => void;
  onPast: () => void;
  onManage: () => void;
}

export function Step1Home({ section, stock, loading, refreshing, onRefresh, onBatch, onStock, onPast, onManage }: Props) {
  const medicine = section === 'medication';
  return <div className="space-y-4">
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--tint)] px-4 py-3 text-[var(--accent)]">
      <div className="min-w-0">
        <span className="block font-bold">In the mill now</span>
        <strong className="text-2xl font-extrabold tabular-nums [overflow-wrap:anywhere]">{loading ? 'Loading…' : stock}</strong>
      </div>
      <button type="button" aria-label="Refresh stock" onClick={onRefresh} disabled={refreshing || loading}
        className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-xl bg-white disabled:opacity-60">
        <RefreshCw className={refreshing || loading ? 'animate-spin' : ''} />
      </button>
    </div>
    <h1 className="text-xl font-extrabold">Choose an option</h1>
    <div className="space-y-3">
      <FlowActionCard icon={<Warehouse size={30} />} title="Batch group" description={medicine ? 'Medicines used.' : 'Materials used.'} onClick={onBatch} />
      <FlowActionCard icon={medicine ? <ArrowLeftRight size={30} /> : <Truck size={30} />} title={medicine ? 'Godown stock' : 'Lorry stock'}
        description={medicine ? 'Get or return stock.' : 'Add a lorry load.'} onClick={onStock} />
      <FlowActionCard icon={<History size={30} />} title="Previous data" description="See saved entries." onClick={onPast} />
      <FlowActionCard icon={<PencilLine size={30} />} title={medicine ? 'Manage medicines' : 'Manage materials'} description="Add, edit or remove." onClick={onManage} />
    </div>
  </div>;
}
