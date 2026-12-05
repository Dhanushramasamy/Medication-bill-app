import type { IncomingMessage, ServerResponse } from 'http';
import { fetchStockSummaryForDate } from '../src/server/stockService.ts';

/** Vercel Serverless Function adapter for GET /api/summary?date=YYYY-MM-DD. */
export default async function handler(
  req: IncomingMessage & { method?: string; url?: string },
  res: ServerResponse
) {
  if (req.method && req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
    return;
  }

  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const date = url.searchParams.get('date') ?? '';
    const summary = await fetchStockSummaryForDate(date);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(summary));
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to fetch date summary';
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: message }));
  }
}
