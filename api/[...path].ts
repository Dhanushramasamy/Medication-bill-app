import {
  addGrinding,
  addLoad,
  saveMaterial,
  removeMaterial,
  fetchMaterials,
} from '../src/server/materialService.ts';
import {
  deleteInventoryEntry,
  deleteInventoryGroup,
  deleteInventoryGroupItem,
  deleteInventoryItem,
  deleteMedicine,
  fetchMedicineCatalog,
  fetchStockSummary,
  fetchStockSummaryForDate,
  saveMedicine,
  submitInventoryEntries,
} from '../src/server/stockService.ts';

type Request = { method?: string; url?: string; query: Record<string, string | string[] | undefined>; body?: unknown };
type Response = { status: (code: number) => Response; json: (value: unknown) => void };

function message(error: unknown, fallback: string) { return error instanceof Error ? error.message : fallback; }
function pathParts(req: Request) { const value = req.query.path; if (value) return (Array.isArray(value) ? value : [value]).map(String); return (req.url ?? '').split('?')[0].split('/').filter(Boolean).slice(1); }

export default async function handler(req: Request, res: Response) {
  const path = pathParts(req).join('/');
  try {
    if (req.method === 'GET' && path === 'stock') return res.json(await fetchStockSummary());
    if (req.method === 'GET' && path === 'medicines') return res.json({ medicines: await fetchMedicineCatalog() });
    if (req.method === 'GET' && path === 'summary') return res.json(await fetchStockSummaryForDate(String(req.query.date ?? '')));
    if (req.method === 'GET' && path === 'materials') return res.json(await fetchMaterials());
    if (req.method === 'POST' && path === 'medicines') {
      const body = (req.body ?? {}) as Record<string, unknown>;
      return res.json({ medicines: await saveMedicine(String(body.oldName ?? ''), String(body.name ?? ''), body.uom === 'lit' ? 'lit' : 'kg') });
    }
    const materialId = /^materials\/catalog\/([^/]+)$/.exec(path)?.[1];
    if ((req.method === 'POST' && path === 'materials/catalog') || (req.method === 'PATCH' && materialId)) {
      return res.json({ material: await saveMaterial((req.body as { name?: unknown })?.name, materialId) });
    }
    if (req.method === 'DELETE' && materialId) return res.json({ material: await removeMaterial(materialId) });
    if (req.method === 'POST' && path === 'materials/loads') return res.json(await addLoad(req.body as Parameters<typeof addLoad>[0]));
    if (req.method === 'POST' && path === 'materials/grinding') return res.json(await addGrinding(req.body as Parameters<typeof addGrinding>[0]));
    if (req.method === 'POST' && path === 'submit') return res.json(await submitInventoryEntries(req.body));
    if (req.method === 'DELETE' && path.startsWith('medicines/')) return res.json({ medicines: await deleteMedicine(decodeURIComponent(path.slice('medicines/'.length))) });
    if (req.method === 'DELETE' && path.startsWith('entries/')) {
      const parts = path.split('/');
      const id = parts[1];
      if (parts.length === 2) return res.json({ ok: true, updatedStock: await deleteInventoryEntry(id) });
      if (parts.length === 4 && parts[2] === 'items' && /^\d+$/.test(parts[3])) {
        return res.json({ ok: true, updatedStock: await deleteInventoryItem(id, Number(parts[3])) });
      }
      if (parts[2] === 'groups' && parts[3]) {
        const group = decodeURIComponent(parts[3]) as Parameters<typeof deleteInventoryGroup>[1];
        if (parts.length === 4) return res.json({ ok: true, updatedStock: await deleteInventoryGroup(id, group) });
        if (parts.length === 6 && parts[4] === 'items' && /^\d+$/.test(parts[5])) {
          return res.json({ ok: true, updatedStock: await deleteInventoryGroupItem(id, group, Number(parts[5])) });
        }
      }
    }
    return res.status(404).json({ error: 'API route not found.' });
  } catch (error) {
    return res.status(400).json({ ok: false, error: message(error, 'Request failed.') });
  }
}
