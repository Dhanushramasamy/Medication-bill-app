import type { IncomingMessage, ServerResponse } from 'http';
import { fetchStockSummary } from '../src/server/stockService.ts';

/**
 * Vercel Serverless Function adapter for GET /api/stock.
 */
export default async function handler(
  req: IncomingMessage & { method?: string },
  res: ServerResponse & {
    status?: (code: number) => { json: (data: unknown) => void };
  }
) {
  if (req.method && req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
    return;
  }

  try {
    const summary = await fetchStockSummary();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(summary));
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to fetch stock summary';
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: message }));
  }
}
