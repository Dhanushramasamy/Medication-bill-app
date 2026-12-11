import type { IncomingMessage, ServerResponse } from 'http';
import { deleteInventoryItem } from '../../../../src/server/stockService.ts';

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

  const parts = (req.url?.split('?')[0] ?? '').split('/').filter(Boolean);
  const id = decodeURIComponent(parts[parts.indexOf('entries') + 1] ?? '');
  const itemIndex = Number(parts[parts.indexOf('items') + 1]);
  try {
    const updatedStock = await deleteInventoryItem(id, itemIndex);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, updatedStock }));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not delete medicine entry.';
    res.statusCode = message.includes('Invalid') ? 400 : 502;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: message }));
  }
}
