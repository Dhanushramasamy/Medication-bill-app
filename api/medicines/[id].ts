import { deleteMedicine } from '../../src/server/stockService.ts';

type Request = { method?: string; query: Record<string, string | string[] | undefined> };
type Response = { status: (code: number) => Response; json: (value: unknown) => void };

export default async function handler(req: Request, res: Response) {
  if (req.method !== 'DELETE') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const rawId = req.query.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) return res.status(400).json({ error: 'Medicine id is required.' });
    return res.json({ medicines: await deleteMedicine(decodeURIComponent(id)) });
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : 'Could not remove medicine.' });
  }
}
