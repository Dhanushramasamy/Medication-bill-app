import {
  addGrinding,
  addLoad,
  addMaterial,
  fetchMaterials,
} from '../src/server/materialService.ts';
import {
  deleteInventoryEntry,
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
    if (req.method === 'POST' && path === 'materials/catalog') return res.json({ material: await addMaterial(String((req.body as Record<string, unknown> | undefined)?.name ?? '')) });
    if (req.method === 'POST' && path === 'materials/loads') return res.json(await addLoad(req.body as Parameters<typeof addLoad>[0]));
    if (req.method === 'POST' && path === 'materials/grinding') return res.json(await addGrinding(req.body as Parameters<typeof addGrinding>[0]));
    if (req.method === 'POST' && path === 'submit') return res.json(await submitInventoryEntries(req.body));
    if (req.method === 'DELETE' && path.startsWith('medicines/')) return res.json({ medicines: await deleteMedicine(decodeURIComponent(path.slice('medicines/'.length))) });
    if (req.method === 'DELETE' && path.startsWith('entries/') && path.split('/')[2] === 'items') {
      const parts = path.split('/'); return res.json({ ok: true, updatedStock: await deleteInventoryItem(parts[1], Number(parts[3])) });
    }
    if (req.method === 'DELETE' && path.startsWith('entries/')) return res.json({ ok: true, updatedStock: await deleteInventoryEntry(path.slice('entries/'.length)) });
    return res.status(404).json({ error: 'API route not found.' });
  } catch (error) {
    return res.status(400).json({ ok: false, error: message(error, 'Request failed.') });
  }
}
