import type { IncomingMessage, ServerResponse } from 'http';
import { submitInventoryEntries } from '../src/server/stockService.ts';

/**
 * Vercel Serverless Function adapter for POST /api/submit.
 */
export default async function handler(
  req: IncomingMessage & { method?: string; body?: unknown },
  res: ServerResponse
) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
    return;
  }

  try {
    let payload = req.body;
    if (!payload) {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }

    const result = await submitInventoryEntries(payload);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(result));
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to submit entries';
    const isClientErr =
      message.includes('cannot be negative') ||
      message.includes('Invalid') ||
      message.includes('required');
    res.statusCode = isClientErr ? 400 : 502;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: message }));
  }
}
