import type { IncomingMessage, ServerResponse } from 'http';
import { deleteInventoryEntry } from '../../src/server/stockService.ts';

export default async function handler(
  req: IncomingMessage & { method?: string },
  res: ServerResponse,
) {
  if (req.method !== 'DELETE') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
    return;
  }

  const id = decodeURIComponent(req.url?.split('?')[0].split('/').pop() ?? '');
  try {
    const updatedStock = await deleteInventoryEntry(id);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, updatedStock }));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not delete entry.';
    res.statusCode = message.includes('Invalid') ? 400 : 502;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: message }));
  }
}
