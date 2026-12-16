import { CatalogManager, type CatalogItem } from './CatalogManager';

interface Props { medicines: CatalogItem[]; onRefresh: () => Promise<void> }

export function MedicineManagementPage({ medicines, onRefresh }: Props) {
  return <div className="space-y-5">
    <div>
      <h1 className="text-2xl font-extrabold">Manage medicines</h1>
      <p className="mt-1 text-slate-700">Add, edit, or remove medicines for future entries.</p>
    </div>
    <CatalogManager kind="medicine" items={medicines} onRefresh={onRefresh} />
  </div>;
}
